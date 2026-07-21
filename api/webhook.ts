// Vercel serverless function: Stripe webhook → persist paid orders to Supabase.
//
// Security notes:
//   • The raw body is required to verify Stripe's signature, so body parsing is
//     disabled below.
//   • We use the SUPABASE_SERVICE_ROLE_KEY here — server-side ONLY. It bypasses
//     RLS to insert orders and must never reach the browser.
//   • Line-item names/prices are re-derived from our own catalogue, not trusted
//     from the request.

import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { perfumes } from '../src/data/perfumes';

// Stripe needs the unparsed body to validate the signature.
export const config = { api: { bodyParser: false } };

interface WebhookReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  on(event: string, cb: (...args: unknown[]) => void): void;
}
interface ApiResponse {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(chunk?: string): void;
}

function send(res: ApiResponse, code: number, data: unknown) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

function readRawBody(req: WebhookReq): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c as Buffer));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', (err) => reject(err as Error));
  });
}

async function persistOrder(session: Stripe.Checkout.Session) {
  const supaUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supaUrl || !serviceKey) {
    console.warn('[webhook] Supabase not configured — order not stored.');
    return;
  }

  const supabase = createClient(supaUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let items: { id: string; qty: number }[] = [];
  try {
    items = JSON.parse(session.metadata?.items ?? '[]');
  } catch {
    items = [];
  }

  const { data: order, error } = await supabase
    .from('orders')
    .insert({
      stripe_session_id: session.id,
      user_id: session.client_reference_id || null,
      email: session.customer_details?.email ?? session.customer_email ?? null,
      amount_total: (session.amount_total ?? 0) / 100,
      currency: session.currency ?? 'usd',
      status: 'paid',
    })
    .select('id')
    .single();

  // 23505 = unique_violation → this session was already processed (Stripe
  // retried the webhook). Treat as success.
  if (error) {
    if ((error as { code?: string }).code === '23505') return;
    throw error;
  }

  const rows = items.map((it) => {
    const p = perfumes.find((x) => x.id === it.id);
    return {
      order_id: order.id,
      product_id: it.id,
      name: p?.name ?? it.id,
      unit_amount: p ? p.price : 0,
      qty: Math.max(1, Math.floor(it.qty)),
    };
  });
  if (rows.length > 0) {
    const { error: itemsError } = await supabase.from('order_items').insert(rows);
    if (itemsError) throw itemsError;
  }
}

export default async function handler(req: WebhookReq, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { error: 'Method not allowed' });
    return;
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!webhookSecret || !stripeKey) {
    send(res, 500, { error: 'Webhook is not configured.' });
    return;
  }

  const stripe = new Stripe(stripeKey);
  const raw = await readRawBody(req);
  const sigHeader = req.headers['stripe-signature'];
  const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader ?? '';

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, signature, webhookSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid signature';
    send(res, 400, { error: `Webhook signature verification failed: ${message}` });
    return;
  }

  try {
    if (event.type === 'checkout.session.completed') {
      await persistOrder(event.data.object as Stripe.Checkout.Session);
    }
    send(res, 200, { received: true });
  } catch (err) {
    // Returning 500 tells Stripe to retry later.
    const message = err instanceof Error ? err.message : 'Handler error';
    console.error('[webhook]', message);
    send(res, 500, { error: message });
  }
}
