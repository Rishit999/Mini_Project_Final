import React from 'react';

interface DumbbellRackProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  onClick?: () => void;
}

export default function DumbbellRack({ position = [0, 0, 0], rotation = [0, 0, 0], onClick }: DumbbellRackProps) {
  // Dumbbell weights definition (increasing sizes)
  const weights = [
    { weight: '5kg', radius: 0.07, width: 0.05 },
    { weight: '10kg', radius: 0.085, width: 0.06 },
    { weight: '15kg', radius: 0.1, width: 0.07 },
    { weight: '20kg', radius: 0.115, width: 0.08 },
    { weight: '25kg', radius: 0.13, width: 0.09 },
  ];

  return (
    <group position={position} rotation={rotation} onClick={(e) => { e.stopPropagation(); onClick?.(); }}>
      {/* Heavy Steel End Frames */}
      {[-1.3, 1.3].map((x, i) => (
        <group key={i} position={[x, 0, 0]}>
          {/* Base foot */}
          <mesh position={[0, 0.04, 0]} castShadow>
            <boxGeometry args={[0.08, 0.08, 0.7]} />
            <meshStandardMaterial color="#1a1a1a" metalness={0.8} roughness={0.3} />
          </mesh>
          {/* Angled vertical strut */}
          <mesh position={[0, 0.5, 0.02]} rotation={[-0.2, 0, 0]} castShadow>
            <boxGeometry args={[0.07, 0.95, 0.07]} />
            <meshStandardMaterial color="#1a1a1a" metalness={0.8} roughness={0.3} />
          </mesh>
          {/* Rear support leg */}
          <mesh position={[0, 0.38, -0.2]} rotation={[0.4, 0, 0]} castShadow>
            <boxGeometry args={[0.06, 0.75, 0.06]} />
            <meshStandardMaterial color="#1a1a1a" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      ))}

      {/* Tier 1 Rails (Lower) */}
      {[-0.1, 0.15].map((z, i) => (
        <mesh key={`t1-${i}`} position={[0, 0.45, z]} rotation={[-0.2, 0, 0]} castShadow>
          <boxGeometry args={[2.55, 0.05, 0.06]} />
          <meshStandardMaterial color="#2d3748" metalness={0.85} roughness={0.25} />
        </mesh>
      ))}

      {/* Tier 2 Rails (Upper) */}
      {[-0.2, 0.05].map((z, i) => (
        <mesh key={`t2-${i}`} position={[0, 0.82, z]} rotation={[-0.2, 0, 0]} castShadow>
          <boxGeometry args={[2.55, 0.05, 0.06]} />
          <meshStandardMaterial color="#2d3748" metalness={0.85} roughness={0.25} />
        </mesh>
      ))}

      {/* Dumbbells on Tier 1 (Lower) */}
      {weights.map((w, index) => {
        const xPos = -1.0 + index * 0.5;
        return (
          <group key={`d1-${index}`} position={[xPos, 0.52, 0.02]} rotation={[-0.2, 0, 0]}>
            {/* Chrome Handle */}
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.016, 0.016, 0.16, 16]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.1} />
            </mesh>
            {/* Left Rubber Hex Head */}
            <mesh position={[-0.11, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[w.radius, w.radius, w.width, 6]} />
              <meshStandardMaterial color="#1a202c" metalness={0.2} roughness={0.8} />
            </mesh>
            {/* Right Rubber Hex Head */}
            <mesh position={[0.11, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[w.radius, w.radius, w.width, 6]} />
              <meshStandardMaterial color="#1a202c" metalness={0.2} roughness={0.8} />
            </mesh>
          </group>
        );
      })}

      {/* Dumbbells on Tier 2 (Upper) */}
      {weights.map((w, index) => {
        const xPos = -1.0 + index * 0.5;
        return (
          <group key={`d2-${index}`} position={[xPos, 0.89, -0.08]} rotation={[-0.2, 0, 0]}>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.016, 0.016, 0.16, 16]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.1} />
            </mesh>
            <mesh position={[-0.11, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[w.radius * 0.9, w.radius * 0.9, w.width * 0.9, 6]} />
              <meshStandardMaterial color="#1a202c" metalness={0.2} roughness={0.8} />
            </mesh>
            <mesh position={[0.11, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[w.radius * 0.9, w.radius * 0.9, w.width * 0.9, 6]} />
              <meshStandardMaterial color="#1a202c" metalness={0.2} roughness={0.8} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
