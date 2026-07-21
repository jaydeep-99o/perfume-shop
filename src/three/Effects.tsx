import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';

/** Post-processing: bloom makes the glowing liquid sing; vignette frames it. */
export default function Effects() {
  return (
    <EffectComposer>
      <Bloom
        intensity={0.85}
        luminanceThreshold={0.2}
        luminanceSmoothing={0.9}
        mipmapBlur
      />
      <Vignette offset={0.28} darkness={0.85} />
    </EffectComposer>
  );
}
