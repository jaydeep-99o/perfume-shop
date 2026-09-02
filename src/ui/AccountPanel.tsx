import { useEffect, useState } from 'react';
import { useAuth } from '../store/useAuth';
import { supabase } from '../lib/supabase';
import { formatRupees } from '../lib/pricing';

type OrderItem = { name: string; qty: number; unit_amount: number };
type Order = {
  id: string;
  created_at: string;
  amount_total: number;
  currency: string;
  status: string;
  order_items: OrderItem[];
};

export default function AccountPanel() {
  const { open, closePanel, configured, ready, user, busy, error, notice, signIn, signUp, signOut } =
    useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // The result is tagged with the user it belongs to, so "still loading" is
  // derived by comparing tags rather than by blanking the state at the top of
  // the effect. Clearing it there would be a synchronous setState in an effect
  // body — a cascading render, and the thing that made this component's data
  // flow hard to follow.
  const [result, setResult] = useState<{
    userId: string;
    orders: Order[] | null;
    error: string | null;
  } | null>(null);

  const userId = user?.id ?? null;

  // Load this customer's order history once they're signed in.
  useEffect(() => {
    if (!open || !userId || !supabase) return;
    let cancelled = false;
    supabase
      .from('orders')
      .select('id, created_at, amount_total, currency, status, order_items(name, qty, unit_amount)')
      .order('created_at', { ascending: false })
      .then(({ data, error: e }) => {
        if (cancelled) return;
        setResult({
          userId,
          orders: e ? null : ((data ?? []) as Order[]),
          error: e ? e.message : null,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [open, userId]);

  // Anything tagged with a different user is a previous session's data.
  const current = result && result.userId === userId ? result : null;
  const orders = current?.orders ?? null;
  const ordersError = current?.error ?? null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'signin') signIn(email.trim(), password);
    else signUp(email.trim(), password);
  };

  return (
    <>
      <div className={`scrim ${open ? 'open' : ''}`} onClick={closePanel} />
      <aside className={`account ${open ? 'open' : ''}`}>
        <div className="cart-head">
          <h3>{user ? 'Your Account' : 'Account'}</h3>
          <button className="close" onClick={closePanel} aria-label="Close account">
            ✕
          </button>
        </div>

        <div className="account-body">
          {!configured ? (
            <div className="account-note">
              <p>Accounts &amp; order history need Supabase.</p>
              <p className="dim">
                Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to{' '}
                <code>.env.local</code> and run the schema in <code>supabase/schema.sql</code>.
                See the README.
              </p>
            </div>
          ) : !ready ? (
            <div className="account-note dim">Loading…</div>
          ) : !user ? (
            <form className="auth-form" onSubmit={submit}>
              <div className="auth-tabs">
                <button
                  type="button"
                  className={mode === 'signin' ? 'on' : ''}
                  onClick={() => setMode('signin')}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className={mode === 'signup' ? 'on' : ''}
                  onClick={() => setMode('signup')}
                >
                  Create account
                </button>
              </div>

              <label>
                <span>Email</span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label>
                <span>Password</span>
                <input
                  type="password"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>

              {error && <div className="checkout-error">{error}</div>}
              {notice && <div className="account-notice">{notice}</div>}

              <button className="add-btn" type="submit" disabled={busy}>
                {busy ? 'One moment…' : mode === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            </form>
          ) : (
            <div className="account-in">
              <div className="account-hello">
                <span className="dim">Signed in as</span>
                <div className="email">{user.email}</div>
              </div>

              <div className="orders">
                <div className="orders-head">Order history</div>
                {ordersError && <div className="checkout-error">{ordersError}</div>}
                {orders === null && !ordersError && <div className="dim">Loading orders…</div>}
                {orders && orders.length === 0 && (
                  <div className="dim">No orders yet — your future favourites await.</div>
                )}
                {orders &&
                  orders.map((o) => (
                    <div className="order" key={o.id}>
                      <div className="order-top">
                        <span>{new Date(o.created_at).toLocaleDateString()}</span>
                        <span className="amt">
                          {formatRupees(Number(o.amount_total))}
                        </span>
                      </div>
                      <div className="order-items">
                        {o.order_items.map((it, i) => (
                          <span key={i}>
                            {it.qty}× {it.name}
                          </span>
                        ))}
                      </div>
                      <div className="order-status">{o.status}</div>
                    </div>
                  ))}
              </div>

              <button className="signout-btn" onClick={signOut}>
                Sign out
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
