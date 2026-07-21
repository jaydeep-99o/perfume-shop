import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import Showcase from './Showcase';
import Floor from './Floor';
import Lighting from './Lighting';
import Effects from './Effects';

export default function Scene() {
  return (
    <Canvas
      className="scene"
      dpr={[1, 1.8]}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      camera={{ position: [0, 1.75, 7.6], fov: 42, near: 0.1, far: 100 }}
      style={{ touchAction: 'none' }}
    >
      <color attach="background" args={['#0a0807']} />
      <fog attach="fog" args={['#0a0807', 9, 22]} />
      <Suspense fallback={null}>
        <Lighting />
        <Showcase />
        <Floor />
        <Effects />
      </Suspense>
    </Canvas>
  );
}
