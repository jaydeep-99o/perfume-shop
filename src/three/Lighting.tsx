import { Environment, Lightformer } from '@react-three/drei';

/**
 * Studio lighting built entirely from in-scene light panels (Lightformers),
 * so the glass gets rich reflections without downloading any external HDR
 * environment map — everything works offline.
 */
export default function Lighting() {
  return (
    <>
      <ambientLight intensity={0.18} />

      {/* Warm key light from upper right. decay=0 keeps intensities simple. */}
      <spotLight
        position={[6, 9, 5]}
        angle={0.5}
        penumbra={1}
        intensity={2.6}
        decay={0}
        color="#fff1d8"
      />
      {/* Cool rim from behind-left to separate the bottles from the dark. */}
      <pointLight position={[-7, 4, -5]} intensity={1.4} decay={0} color="#9fb8ff" />

      <Environment resolution={256}>
        <color attach="background" args={['#060504']} />
        {/* Big soft top panel. */}
        <Lightformer
          form="rect"
          intensity={3}
          position={[0, 5, -2]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[10, 10, 1]}
          color="#ffffff"
        />
        {/* Warm side panel. */}
        <Lightformer
          form="rect"
          intensity={2.2}
          position={[-5, 2, 1]}
          rotation={[0, Math.PI / 2, 0]}
          scale={[4, 8, 1]}
          color="#ffd9a0"
        />
        {/* Cool side panel. */}
        <Lightformer
          form="rect"
          intensity={2}
          position={[5, 2, 1]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={[4, 8, 1]}
          color="#a9c6ff"
        />
        {/* Glint ring overhead for sparkle on the caps. */}
        <Lightformer form="ring" intensity={2} position={[0, 4, 2]} scale={3} color="#ffffff" />
      </Environment>
    </>
  );
}
