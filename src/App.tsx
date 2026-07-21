import { useEffect } from 'react';
import Scene from './three/Scene';
import Header from './ui/Header';
import Intro from './ui/Intro';
import Hint from './ui/Hint';
import ProductPanel from './ui/ProductPanel';
import CartDrawer from './ui/CartDrawer';
import AccountPanel from './ui/AccountPanel';
import CheckoutResult from './ui/CheckoutResult';
import { useAuth } from './store/useAuth';

export default function App() {
  // Restore any existing Supabase session on load.
  const initAuth = useAuth((s) => s.init);
  useEffect(() => initAuth(), [initAuth]);

  return (
    <>
      {/* The WebGL world. */}
      <Scene />

      {/* 2D chrome floating above the canvas. */}
      <div className="overlay">
        <Header />
        <ProductPanel />
        <Hint />
        <CartDrawer />
        <AccountPanel />
        <CheckoutResult />
      </div>

      {/* Full-screen intro gate. */}
      <Intro />
    </>
  );
}
