import { useStore } from '../store/useStore';

export default function Hint() {
  const entered = useStore((s) => s.entered);
  const selectedId = useStore((s) => s.selectedId);
  const show = entered && !selectedId;

  return (
    <div className="hint" style={{ opacity: show ? 1 : 0 }}>
      <span className="dot" />
      Drag to explore &middot; Click a bottle
    </div>
  );
}
