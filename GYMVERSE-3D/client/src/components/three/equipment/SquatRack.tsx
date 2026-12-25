import React from 'react';

interface SquatRackProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  onClick?: () => void;
}

export default function SquatRack({ position = [0, 0, 0], rotation = [0, 0, 0], onClick }: SquatRackProps) {
  return (
    <group position={position} rotation={rotation} onClick={(e) => { e.stopPropagation(); onClick?.(); }}>
      {/* 4 Heavy-Duty Upright Posts */}
      {[
        [-0.6, -0.6],
        [0.6, -0.6],
        [-0.6, 0.6],
        [0.6, 0.6],
      ].map(([x, z], i) => (
        <mesh key={`post-${i}`} position={[x, 1.25, z]} castShadow>
          <boxGeometry args={[0.08, 2.5, 0.08]} />
          <meshStandardMaterial color="#1a202c" metalness={0.85} roughness={0.25} />
        </mesh>
      ))}

      {/* Base Floor Perimeter Frame */}
      {[-0.6, 0.6].map((z, i) => (
        <mesh key={`b-z-${i}`} position={[0, 0.04, z]} castShadow>
          <boxGeometry args={[1.3, 0.08, 0.08]} />
          <meshStandardMaterial color="#1a202c" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      {[-0.6, 0.6].map((x, i) => (
        <mesh key={`b-x-${i}`} position={[x, 0.04, 0]} castShadow>
          <boxGeometry args={[0.08, 0.08, 1.3]} />
          <meshStandardMaterial color="#1a202c" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}

      {/* Top Crossbeams */}
      {[-0.6, 0.6].map((z, i) => (
        <mesh key={`top-z-${i}`} position={[0, 2.46, z]}>
          <boxGeometry args={[1.3, 0.08, 0.08]} />
          <meshStandardMaterial color="#1a202c" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      {[-0.6, 0.6].map((x, i) => (
        <mesh key={`top-x-${i}`} position={[x, 2.46, 0]}>
          <boxGeometry args={[0.08, 0.08, 1.3]} />
          <meshStandardMaterial color="#1a202c" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}

      {/* Top Multi-Grip Pull-Up Bar (Front) */}
      <mesh position={[0, 2.42, 0.6]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.02, 0.02, 1.15, 16]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.15} />
      </mesh>

      {/* Safety Catch Bars (Left & Right) */}
      {[-0.6, 0.6].map((x, i) => (
        <mesh key={`safety-${i}`} position={[x, 0.85, 0]}>
          <boxGeometry args={[0.07, 0.05, 1.2]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}

      {/* Barbell on J-Cups inside the cage */}
      <group position={[0, 1.45, 0.2]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.015, 0.015, 2.1, 16]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.1} />
        </mesh>

        {/* Olympic Weight Plates (Left) */}
        {[-0.8, -0.86, -0.92].map((x, i) => (
          <mesh key={`pl-${i}`} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.24, 0.24, 0.05, 24]} />
            <meshStandardMaterial color={i === 0 ? '#dc2626' : i === 1 ? '#2563eb' : '#1e293b'} metalness={0.3} roughness={0.7} />
          </mesh>
        ))}

        {/* Olympic Weight Plates (Right) */}
        {[0.8, 0.86, 0.92].map((x, i) => (
          <mesh key={`pr-${i}`} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.24, 0.24, 0.05, 24]} />
            <meshStandardMaterial color={i === 0 ? '#dc2626' : i === 1 ? '#2563eb' : '#1e293b'} metalness={0.3} roughness={0.7} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
