// Authoritative cart pricing.
//
// The browser tells us *which* products and *how many* — never what they cost.
// Every line is re-looked-up in our own catalogue and re-priced here, so a
// tampered request can't buy a ₹18,700 perfume for ₹1.

import { perfumes } from '../../src/data/perfumes.js';
import { toPaise } from '../../src/lib/pricing.js';

export type CartItem = { id: string; qty: number };

export type PricedLine = {
  id: string;
  name: string;
  description: string;
  qty: number;
  /** Price of ONE unit, in paise. */
  unitPaise: number;
  /** unitPaise × qty. */
  subtotalPaise: number;
};

export type PricedCart = {
  lines: PricedLine[];
  totalPaise: number;
};

const MAX_QTY = 99;

/** Razorpay caps each `notes` value at 256 characters. */
const NOTES_VALUE_LIMIT = 256;

export class CartError extends Error {}

/** Pull a well-formed item list out of an untrusted JSON body. */
export function parseItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (i): i is CartItem =>
        !!i &&
        typeof i === 'object' &&
        typeof (i as CartItem).id === 'string' &&
        typeof (i as CartItem).qty === 'number' &&
        Number.isFinite((i as CartItem).qty),
    )
    .map((i) => ({ id: i.id, qty: i.qty }));
}

/** Re-price a cart from the catalogue. Throws on anything we don't sell. */
export function priceCart(items: CartItem[]): PricedCart {
  if (items.length === 0) throw new CartError('Your bag is empty.');

  const lines = items.map((item) => {
    const p = perfumes.find((x) => x.id === item.id);
    if (!p) throw new CartError(`Unknown product: ${item.id}`);

    const qty = Math.max(1, Math.min(MAX_QTY, Math.floor(item.qty)));
    const unitPaise = toPaise(p.price);

    return {
      id: p.id,
      name: p.name,
      description: `${p.subtitle} · ${p.volumeMl} ml`,
      qty,
      unitPaise,
      subtotalPaise: unitPaise * qty,
    };
  });

  return {
    lines,
    totalPaise: lines.reduce((sum, l) => sum + l.subtotalPaise, 0),
  };
}

/**
 * Compact cart snapshot for Razorpay `notes`, e.g. `noir-velour:1,oud-mystique:2`.
 * The webhook decodes this to rebuild order lines, so it has to survive the
 * round trip inside Razorpay's 256-character limit.
 */
export function encodeItems(items: CartItem[]): string {
  const encoded = items.map((i) => `${i.id}:${Math.max(1, Math.floor(i.qty))}`).join(',');
  if (encoded.length > NOTES_VALUE_LIMIT) {
    throw new CartError('Too many distinct items in one order.');
  }
  return encoded;
}

/** Inverse of `encodeItems`. Tolerates junk — a bad note must not lose an order. */
export function decodeItems(encoded: string | undefined): CartItem[] {
  if (!encoded) return [];
  return encoded
    .split(',')
    .map((pair) => {
      const idx = pair.lastIndexOf(':');
      if (idx <= 0) return null;
      const id = pair.slice(0, idx);
      const qty = Number.parseInt(pair.slice(idx + 1), 10);
      if (!Number.isFinite(qty) || qty < 1) return null;
      return { id, qty };
    })
    .filter((x): x is CartItem => x !== null);
}
