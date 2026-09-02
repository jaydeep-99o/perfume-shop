// POST /api/verify — confirm the payment Razorpay Checkout just reported.
//
// The browser is not trusted to tell us a payment succeeded. Razorpay signs the
// (order_id, payment_id) pair with our key secret; only someone holding that
// secret could have produced the signature, so checking it here is what turns a
// client-side "success" into a real one.
//
// This also persists the order, which is belt-and-braces in production (the
// webhook does it too, idempotently) but essential locally, where Razorpay
// can't reach a machine behind NAT.

import { Router } from 'express';
import { verifyPaymentSignature, getRazorpay, isRazorpayConfigured } from '../lib/razorpay.js';
import { persistOrder } from '../lib/orders.js';

const router = Router();

router.post('/verify', async (req, res) => {
  if (!isRazorpayConfigured) {
    res.status(503).json({ error: 'Payments are not configured.' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const orderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id : '';
  const paymentId = typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id : '';
  const signature = typeof body.razorpay_signature === 'string' ? body.razorpay_signature : '';

  if (!orderId || !paymentId || !signature) {
    res.status(400).json({ error: 'Incomplete payment confirmation.' });
    return;
  }

  if (!verifyPaymentSignature(orderId, paymentId, signature)) {
    console.warn('[verify] signature mismatch for order %s', orderId);
    res.status(400).json({ error: 'Payment could not be verified.' });
    return;
  }

  // Signature is good. Store the order, reading amount/notes back from the
  // order as Razorpay holds it — not from anything the browser sent.
  try {
    const order = await getRazorpay().orders.fetch(orderId);
    const notes = (order.notes ?? {}) as Record<string, string>;

    await persistOrder({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      amountPaise: Number(order.amount_paid ?? order.amount ?? 0),
      email: notes.email ?? null,
      userId: notes.userId ?? null,
      encodedItems: notes.items,
    });
  } catch (err) {
    // The payment IS verified at this point — never fail the customer's
    // checkout because our bookkeeping had a bad day. The webhook will retry.
    console.error('[verify] order stored failed:', err instanceof Error ? err.message : err);
  }

  res.json({ ok: true, orderId, paymentId });
});

export default router;
