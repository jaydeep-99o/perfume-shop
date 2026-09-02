import { create } from 'zustand';
import { perfumes } from '../data/perfumes';
import { toRupees } from '../lib/pricing';

export type CartLine = { id: string; qty: number };

/**
 * Outcome of the last checkout attempt. Razorpay Checkout is a modal, not a
 * redirect, so this is driven by the payment handler rather than read back off
 * a `?checkout=` query parameter the way the old Stripe flow did.
 */
export type CheckoutOutcome = 'success' | 'cancel' | null;

type State = {
  /** Currently focused bottle (camera pushed in, panel open). */
  selectedId: string | null;
  /**
   * The last bottle that was focused. Deliberately NOT cleared on deselect: the
   * product panel slides out over ~400ms and needs something to render for the
   * whole animation, or it flashes empty on the way off screen.
   */
  lastSelectedId: string | null;
  /**
   * Product currently showing the transient "Added to bag ✓" confirmation.
   * Lives here rather than in the panel so it clears on every selection change
   * — including a deselect triggered by clicking empty space in the 3D scene,
   * which the panel itself never hears about.
   */
  addedFlashId: string | null;
  /** Has the user dismissed the intro overlay? */
  entered: boolean;
  cart: CartLine[];
  cartOpen: boolean;
  checkoutOutcome: CheckoutOutcome;

  enter: () => void;
  select: (id: string) => void;
  deselect: () => void;
  flashAdded: (id: string) => void;

  addToCart: (id: string) => void;
  removeFromCart: (id: string) => void;
  setQty: (id: string, qty: number) => void;
  clearCart: () => void;
  openCart: () => void;
  closeCart: () => void;
  /** `'success'` also empties the bag and closes the drawer. */
  setCheckoutOutcome: (outcome: CheckoutOutcome) => void;
};

export const useStore = create<State>((set) => ({
  selectedId: null,
  lastSelectedId: null,
  addedFlashId: null,
  entered: false,
  cart: [],
  cartOpen: false,
  checkoutOutcome: null,

  enter: () => set({ entered: true }),
  select: (id) => set({ selectedId: id, lastSelectedId: id, addedFlashId: null }),
  deselect: () => set({ selectedId: null, addedFlashId: null }),
  flashAdded: (id) => set({ addedFlashId: id }),

  addToCart: (id) =>
    set((s) => {
      const existing = s.cart.find((l) => l.id === id);
      if (existing) {
        return { cart: s.cart.map((l) => (l.id === id ? { ...l, qty: l.qty + 1 } : l)) };
      }
      return { cart: [...s.cart, { id, qty: 1 }], cartOpen: true };
    }),

  removeFromCart: (id) => set((s) => ({ cart: s.cart.filter((l) => l.id !== id) })),

  setQty: (id, qty) =>
    set((s) => ({
      cart:
        qty <= 0
          ? s.cart.filter((l) => l.id !== id)
          : s.cart.map((l) => (l.id === id ? { ...l, qty } : l)),
    })),

  clearCart: () => set({ cart: [] }),
  openCart: () => set({ cartOpen: true }),
  closeCart: () => set({ cartOpen: false }),

  setCheckoutOutcome: (outcome) =>
    set(outcome === 'success' ? { checkoutOutcome: outcome, cart: [], cartOpen: false } : { checkoutOutcome: outcome }),
}));

// Expose the store on `window` during development for quick console testing.
if (import.meta.env.DEV) {
  (window as unknown as { store: typeof useStore }).store = useStore;
}

// Derived selectors --------------------------------------------------------

export const selectCartCount = (s: State) =>
  s.cart.reduce((n, l) => n + l.qty, 0);

/** Bag total in whole rupees. Converted per unit so it matches the line rows
 *  — and the server's own rounding — to the last rupee. */
export const selectCartTotal = (s: State) =>
  s.cart.reduce((sum, l) => {
    const p = perfumes.find((x) => x.id === l.id);
    return sum + (p ? toRupees(p.price) * l.qty : 0);
  }, 0);
