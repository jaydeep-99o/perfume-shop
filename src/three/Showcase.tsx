import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import Bottle from './Bottle';
import { perfumes } from '../data/perfumes';
import { useStore } from '../store/useStore';

const RING = 2.7; // radius of the carousel
const DRAG_THRESHOLD = 8; // px of movement before a press counts as a drag

/** Returns the value ≡ base (mod 2π) that is closest to `current`. */
function nearestEquivalent(current: number, base: number) {
  const twoPi = Math.PI * 2;
  const k = Math.round((current - base) / twoPi);
  return base + k * twoPi;
}

/**
 * Glides the camera between an "overview" framing and a close-up of the
 * focused bottle. Pure damping each frame — no controls library — so the
 * motion stays cinematic and predictable.
 */
function CameraRig() {
  const { camera } = useThree();
  const selectedId = useStore((s) => s.selectedId);
  const look = useRef(new THREE.Vector3(0, 0.9, 0));

  useFrame((_, dt) => {
    const focused = !!selectedId;
    const tp = focused ? [0.65, 1.2, RING + 2.05] : [0, 1.75, 7.6];
    const tl = focused ? [-0.15, 0.95, RING] : [0, 0.9, 0];

    camera.position.x = THREE.MathUtils.damp(camera.position.x, tp[0], 4, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, tp[1], 4, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, tp[2], 4, dt);

    look.current.x = THREE.MathUtils.damp(look.current.x, tl[0], 4, dt);
    look.current.y = THREE.MathUtils.damp(look.current.y, tl[1], 4, dt);
    look.current.z = THREE.MathUtils.damp(look.current.z, tl[2], 4, dt);
    camera.lookAt(look.current);
  });

  return null;
}

export default function Showcase() {
  const ring = useRef<THREE.Group>(null);
  const { gl } = useThree();

  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const deselect = useStore((s) => s.deselect);

  const step = (Math.PI * 2) / perfumes.length;

  // Ring rotation: `rot` is the live angle, `target` is where it's heading.
  const rot = useRef(0);
  const target = useRef(0);

  // Drag bookkeeping (kept in refs so listeners never go stale).
  const dragging = useRef(false);
  const moved = useRef(0);
  const lastX = useRef(0);
  const hit = useRef(false); // did this press land on a bottle?
  const fromCanvas = useRef(false); // did this press start on the 3D canvas?

  // Bring a given bottle to the front when it's selected externally/programmatically.
  const selectedIndex = useMemo(
    () => perfumes.findIndex((p) => p.id === selectedId),
    [selectedId],
  );
  useEffect(() => {
    if (selectedIndex >= 0) {
      target.current = nearestEquivalent(rot.current, -selectedIndex * step);
    }
  }, [selectedIndex, step]);

  // Pointer drag handling on the canvas element.
  useEffect(() => {
    const el = gl.domElement;

    // `down`/`move` are bound to the canvas, so they only fire for presses that
    // begin on the 3D scene — never for clicks on the overlay UI on top of it.
    const down = (e: PointerEvent) => {
      dragging.current = true;
      fromCanvas.current = true;
      moved.current = 0;
      lastX.current = e.clientX;
      hit.current = false;
    };
    const move = (e: PointerEvent) => {
      if (!dragging.current) return;
      const dx = e.clientX - lastX.current;
      lastX.current = e.clientX;
      moved.current += Math.abs(dx);
      target.current -= dx * 0.006; // drag right → spin toward you
    };
    // `up` is bound to the window so a drag can end anywhere, but it only acts
    // when the press originated on the canvas.
    const up = () => {
      dragging.current = false;
      if (!fromCanvas.current) return; // click landed on overlay UI — ignore
      fromCanvas.current = false;
      const wasDrag = moved.current > DRAG_THRESHOLD;
      // Let R3F's click (which sets hit.current) run first, then decide.
      setTimeout(() => {
        if (!wasDrag && !hit.current) deselect();
        hit.current = false;
      }, 0);
    };

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [gl, deselect]);

  const handleSelect = (id: string) => {
    if (moved.current > DRAG_THRESHOLD) return; // it was a drag, not a tap
    hit.current = true;
    const i = perfumes.findIndex((p) => p.id === id);
    target.current = nearestEquivalent(rot.current, -i * step);
    select(id);
  };

  useFrame((_, dt) => {
    if (!ring.current) return;
    // Idle auto-rotation only when nothing is focused and not being dragged.
    if (!selectedId && !dragging.current) {
      target.current += dt * 0.12;
    }
    rot.current = THREE.MathUtils.damp(rot.current, target.current, 5, dt);
    ring.current.rotation.y = rot.current;
  });

  return (
    <>
      <CameraRig />
      <group ref={ring}>
        {perfumes.map((p, i) => {
          const a = i * step;
          return (
            <group key={p.id} position={[Math.sin(a) * RING, 0, Math.cos(a) * RING]}>
              <Bottle
                perfume={p}
                selected={selectedId === p.id}
                dimmed={!!selectedId && selectedId !== p.id}
                onSelect={handleSelect}
              />
            </group>
          );
        })}
      </group>
    </>
  );
}
