import { useStore } from '../store/useStore';

export default function Intro() {
  const entered = useStore((s) => s.entered);
  const enter = useStore((s) => s.enter);

  return (
    <div className={`intro ${entered ? 'hidden' : ''}`}>
      <div className="intro-inner">
        <div className="kicker">Maison Éclat</div>
        <h1>
          Fragrance, in <em>another dimension</em>.
        </h1>
        <p>
          Step inside the atelier. Spin the carousel, choose a flacon, and discover the
          story held within each scent.
        </p>
        <button className="enter-btn" onClick={enter}>
          Enter the Atelier
        </button>
      </div>
    </div>
  );
}
