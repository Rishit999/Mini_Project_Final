import React, { Suspense, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import GymCharacter from './people/GymCharacter';

// ── Realistic Gym Entrance Lobby & Reception Scene ────────────
function EntranceLobby({
  isEntering,
  onEnterComplete,
}: {
  isEntering: boolean;
  onEnterComplete?: () => void;
}) {
  const leftDoorRef = useRef<THREE.Group>(null);
  const rightDoorRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    // Smooth door opening when user clicks "Enter the Gym"
    if (isEntering) {
      if (leftDoorRef.current && leftDoorRef.current.position.x > -2.2) {
        leftDoorRef.current.position.x -= delta * 2.8;
      }
      if (rightDoorRef.current && rightDoorRef.current.position.x < 2.2) {
        rightDoorRef.current.position.x += delta * 2.8;
      }
    }
  });

  return (
    <group>
      {/* ─────────────────────────────────────────────────────────────
          1. FLOOR — Charcoal Textured Rubber Gym Matting
      ───────────────────────────────────────────────────────────── */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[16, 16]} />
        <meshStandardMaterial color="#1e1e24" roughness={0.72} metalness={0.12} />
      </mesh>

      {/* Subtle Mat Seam Tiles */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <planeGeometry args={[15.8, 15.8, 16, 16]} />
        <meshStandardMaterial color="#09090b" wireframe transparent opacity={0.12} />
      </mesh>

      {/* Elegant Cyan LED Floor Guide Strip leading into the club */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
        <planeGeometry args={[0.06, 14]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.65} />
      </mesh>

      {/* ─────────────────────────────────────────────────────────────
          2. WALLS & CEILING
      ───────────────────────────────────────────────────────────── */}
      {/* Back Feature Wall behind Receptionist */}
      <group position={[0, 2.2, -2.4]}>
        {/* Neutral Grey Acoustic Wall Base */}
        <mesh receiveShadow>
          <boxGeometry args={[14, 4.5, 0.2]} />
          <meshStandardMaterial color="#27272a" roughness={0.8} />
        </mesh>

        {/* Vertical Warm Oak Architectural Slats */}
        {Array.from({ length: 32 }).map((_, i) => (
          <mesh key={`slat-${i}`} position={[-6.2 + i * 0.4, 0, 0.12]} castShadow>
            <boxGeometry args={[0.15, 4.3, 0.05]} />
            <meshStandardMaterial color="#78350f" roughness={0.6} metalness={0.05} />
          </mesh>
        ))}

        {/* Backlit 3D "GYMVERSE" Sign Plate */}
        <group position={[0, 1.1, 0.22]}>
          <mesh castShadow>
            <boxGeometry args={[3.2, 0.75, 0.08]} />
            <meshStandardMaterial color="#09090b" metalness={0.85} roughness={0.2} />
          </mesh>
          {/* Subtle Cyan Backlit Glow Frame */}
          <mesh position={[0, 0, -0.02]}>
            <boxGeometry args={[3.35, 0.88, 0.02]} />
            <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.9} />
          </mesh>
          {/* Sign Surface */}
          <mesh position={[0, 0, 0.05]}>
            <planeGeometry args={[2.9, 0.55]} />
            <meshStandardMaterial color="#18181b" metalness={0.9} roughness={0.1} />
          </mesh>
          <pointLight position={[0, 0, 0.4]} color="#38bdf8" intensity={1.5} distance={3} />
        </group>
      </group>

      {/* Side Walls (Neutral Architectural Grey) */}
      <mesh position={[-7.0, 2.2, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <boxGeometry args={[16, 4.5, 0.2]} />
        <meshStandardMaterial color="#27272a" roughness={0.8} />
      </mesh>
      <mesh position={[7.0, 2.2, 0]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <boxGeometry args={[16, 4.5, 0.2]} />
        <meshStandardMaterial color="#27272a" roughness={0.8} />
      </mesh>

      {/* Industrial Dark Ceiling with Downlight Fixtures */}
      <mesh position={[0, 4.45, 0]}>
        <boxGeometry args={[16, 0.1, 16]} />
        <meshStandardMaterial color="#111216" roughness={0.9} />
      </mesh>

      {/* Overhead Linear LED Warm Light Strips */}
      {[-2, 1, 4].map((z, i) => (
        <group key={`track-${i}`} position={[0, 4.38, z]}>
          <mesh>
            <boxGeometry args={[8.0, 0.04, 0.12]} />
            <meshStandardMaterial color="#1f242d" metalness={0.8} roughness={0.2} />
          </mesh>
          <mesh position={[0, -0.025, 0]}>
            <planeGeometry args={[7.8, 0.08]} />
            <meshStandardMaterial color="#fffbeb" emissive="#fffbeb" emissiveIntensity={1.4} />
          </mesh>
        </group>
      ))}

      {/* ─────────────────────────────────────────────────────────────
          3. RECEPTION COUNTER (Foreground-Middle, Wood Front, Dark Top)
      ───────────────────────────────────────────────────────────── */}
      <group position={[0, 0, 0.8]}>
        {/* Main Counter Base with Vertical Wood-Panel Front */}
        <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.2, 1.1, 0.85]} />
          <meshStandardMaterial color="#78350f" roughness={0.65} metalness={0.05} />
        </mesh>

        {/* Counter Vertical Wood Slats Front Details */}
        {Array.from({ length: 14 }).map((_, i) => (
          <mesh key={`c-slat-${i}`} position={[-1.4 + i * 0.215, 0.55, 0.435]} castShadow>
            <boxGeometry args={[0.08, 1.05, 0.03]} />
            <meshStandardMaterial color="#92400e" roughness={0.55} />
          </mesh>
        ))}

        {/* Dark Luxury Countertop (Charcoal / Black Granite) */}
        <mesh position={[0, 1.12, 0]} receiveShadow>
          <boxGeometry args={[3.35, 0.06, 0.95]} />
          <meshStandardMaterial color="#18181b" metalness={0.4} roughness={0.25} />
        </mesh>

        {/* Front Recessed Cyan LED Glow Kick-Strip */}
        <mesh position={[0, 0.06, 0.44]}>
          <boxGeometry args={[3.1, 0.02, 0.02]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.8} />
        </mesh>

        {/* Staff Desktop Computer Monitor on Counter */}
        <group position={[-0.65, 1.15, 0.05]} rotation={[0, 0.15, 0]}>
          <mesh position={[0, 0.01, 0]}>
            <cylinderGeometry args={[0.08, 0.08, 0.015, 16]} />
            <meshStandardMaterial color="#334155" metalness={0.9} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.14, -0.03]}>
            <boxGeometry args={[0.025, 0.26, 0.025]} />
            <meshStandardMaterial color="#334155" metalness={0.9} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.28, 0]} castShadow>
            <boxGeometry args={[0.62, 0.35, 0.02]} />
            <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.28, 0.012]}>
            <planeGeometry args={[0.58, 0.31]} />
            <meshStandardMaterial color="#0369a1" emissive="#38bdf8" emissiveIntensity={0.3} roughness={0.3} />
          </mesh>
        </group>

        {/* Member Check-in QR Scanner Tablet */}
        <group position={[0.75, 1.15, 0.15]} rotation={[0, -0.25, 0]}>
          <mesh position={[0, 0.08, 0]} rotation={[-0.45, 0, 0]} castShadow>
            <boxGeometry args={[0.24, 0.32, 0.02]} />
            <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.085, 0.012]} rotation={[-0.45, 0, 0]}>
            <planeGeometry args={[0.21, 0.28]} />
            <meshStandardMaterial color="#064e3b" emissive="#00ff88" emissiveIntensity={0.35} roughness={0.2} />
          </mesh>
        </group>

        {/* ── PHASE 4: Receptionist Figure Behind Counter ── */}
        <GymCharacter
          position={[0, 0, -0.6]}
          rotation={[0, 0, 0]}
          pose="receptionist"
          shirtColor="#0284c7"
          pantsColor="#1e293b"
          skinTone="#f5d0b5"
          hairColor="#291811"
          isFemale={true}
        />
      </group>

      {/* ─────────────────────────────────────────────────────────────
          4. ENTRANCE GLASS DOUBLE SLIDING DOORS (In Background)
      ───────────────────────────────────────────────────────────── */}
      <group position={[0, 0, 5.8]}>
        {/* Door Surrounding Header & Columns */}
        <mesh position={[-2.4, 2.0, 0]} castShadow>
          <boxGeometry args={[1.2, 4.0, 0.25]} />
          <meshStandardMaterial color="#27272a" roughness={0.7} />
        </mesh>
        <mesh position={[2.4, 2.0, 0]} castShadow>
          <boxGeometry args={[1.2, 4.0, 0.25]} />
          <meshStandardMaterial color="#27272a" roughness={0.7} />
        </mesh>
        <mesh position={[0, 3.65, 0]} castShadow>
          <boxGeometry args={[4.2, 0.7, 0.25]} />
          <meshStandardMaterial color="#1e293b" roughness={0.6} />
        </mesh>

        {/* Left Sliding Glass Door */}
        <group ref={leftDoorRef} position={[-0.95, 1.65, 0]}>
          <mesh>
            <boxGeometry args={[1.8, 3.3, 0.05]} />
            <meshStandardMaterial color="#bae6fd" transparent opacity={0.35} roughness={0.1} metalness={0.9} />
          </mesh>
          <mesh position={[0.68, 0, 0.06]}>
            <cylinderGeometry args={[0.018, 0.018, 1.3, 16]} />
            <meshStandardMaterial color="#e4e4e7" metalness={0.95} roughness={0.1} />
          </mesh>
        </group>

        {/* Right Sliding Glass Door */}
        <group ref={rightDoorRef} position={[0.95, 1.65, 0]}>
          <mesh>
            <boxGeometry args={[1.8, 3.3, 0.05]} />
            <meshStandardMaterial color="#bae6fd" transparent opacity={0.35} roughness={0.1} metalness={0.9} />
          </mesh>
          <mesh position={[-0.68, 0, 0.06]}>
            <cylinderGeometry args={[0.018, 0.018, 1.3, 16]} />
            <meshStandardMaterial color="#e4e4e7" metalness={0.95} roughness={0.1} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

