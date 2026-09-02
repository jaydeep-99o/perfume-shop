import { useStore } from '../store/useStore';

/**
 * Confirmation card shown after a payment attempt.
 *
 * The old Stripe flow redirected away and back, so this read `?checkout=` off
 * the URL. Razorpay Checkout is an in-page modal, so the outcome now comes from
 * the store — set by the payment handler in `CartDrawer` once the server has
 * verified the signature.
 */
export default function CheckoutResult() {
  const result = useStore((s) => s.checkoutOutcome);
  const setOutcome = useStore((s) => s.setCheckoutOutcome);

  if (!result) return null;

  const dismiss = () => setOutcome(null);

  return (
    <div className="result" onClick={dismiss}>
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
        <button className="enter-btn" onClick={dismiss}>
          Continue exploring
        </button>
      </div>
    </div>
  );
}
