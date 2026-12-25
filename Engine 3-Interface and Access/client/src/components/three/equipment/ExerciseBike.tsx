import React from 'react';

interface ExerciseBikeProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  onClick?: () => void;
}

export default function ExerciseBike({ position = [0, 0, 0], rotation = [0, 0, 0], onClick }: ExerciseBikeProps) {
  return (
    <group position={position} rotation={rotation} onClick={(e) => { e.stopPropagation(); onClick?.(); }}>
      {/* Front and Rear Floor Stabilizer Bars */}
      {[-0.45, 0.45].map((z, i) => (
        <mesh key={`stab-${i}`} position={[0, 0.04, z]} castShadow>
          <boxGeometry args={[0.55, 0.06, 0.08]} />
          <meshStandardMaterial color="#1f242d" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}

      {/* Main Base Connecting Frame */}
      <mesh position={[0, 0.08, 0]} castShadow>
        <boxGeometry args={[0.08, 0.06, 0.9]} />
        <meshStandardMaterial color="#1f242d" metalness={0.8} roughness={0.3} />
      </mesh>

      {/* Heavy Steel Flywheel Housing */}
      <mesh position={[0, 0.38, 0.28]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.26, 0.26, 0.12, 32]} />
        <meshStandardMaterial color="#334155" metalness={0.9} roughness={0.2} />
      </mesh>
      {/* Chrome Flywheel Rim Accent */}
      <mesh position={[0, 0.38, 0.28]} rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[0.24, 0.015, 16, 32]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.4} />
      </mesh>

      {/* Angled Main Frame Body */}
      <mesh position={[0, 0.55, 0.05]} rotation={[0.45, 0, 0]} castShadow>
        <boxGeometry args={[0.1, 0.6, 0.1]} />
        <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Seat Post and Ergonomic Padded Saddle */}
      <group position={[0, 0.72, -0.2]}>
        {/* Chrome Adjustable Post */}
        <mesh position={[0, -0.15, 0]} castShadow>
          <cylinderGeometry args={[0.025, 0.025, 0.45, 16]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.1} />
        </mesh>
        {/* Padded Seat */}
        <mesh position={[0, 0.08, -0.02]} rotation={[-0.1, 0, 0]} castShadow>
          <boxGeometry args={[0.24, 0.06, 0.3]} />
          <meshStandardMaterial color="#1c1917" roughness={0.7} metalness={0.1} />
        </mesh>
      </group>

      {/* Handlebar Stem and Aerodynamic Multi-Position Handlebars */}
      <group position={[0, 0.95, 0.28]}>
        {/* Stem */}
        <mesh position={[0, -0.18, 0]} rotation={[-0.25, 0, 0]} castShadow>
          <cylinderGeometry args={[0.025, 0.025, 0.45, 16]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.1} />
        </mesh>
        {/* Bullhorn Handlebars */}
        <mesh position={[0, 0.04, 0.02]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.02, 0.02, 0.46, 16]} />
          <meshStandardMaterial color="#111" roughness={0.8} />
        </mesh>
        {[-0.22, 0.22].map((x, i) => (
          <mesh key={`horn-${i}`} position={[x, 0.08, 0.12]} rotation={[0.6, 0, 0]}>
            <cylinderGeometry args={[0.018, 0.018, 0.22, 16]} />
            <meshStandardMaterial color="#111" roughness={0.8} />
          </mesh>
        ))}
        {/* Compact Digital LCD Display */}
        <mesh position={[0, 0.12, 0]} rotation={[-0.5, 0, 0]} castShadow>
          <boxGeometry args={[0.16, 0.12, 0.03]} />
          <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.125, -0.01]} rotation={[-0.5, 0, 0]}>
          <planeGeometry args={[0.13, 0.09]} />
          <meshStandardMaterial color="#064e3b" emissive="#00ff88" emissiveIntensity={0.3} roughness={0.2} />
        </mesh>
      </group>

      {/* Pedal Cranks and Pedals */}
      {[-0.14, 0.14].map((x, i) => (
        <group key={`pedal-${i}`} position={[x, 0.32, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.015, 0.015, 0.08, 16]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.1} />
          </mesh>
          <mesh position={[0, i === 0 ? 0.08 : -0.08, 0]}>
            <boxGeometry args={[0.02, 0.14, 0.025]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.1} />
          </mesh>
          <mesh position={[i === 0 ? -0.05 : 0.05, i === 0 ? 0.14 : -0.14, 0]}>
            <boxGeometry args={[0.08, 0.03, 0.1]} />
            <meshStandardMaterial color="#111" roughness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
