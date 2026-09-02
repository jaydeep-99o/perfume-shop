// POST /api/webhook — Razorpay's server-to-server notification of a payment.
//
// This is the authoritative record of a sale: it arrives even if the customer
// closes the tab mid-redirect, and Razorpay retries it if we fail.
//
// The signature is an HMAC over the RAW bytes of the body, so this route is
// mounted with `express.raw()` in index.ts. Parsing and re-serialising the JSON
// first would change the bytes and every signature check would fail.

import { Router } from 'express';
import { getRazorpay, verifyWebhookSignature } from '../lib/razorpay.js';
import { persistOrder } from '../lib/orders.js';

const router = Router();

type Entity = {
  id?: string;
  order_id?: string;
  amount?: number;
  amount_paid?: number;
  email?: string;
  notes?: Record<string, string>;
};

router.post('/webhook', async (req, res) => {
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
    res.status(503).json({ error: 'Webhook is not configured.' });
    return;
  }

  const raw = req.body as Buffer;
  const signature = req.get('x-razorpay-signature') ?? '';

  if (!Buffer.isBuffer(raw) || !verifyWebhookSignature(raw, signature)) {
    // Do not leak *why* it failed.
    res.status(400).json({ error: 'Invalid signature.' });
    return;
  }

  let event: { event?: string; payload?: Record<string, { entity?: Entity }> };
  try {
    event = JSON.parse(raw.toString('utf8'));
  } catch {
    res.status(400).json({ error: 'Malformed payload.' });
    return;
  }

  // `order.paid` carries the order (with our notes); `payment.captured` carries
  // the payment. We accept either and fill in the gaps from the API.
  const name = event.event ?? '';
  if (name !== 'order.paid' && name !== 'payment.captured') {
    res.json({ received: true, ignored: name });
    return;
  }

  try {
    const payment = event.payload?.payment?.entity;
    const orderEntity = event.payload?.order?.entity;

    const orderId = orderEntity?.id ?? payment?.order_id ?? null;
    if (!orderId) {
      res.json({ received: true, ignored: 'no order id' });
      return;
    }

    let notes = orderEntity?.notes ?? payment?.notes;
    let amountPaise = Number(orderEntity?.amount_paid ?? payment?.amount ?? 0);

    // `payment.captured` doesn't reliably copy the order's notes, and the notes
    // are where our cart snapshot lives — so fetch the order when they're absent.
    if (!notes?.items) {
      const fetched = await getRazorpay().orders.fetch(orderId);
      notes = (fetched.notes ?? {}) as Record<string, string>;
      amountPaise = Number(fetched.amount_paid ?? fetched.amount ?? amountPaise);
    }

    const stored = await persistOrder({
      razorpayOrderId: orderId,
      razorpayPaymentId: payment?.id ?? null,
      amountPaise,
      email: notes?.email ?? payment?.email ?? null,
      userId: notes?.userId ?? null,
      encodedItems: notes?.items,
    });

    res.json({ received: true, stored });
  } catch (err) {
    // A 500 tells Razorpay to retry — which is what we want if Supabase is down.
    const message = err instanceof Error ? err.message : 'Handler error';
    console.error('[webhook]', message);
    res.status(500).json({ error: message });
  }
});

export default router;
