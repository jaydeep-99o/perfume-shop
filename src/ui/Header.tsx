import { useStore, selectCartCount } from '../store/useStore';
import { useAuth } from '../store/useAuth';

export default function Header() {
  const count = useStore(selectCartCount);
  const openCart = useStore((s) => s.openCart);
  const openAccount = useAuth((s) => s.openPanel);
  const user = useAuth((s) => s.user);

  return (
    <header className="header">
      <div className="brand">
        <span className="mark">ÉCLAT</span>
        <span className="sub">Maison de Parfum</span>
      </div>
      <div className="header-actions">
        <button className="cart-btn ghost" onClick={openAccount}>
          {user ? 'Account' : 'Sign in'}
        </button>
        <button className="cart-btn" onClick={openCart}>
          Bag
          {count > 0 && <span className="count">{count}</span>}
        </button>
      </div>
    </header>
  );
}
