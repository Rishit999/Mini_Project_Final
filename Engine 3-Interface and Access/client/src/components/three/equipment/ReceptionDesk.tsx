import React from 'react';

interface ReceptionDeskProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
}

export default function ReceptionDesk({ position = [0, 0, 0], rotation = [0, 0, 0] }: ReceptionDeskProps) {
  return (
    <group position={position} rotation={rotation}>
      {/* Main Luxury Matte Charcoal Reception Counter Body */}
      <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.2, 1.1, 1.0]} />
        <meshStandardMaterial color="#1a202c" metalness={0.6} roughness={0.3} />
      </mesh>

      {/* High-End Polished Marble/White Countertop Top Slab */}
      <mesh position={[0, 1.12, 0]} receiveShadow>
        <boxGeometry args={[3.3, 0.06, 1.1]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.1} roughness={0.15} />
      </mesh>

      {/* Front Recessed LED Neon Lighting Strip */}
      <mesh position={[0, 0.12, 0.52]}>
        <boxGeometry args={[3.0, 0.03, 0.02]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.8} />
      </mesh>

      {/* Front Metal Logo Emblem Accent on Counter */}
      <mesh position={[0, 0.65, 0.51]}>
        <boxGeometry args={[1.2, 0.28, 0.02]} />
        <meshStandardMaterial color="#0f172a" metalness={0.9} roughness={0.1} />
      </mesh>

      {/* Desktop PC Monitor for Staff */}
      <group position={[-0.6, 1.15, 0.1]} rotation={[0, 0.15, 0]}>
        {/* Stand Base */}
        <mesh position={[0, 0.01, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 0.015, 20]} />
          <meshStandardMaterial color="#334155" metalness={0.9} roughness={0.2} />
        </mesh>
        {/* Neck */}
        <mesh position={[0, 0.15, -0.04]}>
          <boxGeometry args={[0.03, 0.28, 0.03]} />
          <meshStandardMaterial color="#334155" metalness={0.9} roughness={0.2} />
        </mesh>
        {/* Ultra-Wide Screen */}
        <mesh position={[0, 0.32, 0]} castShadow>
          <boxGeometry args={[0.7, 0.38, 0.025]} />
          <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.2} />
        </mesh>
        {/* Glowing Screen Content */}
        <mesh position={[0, 0.32, 0.014]}>
          <planeGeometry args={[0.66, 0.34]} />
          <meshStandardMaterial color="#0284c7" emissive="#38bdf8" emissiveIntensity={0.25} roughness={0.3} />
        </mesh>
      </group>

      {/* Member Self-Check-in Tablet / QR Scanner Terminal */}
      <group position={[0.8, 1.15, 0.2]} rotation={[0, -0.25, 0]}>
        <mesh position={[0, 0.1, 0]} rotation={[-0.45, 0, 0]} castShadow>
          <boxGeometry args={[0.26, 0.36, 0.02]} />
          <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.2} />
        </mesh>
        {/* Tablet Display */}
        <mesh position={[0, 0.105, 0.012]} rotation={[-0.45, 0, 0]}>
          <planeGeometry args={[0.23, 0.32]} />
          <meshStandardMaterial color="#064e3b" emissive="#00ff88" emissiveIntensity={0.3} roughness={0.2} />
        </mesh>
      </group>

      {/* Decorative Warm Backlit Slat Wall Behind Reception */}
      <group position={[0, 2.0, -1.2]}>
        {/* Base Wall Panel */}
        <mesh position={[0, 0, 0]} receiveShadow>
          <boxGeometry args={[4.2, 3.8, 0.1]} />
          <meshStandardMaterial color="#0f172a" roughness={0.8} />
        </mesh>
        {/* Architectural Vertical Wood Slats */}
        {Array.from({ length: 18 }).map((_, i) => (
          <mesh key={`slat-${i}`} position={[-1.9 + i * 0.22, 0, 0.06]} castShadow>
            <boxGeometry args={[0.09, 3.7, 0.04]} />
            <meshStandardMaterial color="#78350f" roughness={0.6} />
          </mesh>
        ))}

        {/* Backlit 3D Brand Signboard: "GYMVERSE 3D" */}
        <mesh position={[0, 0.85, 0.12]}>
          <boxGeometry args={[2.4, 0.65, 0.06]} />
          <meshStandardMaterial color="#020617" metalness={0.8} roughness={0.2} />
        </mesh>
        <pointLight position={[0, 0.9, 0.4]} color="#38bdf8" intensity={1.5} distance={3} />
      </group>
    </group>
  );
}
