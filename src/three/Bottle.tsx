import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useCursor } from '@react-three/drei';
import * as THREE from 'three';
import type { BottleShape, Perfume } from '../data/perfumes';

/**
 * Builds the outer glass silhouette as a lathe profile (a 2D outline spun
 * around the Y axis). Tweaking the `shape` numbers in perfumes.ts reshapes
 * the flacon with no new geometry code.
 */
function buildGlassProfile(s: BottleShape): THREE.Vector2[] {
  const { radius: R, height: H, neck, shoulder } = s;
  const pts: THREE.Vector2[] = [];
  pts.push(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(R * 0.9, 0));
  pts.push(new THREE.Vector2(R, 0.05));
  pts.push(new THREE.Vector2(R, H * 0.66));

  // Shoulder: curves from the body radius down to the neck radius. A higher
  // `shoulder` keeps the body wide longer, giving a squarer profile.
  const yb = H * 0.66;
  const yt = H;
  const steps = 9;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const y = yb + (yt - yb) * t;
    const k = Math.pow(t, 1 + shoulder * 2.0);
    const r = R + (neck - R) * k;
    pts.push(new THREE.Vector2(r, y));
  }

  // Neck.
  pts.push(new THREE.Vector2(neck, H + 0.12));
  pts.push(new THREE.Vector2(neck * 1.04, H + 0.13)); // tiny lip
  return pts;
}

/** Inner liquid volume, filled to `fill` of the body height. */
function buildLiquidProfile(s: BottleShape): THREE.Vector2[] {
  const R = Math.max(s.radius - 0.04, 0.05);
  const fillY = s.height * s.fill;
  return [
    new THREE.Vector2(0, 0.06),
    new THREE.Vector2(R * 0.88, 0.06),
    new THREE.Vector2(R, 0.1),
    new THREE.Vector2(R, fillY),
    new THREE.Vector2(0, fillY),
  ];
}

type CapProps = { shape: BottleShape; color: string; y: number };

/** The metallic stopper. Geometry varies by `shape.cap`. */
function Cap({ shape, color, y }: CapProps) {
  const n = shape.neck;
  const mat = (
    <meshStandardMaterial
      color={color}
      metalness={0.95}
      roughness={0.22}
      envMapIntensity={1.4}
      emissive={color}
      emissiveIntensity={0.04}
    />
  );

  return (
    <group position={[0, y, 0]}>
      {/* collar that grips the neck */}
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[n * 1.08, n * 1.08, 0.06, 32]} />
        {mat}
      </mesh>

      {shape.cap === 'dome' && (
        <mesh position={[0, 0.13, 0]} scale={[1, 0.78, 1]}>
          <sphereGeometry args={[n * 1.55, 32, 24]} />
          {mat}
        </mesh>
      )}
      {shape.cap === 'tall' && (
        <mesh position={[0, 0.26, 0]}>
          <cylinderGeometry args={[n * 1.15, n * 1.15, 0.42, 32]} />
          {mat}
        </mesh>
      )}
      {shape.cap === 'cube' && (
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={[n * 2.3, 0.3, n * 2.3]} />
          {mat}
        </mesh>
      )}
      {shape.cap === 'disc' && (
        <mesh position={[0, 0.11, 0]}>
          <cylinderGeometry args={[n * 2.0, n * 2.0, 0.14, 40]} />
          {mat}
        </mesh>
      )}
    </group>
  );
}

type BottleProps = {
  perfume: Perfume;
  selected: boolean;
  dimmed: boolean;
  onSelect: (id: string) => void;
};

export default function Bottle({ perfume, selected, dimmed, onSelect }: BottleProps) {
  const group = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);

  const glassPts = useMemo(() => buildGlassProfile(perfume.shape), [perfume.shape]);
  const liquidPts = useMemo(() => buildLiquidProfile(perfume.shape), [perfume.shape]);
  const capY = perfume.shape.height + 0.13;

  // Targets the gentle idle behaviour lerps toward.
  const spin = useRef(0);

  useFrame((_, dt) => {
    if (!group.current) return;
    // Slow self-rotation; faster while focused or hovered.
    const speed = selected ? 0.6 : hovered ? 0.5 : 0.18;
    spin.current += dt * speed;
    group.current.rotation.y = spin.current;

    // Lift + scale pop on focus/hover.
    const targetScale = selected ? 1.18 : hovered ? 1.06 : 1;
    const targetLift = selected ? 0.18 : hovered ? 0.06 : 0;
    const s = THREE.MathUtils.damp(group.current.scale.x, targetScale, 8, dt);
    group.current.scale.setScalar(s);
    group.current.position.y = THREE.MathUtils.damp(group.current.position.y, targetLift, 8, dt);
  });

  const liquidGlow = selected ? 1.5 : hovered ? 0.95 : 0.6;
  const glassOpacity = dimmed ? 0.5 : 1;

  return (
    <group
      ref={group}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(perfume.id);
      }}
    >
      {/* Liquid — a solid glowing colour so the scent reads at a glance. */}
      <mesh>
        <latheGeometry args={[liquidPts, 64]} />
        <meshPhysicalMaterial
          color={perfume.accent}
          emissive={perfume.accent}
          emissiveIntensity={liquidGlow}
          roughness={0.3}
          transmission={0.12}
          thickness={1.0}
          ior={1.4}
          transparent
          opacity={dimmed ? 0.75 : 1}
        />
      </mesh>

      {/* Glass shell — kept near-clear with only a faint accent tint, so the
          coloured liquid shines through instead of reading as black. */}
      <mesh>
        <latheGeometry args={[glassPts, 64]} />
        <meshPhysicalMaterial
          color="#f3f5f6"
          transmission={1}
          thickness={0.7}
          roughness={0.05}
          ior={1.5}
          clearcoat={1}
          clearcoatRoughness={0.06}
          specularIntensity={1}
          envMapIntensity={1.6}
          attenuationColor={perfume.accent}
          attenuationDistance={2.4}
          transparent
          opacity={glassOpacity}
        />
      </mesh>

      <Cap shape={perfume.shape} color={perfume.cap} y={capY} />
    </group>
  );
}
