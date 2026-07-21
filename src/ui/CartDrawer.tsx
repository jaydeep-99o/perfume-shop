import { useState } from 'react';
import { useStore, selectCartTotal } from '../store/useStore';
import { useAuth } from '../store/useAuth';
import { perfumes } from '../data/perfumes';

export default function CartDrawer() {
  const open = useStore((s) => s.cartOpen);
  const close = useStore((s) => s.closeCart);
  const cart = useStore((s) => s.cart);
  const setQty = useStore((s) => s.setQty);
  const remove = useStore((s) => s.removeFromCart);
  const total = useStore(selectCartTotal);
  const user = useAuth((s) => s.user);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkout = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart,
          userId: user?.id,
          email: user?.email ?? undefined,
        }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (data.url) {
        // Hand off to Stripe's hosted, PCI-compliant payment page.
        window.location.href = data.url;
        return;
      }
      setError(data.error ?? 'Could not start checkout.');
    } catch {
      setError('Could not reach checkout. Is the API running? (vercel dev)');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={`scrim ${open ? 'open' : ''}`} onClick={close} />
      <aside className={`cart ${open ? 'open' : ''}`}>
        <div className="cart-head">
          <h3>Your Bag</h3>
          <button className="close" onClick={close} aria-label="Close bag">
            ✕
          </button>
        </div>

        <div className="cart-lines">
          {cart.length === 0 ? (
            <div className="cart-empty">Your atelier bag is empty.</div>
          ) : (
            cart.map((line) => {
              const p = perfumes.find((x) => x.id === line.id);
              if (!p) return null;
              return (
                <div className="line" key={line.id}>
                  <div
                    className="swatch"
                    style={{
                      background: `linear-gradient(160deg, ${p.cap} 0%, ${p.accent} 60%, ${p.glass} 100%)`,
                    }}
                  />
                  <div className="info">
                    <div className="nm">{p.name}</div>
                    <div className="pr">
                      ${p.price} &middot; {p.volumeMl} ml
                    </div>
                    <div className="qty">
                      <button onClick={() => setQty(line.id, line.qty - 1)} aria-label="Decrease">
                        –
                      </button>
                      <span className="n">{line.qty}</span>
                      <button onClick={() => setQty(line.id, line.qty + 1)} aria-label="Increase">
                        +
                      </button>
                    </div>
                  </div>
                  <button className="remove" onClick={() => remove(line.id)}>
                    Remove
                  </button>
                </div>
              );
            })
          )}
        </div>

        {cart.length > 0 && (
          <div className="cart-foot">
            <div className="total-row">
              <span className="lbl">Total</span>
              <span className="amt">${total}</span>
            </div>
            {error && <div className="checkout-error">{error}</div>}
            <button className="checkout-btn" onClick={checkout} disabled={busy}>
              {busy ? 'Redirecting…' : 'Checkout'}
            </button>
            <div className="checkout-note">Secure payment via Stripe &middot; Samples with every order</div>
          </div>
        )}
      </aside>
    </>
  );
}
