import React from 'react';

export default function GymEnvironment() {
  return (
    <group>
      {/* ─────────────────────────────────────────────────────────────
          1. MAIN GYM FLOOR (Interlocking Charcoal Rubber Gym Matting)
      ───────────────────────────────────────────────────────────── */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[26, 26]} />
        <meshStandardMaterial
          color="#22252a"
          roughness={0.68}
          metalness={0.12}
        />
      </mesh>

      {/* Rubber Mat Sub-Tile Grooves */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
        <planeGeometry args={[25.8, 25.8, 26, 26]} />
        <meshStandardMaterial color="#181a1f" wireframe transparent opacity={0.18} />
      </mesh>

      {/* Polished Center Walkway Strip */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]} receiveShadow>
        <planeGeometry args={[3.0, 24]} />
        <meshStandardMaterial color="#2d3139" roughness={0.48} metalness={0.22} />
      </mesh>
      {/* Walkway Cyan Edge Lighting Strips */}
      {[-1.5, 1.5].map((x, i) => (
        <mesh key={`walkway-strip-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.005, 0]}>
          <planeGeometry args={[0.04, 24]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.6} />
        </mesh>
      ))}

      {/* ─────────────────────────────────────────────────────────────
          2. WALLS & GIANT FULL-HEIGHT GYM MIRRORS
      ───────────────────────────────────────────────────────────── */}
      {/* Back Wall (Weight Training / Cardio Area Wall) */}
      <mesh position={[0, 2.5, -12.5]} receiveShadow>
        <boxGeometry args={[26, 5.0, 0.4]} />
        <meshStandardMaterial color="#373b44" roughness={0.72} />
      </mesh>

      {/* Giant Wall Mirrors on the Back Wall (High reflectivity) */}
      {[-8.5, -5.0, -1.5, 1.5, 5.0, 8.5].map((x, i) => (
        <group key={`mirror-${i}`} position={[x, 2.3, -12.28]}>
          {/* Mirror Frame */}
          <mesh>
            <boxGeometry args={[2.8, 3.8, 0.03]} />
            <meshStandardMaterial color="#52525b" metalness={0.9} roughness={0.2} />
          </mesh>
          {/* Reflective Mirror Pane */}
          <mesh position={[0, 0, 0.02]}>
            <planeGeometry args={[2.7, 3.7]} />
            <meshStandardMaterial
              color="#e4e4e7"
              metalness={0.98}
              roughness={0.05}
            />
          </mesh>
          {/* Overhead Mirror Downlight Strip */}
          <mesh position={[0, 1.95, 0.06]}>
            <boxGeometry args={[2.6, 0.05, 0.06]} />
            <meshStandardMaterial color="#fef08a" emissive="#fef08a" emissiveIntensity={0.8} />
          </mesh>
        </group>
      ))}

      {/* Left Wall (Architectural Concrete + Natural Wood Slats) */}
      <group position={[-12.5, 2.5, 0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[26, 5.0, 0.4]} />
          <meshStandardMaterial color="#373b44" roughness={0.75} />
        </mesh>
        {/* Decorative Vertical Wood Slat Acoustic Feature Wall */}
        {Array.from({ length: 28 }).map((_, i) => (
          <mesh key={`wslat-l-${i}`} position={[-6 + i * 0.45, 0, 0.22]} castShadow>
            <boxGeometry args={[0.18, 4.2, 0.04]} />
            <meshStandardMaterial color="#854d0e" roughness={0.55} />
          </mesh>
        ))}
      </group>

      {/* Right Wall (Yoga & PT Studio Wall with Architectural Accent Panels) */}
      <group position={[12.5, 2.5, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[26, 5.0, 0.4]} />
          <meshStandardMaterial color="#373b44" roughness={0.75} />
        </mesh>
        {/* Subtle Horizontal Accent Panels */}
        {[-4.0, 0, 4.0].map((z, i) => (
          <mesh key={`wpanel-r-${i}`} position={[z, 0, 0.22]}>
            <boxGeometry args={[3.2, 3.6, 0.04]} />
            <meshStandardMaterial color="#22252a" roughness={0.65} metalness={0.15} />
          </mesh>
        ))}
      </group>

      {/* ─────────────────────────────────────────────────────────────
          3. INDUSTRIAL CEILING, BLACK STEEL TRUSSES & TRACK LIGHTS
      ───────────────────────────────────────────────────────────── */}
      {/* Matte Charcoal Industrial Acoustic Ceiling */}
      <mesh position={[0, 4.9, 0]}>
        <boxGeometry args={[26, 0.2, 26]} />
        <meshStandardMaterial color="#1e2126" roughness={0.85} />
      </mesh>

      {/* Exposed Structural Black Steel Trusses */}
      {[-8, -3, 2, 7].map((z, i) => (
        <group key={`truss-${i}`} position={[0, 4.5, z]}>
          {/* Main Horizontal Beam */}
          <mesh castShadow>
            <boxGeometry args={[25, 0.2, 0.2]} />
            <meshStandardMaterial color="#1f242d" metalness={0.9} roughness={0.2} />
          </mesh>
          {/* Suspended Modern Linear Track Downlights */}
          {[-7, -3.5, 0, 3.5, 7].map((lx, j) => (
            <group key={`light-${j}`} position={[lx, -0.25, 0]}>
              <mesh>
                <boxGeometry args={[1.6, 0.06, 0.1]} />
                <meshStandardMaterial color="#2d3139" metalness={0.8} roughness={0.2} />
              </mesh>
              {/* Emissive Warm Light Surface */}
              <mesh position={[0, -0.035, 0]}>
                <planeGeometry args={[1.5, 0.08]} />
                <meshStandardMaterial color="#ffffff" emissive="#fffbeb" emissiveIntensity={1.4} />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* ─────────────────────────────────────────────────────────────
          4. ENTRANCE WALL & DOUBLE GLASS SLIDING DOORS
      ───────────────────────────────────────────────────────────── */}
      <group position={[0, 2.5, 12.5]}>
        {/* Left Solid Wall Section */}
        <mesh position={[-7.5, 0, 0]}>
          <boxGeometry args={[11, 5.0, 0.4]} />
          <meshStandardMaterial color="#27272a" roughness={0.7} />
        </mesh>
        {/* Right Solid Wall Section */}
        <mesh position={[7.5, 0, 0]}>
          <boxGeometry args={[11, 5.0, 0.4]} />
          <meshStandardMaterial color="#27272a" roughness={0.7} />
        </mesh>
        {/* Top Header Beam Above Doors */}
        <mesh position={[0, 1.85, 0]}>
          <boxGeometry args={[4.2, 1.3, 0.4]} />
          <meshStandardMaterial color="#18181b" roughness={0.7} />
        </mesh>

        {/* Commercial Tempered Glass Double Doors with Steel Handles */}
        {[-1.0, 1.0].map((dx, i) => (
          <group key={`door-${i}`} position={[dx, -0.4, 0]}>
            {/* Glass Pane */}
            <mesh>
              <boxGeometry args={[1.85, 3.2, 0.06]} />
              <meshStandardMaterial
                color="#bae6fd"
                transparent
                opacity={0.35}
                roughness={0.1}
                metalness={0.9}
              />
            </mesh>
            {/* Matte Black Door Perimeter Frame */}
            <mesh>
              <boxGeometry args={[1.9, 3.25, 0.05]} />
              <meshStandardMaterial color="#09090b" wireframe transparent opacity={0.6} />
            </mesh>
            {/* Long Vertical Tubular Pull Handle */}
            <mesh position={[i === 0 ? 0.7 : -0.7, 0, 0.08]}>
              <cylinderGeometry args={[0.02, 0.02, 1.2, 16]} />
              <meshStandardMaterial color="#f4f4f5" metalness={0.95} roughness={0.1} />
            </mesh>
          </group>
        ))}

        {/* Illuminated Entrance Header: "GYMVERSE 3D FITNESS CLUB" */}
        <mesh position={[0, 1.45, -0.22]}>
          <boxGeometry args={[3.2, 0.45, 0.04]} />
          <meshStandardMaterial color="#09090b" metalness={0.8} roughness={0.3} />
        </mesh>
        <pointLight position={[0, 1.45, -0.1]} color="#38bdf8" intensity={1.5} distance={3} />
      </group>
    </group>
  );
}
