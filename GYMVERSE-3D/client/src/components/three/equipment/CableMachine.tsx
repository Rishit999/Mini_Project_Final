import React from 'react';

interface CableMachineProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  onClick?: () => void;
}

export default function CableMachine({ position = [0, 0, 0], rotation = [0, 0, 0], onClick }: CableMachineProps) {
  return (
    <group position={position} rotation={rotation} onClick={(e) => { e.stopPropagation(); onClick?.(); }}>
      {/* Dual Weight Stack Towers (Left & Right) */}
      {[-1.4, 1.4].map((x, towerIdx) => (
        <group key={`tower-${towerIdx}`} position={[x, 0, 0]}>
          {/* Base Floor Plate */}
          <mesh position={[0, 0.04, 0]} castShadow>
            <boxGeometry args={[0.7, 0.08, 0.8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
          </mesh>

          {/* Tower Steel Upright Columns */}
          {[-0.28, 0.28].map((cx, i) => (
            <mesh key={`col-${i}`} position={[cx, 1.25, 0]} castShadow>
              <boxGeometry args={[0.07, 2.45, 0.07]} />
              <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.25} />
            </mesh>
          ))}

          {/* Top Shroud / Cap */}
          <mesh position={[0, 2.46, 0]}>
            <boxGeometry args={[0.7, 0.08, 0.8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
          </mesh>

          {/* Selectorized Weight Stack (Stacked Plates) */}
          <group position={[0, 0.8, 0]}>
            {Array.from({ length: 14 }).map((_, plateIdx) => (
              <mesh key={`plate-${plateIdx}`} position={[0, plateIdx * 0.08, 0]} castShadow>
                <boxGeometry args={[0.42, 0.07, 0.22]} />
                <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.4} />
              </mesh>
            ))}
            {/* Chrome Selector Pin Rod */}
            <mesh position={[0, 0.6, 0.12]}>
              <cylinderGeometry args={[0.008, 0.008, 1.2, 16]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.1} />
            </mesh>
          </group>

          {/* Chrome Dual Guide Rods */}
          {[-0.12, 0.12].map((gx, i) => (
            <mesh key={`guide-${i}`} position={[gx, 1.25, 0]}>
              <cylinderGeometry args={[0.012, 0.012, 2.3, 16]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.98} roughness={0.05} />
            </mesh>
          ))}

          {/* Height-Adjustable Pulley Carriage (Sliding Collar) */}
          <group position={[towerIdx === 0 ? 0.26 : -0.26, 1.4, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.1, 0.16, 0.12]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.1} />
            </mesh>
            {/* Pulley Wheel */}
            <mesh position={[towerIdx === 0 ? 0.06 : -0.06, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.05, 0.05, 0.03, 24]} />
              <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.3} />
            </mesh>
            {/* Stirrup Handle Hanging Down */}
            <mesh position={[towerIdx === 0 ? 0.12 : -0.12, -0.18, 0]}>
              <torusGeometry args={[0.06, 0.012, 12, 24]} />
              <meshStandardMaterial color="#0f172a" roughness={0.8} />
            </mesh>
          </group>
        </group>
      ))}

      {/* Top Overhead Arched Crossbeam Connecting Both Towers */}
      <mesh position={[0, 2.45, 0]} castShadow>
        <boxGeometry args={[2.85, 0.09, 0.09]} />
        <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* Multi-Grip Chin-Up Handles attached to Top Crossbeam */}
      <mesh position={[0, 2.52, 0.12]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.018, 0.018, 0.9, 16]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.1} />
      </mesh>
      {[-0.35, 0.35].map((x, i) => (
        <mesh key={`pullup-grip-${i}`} position={[x, 2.5, 0.22]} rotation={[0.4, 0, 0]}>
          <cylinderGeometry args={[0.016, 0.016, 0.22, 16]} />
          <meshStandardMaterial color="#111" roughness={0.8} />
        </mesh>
      ))}

      {/* Subtle Blue Indicator Accent Line across Top */}
      <mesh position={[0, 2.49, 0.05]}>
        <boxGeometry args={[2.5, 0.015, 0.01]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}
