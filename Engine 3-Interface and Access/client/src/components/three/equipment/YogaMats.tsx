import React from 'react';

interface YogaMatsProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  onClick?: () => void;
}

export default function YogaMats({ position = [0, 0, 0], rotation = [0, 0, 0], onClick }: YogaMatsProps) {
  // Pastel studio mat colors
  const matColors = ['#a855f7', '#06b6d4', '#ec4899', '#8b5cf6'];

  return (
    <group position={position} rotation={rotation} onClick={(e) => { e.stopPropagation(); onClick?.(); }}>
      {/* Elevated Natural Birch/Bamboo Studio Platform */}
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[4.2, 0.04, 3.8]} />
        <meshStandardMaterial color="#c4a482" roughness={0.6} metalness={0.05} />
      </mesh>
      {/* Dark Walnut Edge Trim */}
      <mesh position={[0, 0.022, 1.91]}>
        <boxGeometry args={[4.24, 0.045, 0.04]} />
        <meshStandardMaterial color="#3f2719" roughness={0.7} />
      </mesh>

      {/* 3 Laid-out Open Yoga Mats */}
      {[-1.2, 0, 1.2].map((x, i) => (
        <group key={`mat-${i}`} position={[x, 0.045, 0.2]}>
          {/* Mat Foam Body */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[0.75, 1.85]} />
            <meshStandardMaterial color={matColors[i % matColors.length]} roughness={0.85} />
          </mesh>
          {/* Foam Yoga Block at Head of Mat */}
          <mesh position={[0, 0.04, -0.75]} castShadow>
            <boxGeometry args={[0.22, 0.075, 0.14]} />
            <meshStandardMaterial color="#475569" roughness={0.9} />
          </mesh>
        </group>
      ))}

      {/* Wooden Storage Cubby / Mat Rack at the Back */}
      <group position={[0, 0.45, -1.5]}>
        {/* Shelf Frame */}
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[2.4, 0.85, 0.45]} />
          <meshStandardMaterial color="#5c4033" roughness={0.7} />
        </mesh>
        {/* Inner Cutouts with Rolled Yoga Mats */}
        {[-0.8, -0.4, 0, 0.4, 0.8].map((rx, idx) => (
          <mesh key={`rolled-${idx}`} position={[rx, 0.1, 0.05]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.07, 0.07, 0.65, 24]} />
            <meshStandardMaterial color={matColors[idx % matColors.length]} roughness={0.85} />
          </mesh>
        ))}
      </group>

      {/* Zen Ambient Floor Lamp Column */}
      <group position={[1.8, 0.6, -1.5]}>
        <mesh position={[0, 0, 0]} castShadow>
          <cylinderGeometry args={[0.1, 0.12, 1.2, 16]} />
          <meshStandardMaterial color="#fef3c7" emissive="#f59e0b" emissiveIntensity={0.3} roughness={0.4} />
        </mesh>
        <pointLight color="#fef08a" intensity={0.8} distance={3} />
      </group>
    </group>
  );
}
