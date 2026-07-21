// Vercel serverless function: turns the cart into a Stripe Checkout session.
//
// Runs on Vercel's Node runtime (no @vercel/node package needed — that's only
// for local types). We type the request/response with the minimal surface we
// actually use, and resolve all prices from our own catalogue so the browser
// can never dictate what it pays.

import Stripe from 'stripe';
import { perfumes } from '../src/data/perfumes';

type CartItem = { id: string; qty: number };

interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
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

type CheckoutBody = { items: CartItem[]; userId?: string; email?: string };

/** Vercel auto-parses JSON bodies, but guard against a raw string too. */
function parseBody(body: unknown): CheckoutBody {
  let parsed: unknown = body;
  if (typeof body === 'string') {
    try {
      parsed = JSON.parse(body);
    } catch {
      return { items: [] };
    }
  }
  const obj = (parsed ?? {}) as { items?: unknown; userId?: unknown; email?: unknown };
  const items = Array.isArray(obj.items)
    ? obj.items
        .filter((i): i is CartItem => !!i && typeof i.id === 'string' && typeof i.qty === 'number')
        .map((i) => ({ id: i.id, qty: i.qty }))
    : [];
  return {
    items,
    userId: typeof obj.userId === 'string' ? obj.userId : undefined,
    email: typeof obj.email === 'string' ? obj.email : undefined,
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { error: 'Method not allowed' });
    return;
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    // Never hardcode the key — it lives in an env var (Vercel) / .env.local.
    send(res, 500, {
      error: 'Payments are not configured yet. Set STRIPE_SECRET_KEY.',
    });
    return;
  }

  try {
    const { items, userId, email } = parseBody(req.body);
    if (items.length === 0) {
      send(res, 400, { error: 'Your bag is empty.' });
      return;
    }

    // Authoritative pricing: look every line up in our own catalogue and
    // clamp quantities. The client's numbers are never trusted.
    const line_items = items.map((item) => {
      const p = perfumes.find((x) => x.id === item.id);
      if (!p) throw new Error(`Unknown product: ${item.id}`);
      const qty = Math.max(1, Math.min(99, Math.floor(item.qty)));
      return {
        quantity: qty,
        price_data: {
          currency: 'usd',
          unit_amount: Math.round(p.price * 100), // cents
          product_data: {
            name: p.name,
            description: `${p.subtitle} · ${p.volumeMl} ml`,
          },
        },
      };
    });

    const stripe = new Stripe(secretKey);

    const headerOrigin = req.headers.origin;
    const host = req.headers.host;
    const origin =
      (Array.isArray(headerOrigin) ? headerOrigin[0] : headerOrigin) ||
      (host ? `https://${Array.isArray(host) ? host[0] : host}` : '');

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items,
      billing_address_collection: 'auto',
      // Associate the order with a logged-in customer (read back in the webhook).
      ...(userId ? { client_reference_id: userId } : {}),
      ...(email ? { customer_email: email } : {}),
      // Compact cart snapshot so the webhook can rebuild order line items.
      metadata: { items: JSON.stringify(items.map((i) => ({ id: i.id, qty: i.qty }))) },
      success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?checkout=cancel`,
    });

    send(res, 200, { url: session.url });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Checkout failed.';
    send(res, 500, { error: message });
  }
}
