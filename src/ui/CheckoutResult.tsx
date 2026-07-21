import { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';

type Result = 'success' | 'cancel' | null;

/**
 * Stripe redirects back to our success/cancel URLs after the hosted payment
 * page. We read the query param once on load to show a confirmation (and empty
 * the bag), then strip it from the URL so a refresh doesn't replay it.
 */
export default function CheckoutResult() {
  const [result, setResult] = useState<Result>(null);
  const clearCart = useStore((s) => s.clearCart);
  const closeCart = useStore((s) => s.closeCart);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('checkout');
    if (status === 'success') {
      setResult('success');
      clearCart();
      closeCart();
    } else if (status === 'cancel') {
      setResult('cancel');
    }
    if (status) {
      // Remove the query string without reloading.
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [clearCart, closeCart]);

  if (!result) return null;

  return (
    <div className="result" onClick={() => setResult(null)}>
      <div className="result-card" onClick={(e) => e.stopPropagation()}>
        {result === 'success' ? (
          <>
            <div className="result-mark">✦</div>
            <h2>Thank you</h2>
            <p>
              Your order is confirmed. A receipt is on its way, and your fragrances will
              be on theirs.
            </p>
          </>
        ) : (
          <>
            <div className="result-mark">‹‹</div>
            <h2>Checkout paused</h2>
            <p>No charge was made. Your bag is just as you left it whenever you’re ready.</p>
          </>
        )}
        <button className="enter-btn" onClick={() => setResult(null)}>
          Continue exploring
        </button>
      </div>
    </div>
  );
}