// ── Camera Controller with Eye-Level Position & Fly-Through ───
function EntranceCameraRig({
  isEntering,
  onEnterComplete,
}: {
  isEntering: boolean;
  onEnterComplete?: () => void;
}) {
  const controlsRef = useRef<any>(null);
  const finishedRef = useRef(false);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();

    if (isEntering && !finishedRef.current) {
      // Smoothly animate camera forward into the gym interior
      const targetPos = new THREE.Vector3(0, 1.6, -6.5);
      state.camera.position.lerp(targetPos, delta * 2.5);

      if (controlsRef.current) {
        const lookTarget = new THREE.Vector3(0, 1.4, -12);
        controlsRef.current.target.lerp(lookTarget, delta * 2.8);
        controlsRef.current.update();
      }

      // Once past the doors, complete transition into Gym Explorer
      if (state.camera.position.z < -1.5) {
        finishedRef.current = true;
        onEnterComplete?.();
      }
    } else if (!isEntering) {
      // Very slow subtle eye-level camera drift (natural breathing motion)
      state.camera.position.x = 0.8 + Math.sin(t * 0.25) * 0.12;
      state.camera.position.y = 1.6 + Math.cos(t * 0.2) * 0.03;
      if (controlsRef.current) {
        controlsRef.current.update();
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      enableZoom={true}
      minDistance={2.5}
      maxDistance={7}
      maxPolarAngle={Math.PI / 2.05}
      minPolarAngle={Math.PI / 4}
    />
  );
}

// ── Main Gym Entrance Scene ───────────────────────────────────
interface GymSceneProps {
  onEnter?: () => void;
}

export default function GymScene({ onEnter }: GymSceneProps) {
  const [isEntering, setIsEntering] = useState(false);

  const handleStartEntering = () => {
    if (!isEntering) {
      setIsEntering(true);
    }
  };

  return (
    <div className="w-full h-full relative cursor-pointer" onClick={handleStartEntering}>
      <Canvas
        shadows
        camera={{ position: [0.8, 1.6, 3.8], fov: 50 }}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        }}
        dpr={[1, 1.8]}
        style={{ background: '#0a0f1d' }}
      >
        <Suspense fallback={null}>
          {/* ─────────────────────────────────────────────────────────────
              WARM WHITE LIGHTING & NATURAL FILL (Phase 1 & 3)
          ───────────────────────────────────────────────────────────── */}
          {/* Soft Natural Ambient & Hemisphere Fill */}
          <ambientLight intensity={0.5} color="#f4f4f5" />
          <hemisphereLight args={['#e2e8f0', '#334155', 0.65]} />

          {/* Key Overhead Downlight Above Counter (Warm White 3500K) */}
          <directionalLight
            position={[2, 6, 2.5]}
            intensity={1.2}
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
            shadow-bias={-0.0001}
            color="#fffbeb"
          />

          {/* Warm Accent Downlight on Counter & Receptionist */}
          <pointLight position={[0, 3.4, 0.8]} intensity={2.2} color="#fef08a" distance={7} />

          {/* Soft Fill Light from Entrance Doors */}
          <pointLight position={[0, 3.2, 5.0]} intensity={1.2} color="#e0f2fe" distance={7} />

          {/* Entrance Lobby with Reception Counter & Character */}
          <EntranceLobby isEntering={isEntering} onEnterComplete={onEnter} />

          {/* Eye-level camera controller with smooth drift and enter transition */}
          <EntranceCameraRig isEntering={isEntering} onEnterComplete={onEnter} />
        </Suspense>
      </Canvas>

      {/* Floating CTA Hint */}
      {!isEntering && (
        <div className="absolute bottom-10 left-1/2 -translate-x-1/2 z-10 pointer-events-none text-center">
          <div className="glass-electric px-5 py-2.5 rounded-full text-xs font-semibold text-white flex items-center gap-2 border border-white/10 shadow-lg animate-bounce">
            <span className="w-2 h-2 rounded-full bg-neon animate-pulse" />
            Click Entrance to Walk In · Drag to Look Around
          </div>
        </div>
      )}
    </div>
  );
}
