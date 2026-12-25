import React from 'react';

interface TreadmillProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  onClick?: () => void;
  hovered?: boolean;
}

export default function Treadmill({ position = [0, 0, 0], rotation = [0, 0, 0], onClick }: TreadmillProps) {
  return (
    <group position={position} rotation={rotation} onClick={(e) => { e.stopPropagation(); onClick?.(); }}>
      {/* Base Deck */}
      <mesh position={[0, 0.12, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.9, 0.16, 2.0]} />
        <meshStandardMaterial color="#1a1a1a" metalness={0.8} roughness={0.3} />
      </mesh>

      {/* Running Belt */}
      <mesh position={[0, 0.205, -0.05]} receiveShadow>
        <boxGeometry args={[0.62, 0.015, 1.55]} />
        <meshStandardMaterial color="#0d0d0d" roughness={0.9} metalness={0.1} />
      </mesh>

      {/* Side Foot Rails (Left & Right) */}
      {[-0.37, 0.37].map((x, i) => (
        <mesh key={i} position={[x, 0.21, -0.05]}>
          <boxGeometry args={[0.1, 0.02, 1.6]} />
          <meshStandardMaterial color="#333333" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}

      {/* Motor Cover / Hood (Front) */}
      <mesh position={[0, 0.32, 0.8]} castShadow>
        <boxGeometry args={[0.88, 0.26, 0.4]} />
        <meshStandardMaterial color="#1f242d" metalness={0.5} roughness={0.3} />
      </mesh>

      {/* Upright Posts (Left & Right) */}
      {[-0.42, 0.42].map((x, i) => (
        <mesh key={i} position={[x, 0.85, 0.65]} rotation={[-0.35, 0, 0]} castShadow>
          <cylinderGeometry args={[0.035, 0.035, 1.25, 16]} />
          <meshStandardMaterial color="#silver" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}

      {/* Top Crossbar / Handrail Frame */}
      <mesh position={[0, 1.35, 0.48]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.032, 0.032, 0.88, 16]} />
        <meshStandardMaterial color="#222" metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Side Handgrips */}
      {[-0.43, 0.43].map((x, i) => (
        <mesh key={i} position={[x, 1.22, 0.25]} rotation={[Math.PI / 2.2, 0, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.55, 16]} />
          <meshStandardMaterial color="#111" roughness={0.9} />
        </mesh>
      ))}

      {/* Dashboard / Console Housing */}
      <mesh position={[0, 1.45, 0.48]} rotation={[-0.45, 0, 0]} castShadow>
        <boxGeometry args={[0.65, 0.35, 0.08]} />
        <meshStandardMaterial color="#11141a" metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Console Display Screen with Realistic Backlit UI */}
      <mesh position={[0, 1.46, 0.44]} rotation={[-0.45, 0, 0]}>
        <planeGeometry args={[0.55, 0.26]} />
        <meshStandardMaterial
          color="#0a192f"
          emissive="#00ff88"
          emissiveIntensity={0.25}
          roughness={0.2}
        />
      </mesh>

      {/* Screen Speed/Heartrate LED accent */}
      <mesh position={[0, 1.38, 0.47]} rotation={[-0.45, 0, 0]}>
        <boxGeometry args={[0.3, 0.02, 0.01]} />
        <meshStandardMaterial color="#00ff88" emissive="#00ff88" emissiveIntensity={0.8} />
      </mesh>
    </group>
  );
}
