import { useState } from 'react';
import { useStore, selectCartTotal } from '../store/useStore';
import { useAuth } from '../store/useAuth';
import { perfumes } from '../data/perfumes';
import { formatRupees, formatUsdAsInr } from '../lib/pricing';
import {
  loadRazorpayCheckout,
  openRazorpayCheckout,
  type RazorpayResponse,
} from '../lib/razorpay';

type CheckoutSession = {
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
};

export default function CartDrawer() {
  const open = useStore((s) => s.cartOpen);
  const close = useStore((s) => s.closeCart);
  const cart = useStore((s) => s.cart);
  const setQty = useStore((s) => s.setQty);
  const remove = useStore((s) => s.removeFromCart);
  const total = useStore(selectCartTotal);
  const setOutcome = useStore((s) => s.setCheckoutOutcome);
  const user = useAuth((s) => s.user);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Confirm the payment server-side. The browser saying "it worked" proves
   * nothing — only the signature check against our key secret does.
   */
  const confirm = async (response: RazorpayResponse) => {
    try {
      const res = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(response),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (data.ok) {
        setOutcome('success');
      } else {
        setError(data.error ?? 'We could not verify that payment.');
      }
    } catch {
      // The money may well have left; make sure the customer knows not to retry.
      setError('Payment taken, but confirmation failed. Please contact us before retrying.');
    } finally {
      setBusy(false);
    }
  };

  const checkout = async () => {
    setBusy(true);
    setError(null);
    try {
      // The server re-prices the bag from its own catalogue and creates the
      // Razorpay order; the amount below is its number, not ours.
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart,
          userId: user?.id,
          email: user?.email ?? undefined,
        }),
      });
      const data = (await res.json()) as Partial<CheckoutSession> & { error?: string };

      if (!res.ok || !data.orderId || !data.keyId) {
        setError(data.error ?? 'Could not start checkout.');
        setBusy(false);
        return;
      }

      await loadRazorpayCheckout();

      openRazorpayCheckout({
        key: data.keyId,
        amount: data.amount as number,
        currency: data.currency as string,
        order_id: data.orderId,
        name: 'MAISON ÉCLAT',
        description: 'Maison de Parfum',
        prefill: { email: user?.email ?? undefined },
        theme: { color: '#c9a227', backdrop_color: '#0a0807' },
        handler: (response) => {
          void confirm(response);
        },
        modal: {
          // Closing the modal is a cancellation, not a failure.
          ondismiss: () => {
            setBusy(false);
            setOutcome('cancel');
          },
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach checkout.');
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
                      {formatUsdAsInr(p.price)} &middot; {p.volumeMl} ml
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
              <span className="amt">{formatRupees(total)}</span>
            </div>
            {error && <div className="checkout-error">{error}</div>}
            <button className="checkout-btn" onClick={checkout} disabled={busy}>
              {busy ? 'Opening payment…' : 'Checkout'}
            </button>
            <div className="checkout-note">
              Secure payment via Razorpay &middot; Samples with every order
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
