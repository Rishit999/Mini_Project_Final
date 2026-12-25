import React from 'react';

interface FunctionalTurfProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  onClick?: () => void;
}

export default function FunctionalTurf({ position = [0, 0, 0], rotation = [0, 0, 0], onClick }: FunctionalTurfProps) {
  return (
    <group position={position} rotation={rotation} onClick={(e) => { e.stopPropagation(); onClick?.(); }}>
      {/* High-Performance Green Sled/Sprint Turf Strip */}
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[4.2, 0.035, 3.8]} />
        <meshStandardMaterial color="#15803d" roughness={0.9} />
      </mesh>

      {/* White Sprint Yard Markings & Agility Ladder Lines */}
      {[-1.2, -0.4, 0.4, 1.2].map((z, i) => (
        <mesh key={`line-${i}`} position={[0, 0.039, z]}>
          <planeGeometry args={[3.8, 0.06]} />
          <meshStandardMaterial color="#ffffff" roughness={0.8} />
        </mesh>
      ))}

      {/* Row of Cast-Iron Competition Kettlebells */}
      {[-1.2, -0.8, -0.4, 0].map((x, i) => {
        const kbColors = ['#eab308', '#3b82f6', '#ef4444', '#10b981'];
        const r = 0.09 + i * 0.015;
        return (
          <group key={`kb-${i}`} position={[x, 0.12 + i * 0.015, -1.2]}>
            {/* Spherical Base */}
            <mesh castShadow>
              <sphereGeometry args={[r, 24, 24]} />
              <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.4} />
            </mesh>
            {/* Color Identification Band */}
            <mesh position={[0, 0.02, 0]}>
              <cylinderGeometry args={[r * 1.01, r * 1.01, 0.03, 24]} />
              <meshStandardMaterial color={kbColors[i]} roughness={0.5} />
            </mesh>
            {/* Cast Handle */}
            <mesh position={[0, r + 0.05, 0]}>
              <torusGeometry args={[0.06, 0.014, 12, 24, Math.PI]} />
              <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} />
            </mesh>
          </group>
        );
      })}

      {/* Heavy-Duty Wood/High-Density Foam Plyometric Jump Box */}
      <mesh position={[1.1, 0.35, -1.0]} castShadow receiveShadow>
        <boxGeometry args={[0.65, 0.7, 0.55]} />
        <meshStandardMaterial color="#1e293b" metalness={0.2} roughness={0.7} />
      </mesh>
      {/* Plyo Box Top Grip Surface */}
      <mesh position={[1.1, 0.705, -1.0]}>
        <planeGeometry args={[0.61, 0.51]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.9} />
      </mesh>

      {/* Medicine / Slam Balls */}
      {[0.5, 0.8].map((x, i) => (
        <mesh key={`med-${i}`} position={[x, 0.18 + i * 0.03, 1.2]} castShadow>
          <sphereGeometry args={[0.15 + i * 0.03, 20, 20]} />
          <meshStandardMaterial color="#0f172a" roughness={0.9} />
        </mesh>
      ))}

      {/* Coiled Heavy Battle Ropes */}
      <group position={[-1.2, 0.08, 1.2]}>
        {[0.18, 0.28, 0.38].map((radius, i) => (
          <mesh key={`rope-${i}`} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[radius, 0.035, 12, 32]} />
            <meshStandardMaterial color="#1c1917" roughness={0.95} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
