// Razorpay client + signature verification.
//
// Two different signatures are checked in this app, and they are NOT computed
// the same way:
//   • Checkout callback  — HMAC over `order_id|payment_id`, keyed with the API
//                          key secret.  (routes/verify.ts)
//   • Webhook            — HMAC over the RAW request body, keyed with the
//                          webhook secret.  (routes/webhook.ts)
// Mixing them up silently rejects every payment, so they get separate helpers.

import crypto from 'node:crypto';
import Razorpay from 'razorpay';

const keyId = process.env.RAZORPAY_KEY_ID;
const keySecret = process.env.RAZORPAY_KEY_SECRET;

/** True once the API keys are present. */
export const isRazorpayConfigured = Boolean(keyId && keySecret);

/** The publishable key id — safe to hand to the browser (the secret is not). */
export const publicKeyId = keyId ?? null;

let client: Razorpay | null = null;

/** Lazily built so the app still boots (and serves the 3D store) without keys. */
export function getRazorpay(): Razorpay {
  if (!keyId || !keySecret) {
    throw new Error('Payments are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.');
  }
  if (!client) {
    client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  }
  return client;
}

/** Constant-time compare, so we don't leak the signature a byte at a time. */
function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verify the handshake Razorpay Checkout hands back in the browser.
 * Proves the payment really was authorised for this order.
 */
export function verifyPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string,
): boolean {
  if (!keySecret) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return safeEqual(expected, signature);
}

/**
 * Verify a webhook. Must be given the raw, unparsed body — re-serialising the
 * JSON changes the bytes and the signature will never match.
 */
export function verifyWebhookSignature(rawBody: Buffer, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}
