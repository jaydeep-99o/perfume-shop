// POST /api/checkout — turn a cart into a Razorpay order.
//
// Replaces the old Stripe hosted-Checkout redirect. Razorpay's Checkout runs as
// a modal *in* our page, so this endpoint returns the order id and the
// publishable key rather than a URL to send the customer to. The customer never
// leaves the 3D storefront, and card details still never touch our server.

import { Router } from 'express';
import { getRazorpay, isRazorpayConfigured, publicKeyId } from '../lib/razorpay.js';
import { CartError, encodeItems, parseItems, priceCart } from '../lib/cart.js';
import { CURRENCY } from '../../src/lib/pricing.js';

const router = Router();

router.post('/checkout', async (req, res) => {
  if (!isRazorpayConfigured) {
    res.status(503).json({
      error: 'Payments are not configured yet. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.',
    });
    return;
  }

  const body = (req.body ?? {}) as { items?: unknown; userId?: unknown; email?: unknown };
  const userId = typeof body.userId === 'string' ? body.userId : undefined;
  const email = typeof body.email === 'string' ? body.email : undefined;

  try {
    const items = parseItems(body.items);
    const { lines, totalPaise } = priceCart(items);

    const order = await getRazorpay().orders.create({
      amount: totalPaise,
      currency: CURRENCY,
      // `receipt` is our own reference, shown in the Razorpay dashboard.
      receipt: `eclat_${Date.now().toString(36)}`,
      notes: {
        // Read back by the webhook to rebuild the order's line items.
        items: encodeItems(lines.map((l) => ({ id: l.id, qty: l.qty }))),
        ...(userId ? { userId } : {}),
        ...(email ? { email } : {}),
      },
    });

    res.json({
      orderId: order.id,
      amount: totalPaise,
      currency: CURRENCY,
      keyId: publicKeyId,
      lines: lines.map((l) => ({ name: l.name, qty: l.qty, subtotalPaise: l.subtotalPaise })),
    });
  } catch (err) {
    if (err instanceof CartError) {
      res.status(400).json({ error: err.message });
      return;
    }
    const message = err instanceof Error ? err.message : 'Checkout failed.';
    console.error('[checkout]', message);
    res.status(500).json({ error: message });
  }
});

export default router;
