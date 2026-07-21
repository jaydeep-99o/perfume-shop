import { MeshReflectorMaterial, ContactShadows } from '@react-three/drei';

/** A dark, polished floor that catches a soft reflection of the bottles. */
export default function Floor() {
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]}>
        <planeGeometry args={[60, 60]} />
        <MeshReflectorMaterial
          resolution={1024}
          mixBlur={1}
          mixStrength={4}
          blur={[300, 90]}
          roughness={0.85}
          depthScale={1.1}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.3}
          color="#0a0807"
          metalness={0.55}
        />
      </mesh>
      {/* Soft grounding shadow under each bottle. */}
      <ContactShadows
        position={[0, 0.002, 0]}
        opacity={0.55}
        scale={16}
        blur={2.6}
        far={5}
        color="#000000"
      />
    </>
  );
}
