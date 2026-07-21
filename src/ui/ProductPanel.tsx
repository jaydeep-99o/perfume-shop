import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { getPerfume } from '../data/perfumes';

export default function ProductPanel() {
  const selectedId = useStore((s) => s.selectedId);
  const deselect = useStore((s) => s.deselect);
  const addToCart = useStore((s) => s.addToCart);

  const [added, setAdded] = useState(false);

  // Keep showing the last product while the panel slides out.
  const live = getPerfume(selectedId);
  const last = useRef(live);
  if (live) last.current = live;
  const p = live ?? last.current;

  const open = !!selectedId;

  // Reset the "added" flash whenever the focused product changes.
  useEffect(() => setAdded(false), [selectedId]);

  if (!p) return <aside className="panel" />;

  const onAdd = () => {
    addToCart(p.id);
    setAdded(true);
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
          <span className="price">${p.price}</span>
          <span className="vol">{p.volumeMl} ml</span>
        </div>
        <button className={`add-btn ${added ? 'added' : ''}`} onClick={onAdd}>
          {added ? 'Added to bag ✓' : 'Add to bag'}
        </button>
      </div>
    </aside>
  );
}
