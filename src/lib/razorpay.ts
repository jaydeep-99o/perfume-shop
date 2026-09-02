// Razorpay Checkout loader.
//
// Razorpay's Checkout is a hosted modal: we inject their script, hand it an
// order id created server-side, and they render the card/UPI/netbanking form
// inside an iframe. Card details are entered on Razorpay's origin, never ours,
// which is what keeps our PCI scope minimal — the same property the old Stripe
// hosted page gave us, without the full-page redirect.

const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

/** The handshake Razorpay hands back once a payment is authorised. */
export type RazorpayResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

export type RazorpayOptions = {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description?: string;
  image?: string;
  prefill?: { name?: string; email?: string; contact?: string };
  notes?: Record<string, string>;
  theme?: { color?: string; backdrop_color?: string };
  handler: (response: RazorpayResponse) => void;
  modal?: { ondismiss?: () => void; escape?: boolean };
};

type RazorpayInstance = {
  open: () => void;
  on: (event: string, cb: (payload: unknown) => void) => void;
};

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

let pending: Promise<void> | null = null;

/** Injects checkout.js once; repeat callers share the same in-flight promise. */
export function loadRazorpayCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();

  if (!pending) {
    pending = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = CHECKOUT_SRC;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        // Clear the cache so a later attempt can retry rather than replaying
        // the rejection forever.
        pending = null;
        reject(new Error('Could not load the payment window. Check your connection.'));
      };
      document.head.appendChild(script);
    });
  }

  return pending;
}

/** Opens the Checkout modal. Assumes `loadRazorpayCheckout()` has resolved. */
export function openRazorpayCheckout(options: RazorpayOptions): void {
  if (!window.Razorpay) throw new Error('Payment window is not ready.');
  const instance = new window.Razorpay(options);
  instance.open();
}
