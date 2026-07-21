import { create } from 'zustand';
import { perfumes } from '../data/perfumes';

export type CartLine = { id: string; qty: number };

type State = {
  /** Currently focused bottle (camera pushed in, panel open). */
  selectedId: string | null;
  /** Has the user dismissed the intro overlay? */
  entered: boolean;
  cart: CartLine[];
  cartOpen: boolean;

  enter: () => void;
  select: (id: string) => void;
  deselect: () => void;

  addToCart: (id: string) => void;
  removeFromCart: (id: string) => void;
  setQty: (id: string, qty: number) => void;
  clearCart: () => void;
  openCart: () => void;
  closeCart: () => void;
};

export const useStore = create<State>((set) => ({
  selectedId: null,
  entered: false,
  cart: [],
  cartOpen: false,

  enter: () => set({ entered: true }),
  select: (id) => set({ selectedId: id }),
  deselect: () => set({ selectedId: null }),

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
}));

// Expose the store on `window` during development for quick console testing.
if (import.meta.env.DEV) {
  (window as unknown as { store: typeof useStore }).store = useStore;
}

// Derived selectors --------------------------------------------------------

export const selectCartCount = (s: State) =>
  s.cart.reduce((n, l) => n + l.qty, 0);

export const selectCartTotal = (s: State) =>
  s.cart.reduce((sum, l) => {
    const p = perfumes.find((x) => x.id === l.id);
    return sum + (p ? p.price * l.qty : 0);
  }, 0);
