// Persisting a paid order to Supabase.
//
// Called from two places on purpose:
//   • the webhook  — the authoritative path in production;
//   • /api/verify  — so local development works at all, since Razorpay can't
//                    reach `localhost` without a tunnel.
// Both can fire for the same order, so this is idempotent: the unique index on
// `razorpay_order_id` turns the second write into a no-op.

import { getSupabase } from './supabase.js';
import { decodeItems } from './cart.js';
import { perfumes } from '../../src/data/perfumes.js';
import { CURRENCY, fromPaise, toRupees } from '../../src/lib/pricing.js';

/** Postgres unique_violation — the order is already stored. */
const UNIQUE_VIOLATION = '23505';

export type PaidOrder = {
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  /** Total actually charged, in paise. */
  amountPaise: number;
  email: string | null;
  userId: string | null;
  /** Compact cart snapshot from the order's `notes.items`. */
  encodedItems: string | undefined;
};

/**
 * Writes the order and its lines. Returns `true` if this call stored it,
 * `false` if it was already there (or Supabase isn't configured).
 */
export async function persistOrder(order: PaidOrder): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) {
    console.warn('[orders] Supabase not configured — order %s not stored.', order.razorpayOrderId);
    return false;
  }

  const { data: row, error } = await supabase
    .from('orders')
    .insert({
      razorpay_order_id: order.razorpayOrderId,
      razorpay_payment_id: order.razorpayPaymentId,
      user_id: order.userId,
      email: order.email,
      amount_total: fromPaise(order.amountPaise),
      currency: CURRENCY.toLowerCase(),
      status: 'paid',
    })
    .select('id')
    .single();

  if (error) {
    if ((error as { code?: string }).code === UNIQUE_VIOLATION) return false;
    throw error;
  }

  // Line names and unit prices are re-derived from our catalogue, never taken
  // from the payment payload.
  const rows = decodeItems(order.encodedItems).map((it) => {
    const p = perfumes.find((x) => x.id === it.id);
    return {
      order_id: row.id,
      product_id: it.id,
      name: p?.name ?? it.id,
      unit_amount: p ? toRupees(p.price) : 0,
      qty: it.qty,
    };
  });

  if (rows.length > 0) {
    const { error: itemsError } = await supabase.from('order_items').insert(rows);
    if (itemsError) throw itemsError;
  }

  return true;
}
