// Single source of truth for money.
//
// The catalogue is authored in USD (see `data/perfumes.ts`), but Razorpay test
// accounts settle in INR — international currencies need account activation,
// which a local project won't have. So every price is converted here, in one
// place, and both the browser and the server import this module. If the two
// ever disagreed, customers would see one number and be charged another.

/** Catalogue USD → INR. Adjust here and the whole store follows. */
export const USD_TO_INR = 85;

/** Razorpay settlement currency. */
export const CURRENCY = 'INR';

/** Catalogue USD → whole rupees (what we display). */
export function toRupees(usd: number): number {
  return Math.round(usd * USD_TO_INR);
}

/**
 * Catalogue USD → paise (what we charge). Razorpay takes integer paise, and
 * rounding here — rather than on a total — keeps line items and the order sum
 * consistent to the last paisa.
 */
export function toPaise(usd: number): number {
  return Math.round(usd * USD_TO_INR) * 100;
}

/** Paise → rupees, for reading amounts back off a Razorpay payload. */
export function fromPaise(paise: number): number {
  return paise / 100;
}

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: CURRENCY,
  maximumFractionDigits: 0,
});

/** Catalogue USD → a display string, e.g. `₹18,700`. */
export function formatUsdAsInr(usd: number): string {
  return inr.format(toRupees(usd));
}

/** Rupees → a display string. */
export function formatRupees(rupees: number): string {
  return inr.format(rupees);
}
