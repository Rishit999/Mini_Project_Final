import React from 'react';

interface WeightBenchProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  onClick?: () => void;
}

export default function WeightBench({ position = [0, 0, 0], rotation = [0, 0, 0], onClick }: WeightBenchProps) {
  return (
    <group position={position} rotation={rotation} onClick={(e) => { e.stopPropagation(); onClick?.(); }}>
      {/* Base Floor Runners */}
      {[-0.6, 0.6].map((z, i) => (
        <mesh key={`runner-${i}`} position={[0, 0.03, z]} castShadow>
          <boxGeometry args={[0.45, 0.06, 0.08]} />
          <meshStandardMaterial color="#1f242d" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}

      {/* Main Longitudinal Spine */}
      <mesh position={[0, 0.22, 0]} castShadow>
        <boxGeometry args={[0.08, 0.08, 1.2]} />
        <meshStandardMaterial color="#1f242d" metalness={0.8} roughness={0.3} />
      </mesh>

      {/* Vertical Support Legs */}
      {[-0.55, 0.55].map((z, i) => (
        <mesh key={`leg-${i}`} position={[0, 0.14, z]} castShadow>
          <boxGeometry args={[0.08, 0.2, 0.08]} />
          <meshStandardMaterial color="#1f242d" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}

      {/* Leather Padded Seat Cushion (Front) */}
      <mesh position={[0, 0.44, 0.38]} castShadow receiveShadow>
        <boxGeometry args={[0.32, 0.07, 0.35]} />
        <meshStandardMaterial color="#1c1917" roughness={0.65} metalness={0.15} />
      </mesh>

      {/* Leather Padded Backrest Cushion (Long) */}
      <mesh position={[0, 0.44, -0.22]} castShadow receiveShadow>
        <boxGeometry args={[0.32, 0.07, 0.8]} />
        <meshStandardMaterial color="#1c1917" roughness={0.65} metalness={0.15} />
      </mesh>

      {/* Red/Silver Stitching Line Accent */}
      <mesh position={[0, 0.48, -0.05]}>
        <boxGeometry args={[0.325, 0.005, 1.25]} />
        <meshStandardMaterial color="#ef4444" metalness={0.4} roughness={0.4} />
      </mesh>

      {/* Upright Barbell Supports (for Olympic Bench Press) */}
      {[-0.45, 0.45].map((x, i) => (
        <group key={`post-${i}`} position={[x, 0, -0.55]}>
          {/* Upright Post */}
          <mesh position={[0, 0.65, 0]} castShadow>
            <boxGeometry args={[0.07, 1.25, 0.07]} />
            <meshStandardMaterial color="#2d3748" metalness={0.85} roughness={0.2} />
          </mesh>
          {/* J-Cup Rest */}
          <mesh position={[0, 1.05, 0.06]}>
            <boxGeometry args={[0.09, 0.04, 0.08]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.1} />
          </mesh>
        </group>
      ))}

      {/* Olympic Barbell Resting on J-Cups */}
      <group position={[0, 1.08, -0.55]}>
        {/* Steel Bar */}
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.015, 0.015, 2.0, 16]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.95} roughness={0.1} />
        </mesh>
        {/* Knurled Grip Center */}
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.0155, 0.0155, 0.9, 16]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.3} />
        </mesh>

        {/* Olympic Weight Plates (Left Side) */}
        {[-0.72, -0.78, -0.83].map((x, i) => (
          <mesh key={`pl-${i}`} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.22 - i * 0.03, 0.22 - i * 0.03, 0.045, 24]} />
            <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.6} />
          </mesh>
        ))}

        {/* Olympic Weight Plates (Right Side) */}
        {[0.72, 0.78, 0.83].map((x, i) => (
          <mesh key={`pr-${i}`} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.22 - i * 0.03, 0.22 - i * 0.03, 0.045, 24]} />
            <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.6} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
