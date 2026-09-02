import { useStore } from '../store/useStore';
import { getPerfume } from '../data/perfumes';
import { formatUsdAsInr } from '../lib/pricing';

export default function ProductPanel() {
  const selectedId = useStore((s) => s.selectedId);
  const lastSelectedId = useStore((s) => s.lastSelectedId);
  const deselect = useStore((s) => s.deselect);
  const addToCart = useStore((s) => s.addToCart);
  const addedFlashId = useStore((s) => s.addedFlashId);
  const flashAdded = useStore((s) => s.flashAdded);

  // While the panel slides out, `selectedId` is already null — fall back to the
  // last focused product so there is still something to render.
  const p = getPerfume(selectedId ?? lastSelectedId);

  const open = !!selectedId;

  if (!p) return <aside className="panel" />;

  const added = addedFlashId === p.id;

  const onAdd = () => {
    addToCart(p.id);
    flashAdded(p.id);
  };

  return (
    <aside className={`panel ${open ? 'open' : ''}`}>
      <button className="back" onClick={deselect}>
        &larr; Back to collection
      </button>

      <div className="eyebrow">{p.subtitle}</div>
      <h2>{p.name}</h2>
      <div className="tagline">{p.tagline}</div>
      <p className="desc">{p.description}</p>

      <div className="notes">
        <div className="note-row">
          <div className="label">Top</div>
          <div className="chips">
            {p.notes.top.map((n) => (
              <span className="chip" key={n}>
                {n}
              </span>
            ))}
          </div>
        </div>
        <div className="note-row">
          <div className="label">Heart</div>
          <div className="chips">
            {p.notes.heart.map((n) => (
              <span className="chip" key={n}>
                {n}
              </span>
            ))}
          </div>
        </div>
        <div className="note-row">
          <div className="label">Base</div>
          <div className="chips">
            {p.notes.base.map((n) => (
              <span className="chip" key={n}>
                {n}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="buy">
        <div className="price-row">
          <span className="price">{formatUsdAsInr(p.price)}</span>
          <span className="vol">{p.volumeMl} ml</span>
        </div>
        <button className={`add-btn ${added ? 'added' : ''}`} onClick={onAdd}>
          {added ? 'Added to bag ✓' : 'Add to bag'}
        </button>
      </div>
    </aside>
  );
}
