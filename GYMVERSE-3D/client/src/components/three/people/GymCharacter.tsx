import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export type CharacterPose =
  | 'receptionist'
  | 'treadmill_running'
  | 'cycling'
  | 'bench_press'
  | 'squatting'
  | 'kettlebell_swing'
  | 'yoga_pose'
  | 'standing_idle';

interface GymCharacterProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  pose?: CharacterPose;
  shirtColor?: string;
  pantsColor?: string;
  skinTone?: string;
  hairColor?: string;
  isFemale?: boolean;
}

export default function GymCharacter({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1.0,
  pose = 'standing_idle',
  shirtColor = '#0284c7',
  pantsColor = '#1e293b',
  skinTone = '#f5d0b5',
  hairColor = '#3e2723',
  isFemale = false,
}: GymCharacterProps) {
  const groupRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Mesh>(null);
  const headRef = useRef<THREE.Group>(null);

  // Simple procedural idle / action animations via useFrame
  useFrame((state) => {
    const t = state.clock.getElapsedTime();

    if (pose === 'treadmill_running') {
      const runSpeed = 8.5;
      const swing = Math.sin(t * runSpeed);
      if (leftArmRef.current) leftArmRef.current.rotation.x = swing * 0.75;
      if (rightArmRef.current) rightArmRef.current.rotation.x = -swing * 0.75;
      if (leftLegRef.current) leftLegRef.current.rotation.x = -swing * 0.85;
      if (rightLegRef.current) rightLegRef.current.rotation.x = swing * 0.85;
      if (groupRef.current) groupRef.current.position.y = position[1] + Math.abs(Math.sin(t * runSpeed * 2)) * 0.05;
    } else if (pose === 'cycling') {
      const pedalSpeed = 6.0;
      const angle = t * pedalSpeed;
      if (leftLegRef.current) leftLegRef.current.rotation.x = Math.sin(angle) * 0.45;
      if (rightLegRef.current) rightLegRef.current.rotation.x = Math.sin(angle + Math.PI) * 0.45;
      if (torsoRef.current) torsoRef.current.rotation.x = -0.4 + Math.sin(t * 3) * 0.02;
    } else if (pose === 'squatting') {
      const squatCycle = (Math.sin(t * 1.8) + 1) / 2; // 0 to 1
      if (groupRef.current) groupRef.current.position.y = position[1] - squatCycle * 0.35;
      if (leftLegRef.current) leftLegRef.current.rotation.x = -squatCycle * 0.8;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -squatCycle * 0.8;
      if (torsoRef.current) torsoRef.current.rotation.x = squatCycle * 0.3;
    } else if (pose === 'bench_press') {
      const pressCycle = (Math.sin(t * 2.2) + 1) / 2;
      if (leftArmRef.current) leftArmRef.current.rotation.x = Math.PI / 2 + pressCycle * 0.3;
      if (rightArmRef.current) rightArmRef.current.rotation.x = Math.PI / 2 + pressCycle * 0.3;
    } else if (pose === 'kettlebell_swing') {
      const swing = Math.sin(t * 2.5);
      if (leftArmRef.current) leftArmRef.current.rotation.x = swing * 0.8;
      if (rightArmRef.current) rightArmRef.current.rotation.x = swing * 0.8;
      if (torsoRef.current) torsoRef.current.rotation.x = -swing * 0.25;
    } else if (pose === 'yoga_pose') {
      // Gentle meditative breathing motion
      const breath = Math.sin(t * 1.2) * 0.02;
      if (torsoRef.current) torsoRef.current.scale.set(1 + breath, 1 + breath, 1 + breath);
      if (leftArmRef.current) leftArmRef.current.rotation.z = Math.PI / 2.6 + breath;
      if (rightArmRef.current) rightArmRef.current.rotation.z = -Math.PI / 2.6 - breath;
    } else if (pose === 'receptionist') {
      // Subtle friendly head tilt and typing movement
      if (headRef.current) headRef.current.rotation.y = Math.sin(t * 0.8) * 0.18;
      if (leftArmRef.current) leftArmRef.current.rotation.x = 0.5 + Math.sin(t * 4) * 0.04;
      if (rightArmRef.current) rightArmRef.current.rotation.x = 0.5 + Math.cos(t * 4) * 0.04;
    } else {
      // Standing idle breathing
      const breath = Math.sin(t * 1.5) * 0.015;
      if (torsoRef.current) torsoRef.current.position.y = 1.05 + breath;
    }
  });

  return (
    <group ref={groupRef} position={position} rotation={rotation} scale={scale} raycast={() => null}>
      {/* ── Head & Hair ── */}
      <group ref={headRef} position={[0, 1.58, 0]}>
        {/* Head */}
        <mesh castShadow>
          <sphereGeometry args={[0.11, 16, 16]} />
          <meshStandardMaterial color={skinTone} roughness={0.7} />
        </mesh>
        {/* Hair */}
        <mesh position={[0, 0.04, -0.02]}>
          <sphereGeometry args={[0.115, 16, 16, 0, Math.PI * 2, 0, Math.PI / 1.7]} />
          <meshStandardMaterial color={hairColor} roughness={0.8} />
        </mesh>
        {isFemale && (
          /* Ponytail */
          <mesh position={[0, 0.02, -0.13]} rotation={[-0.4, 0, 0]}>
            <cylinderGeometry args={[0.02, 0.04, 0.16, 8]} />
            <meshStandardMaterial color={hairColor} roughness={0.8} />
          </mesh>
        )}
      </group>

      {/* ── Neck ── */}
      <mesh position={[0, 1.45, 0]} castShadow>
        <cylinderGeometry args={[0.045, 0.05, 0.08, 12]} />
        <meshStandardMaterial color={skinTone} roughness={0.7} />
      </mesh>

      {/* ── Torso (Shirt) ── */}
      <mesh ref={torsoRef} position={[0, 1.15, 0]} castShadow>
        <boxGeometry args={[0.34, 0.48, 0.18]} />
        <meshStandardMaterial color={shirtColor} roughness={0.65} />
      </mesh>

      {/* ── Left Arm ── */}
      <group
        ref={leftArmRef}
        position={[-0.22, 1.34, 0]}
        rotation={pose === 'receptionist' ? [0.45, 0, -0.1] : [0, 0, -0.08]}
      >
        {/* Upper Arm */}
        <mesh position={[0, -0.16, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.035, 0.28, 12]} />
          <meshStandardMaterial color={skinTone} roughness={0.7} />
        </mesh>
        {/* Forearm & Hand */}
        <mesh position={[0, -0.38, 0.04]} rotation={[0.2, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.03, 0.24, 12]} />
          <meshStandardMaterial color={skinTone} roughness={0.7} />
        </mesh>
      </group>

      {/* ── Right Arm ── */}
      <group
        ref={rightArmRef}
        position={[0.22, 1.34, 0]}
        rotation={pose === 'receptionist' ? [0.45, 0, 0.1] : [0, 0, 0.08]}
      >
        <mesh position={[0, -0.16, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.035, 0.28, 12]} />
          <meshStandardMaterial color={skinTone} roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.38, 0.04]} rotation={[0.2, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.03, 0.24, 12]} />
          <meshStandardMaterial color={skinTone} roughness={0.7} />
        </mesh>
      </group>

      {/* ── Hips / Shorts ── */}
      <mesh position={[0, 0.86, 0]} castShadow>
        <boxGeometry args={[0.32, 0.16, 0.17]} />
        <meshStandardMaterial color={pantsColor} roughness={0.7} />
      </mesh>

      {/* ── Left Leg ── */}
      <group ref={leftLegRef} position={[-0.1, 0.78, 0]}>
        {/* Thigh (Shorts / Leggings) */}
        <mesh position={[0, -0.2, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.05, 0.38, 12]} />
          <meshStandardMaterial color={pantsColor} roughness={0.7} />
        </mesh>
        {/* Calf */}
        <mesh position={[0, -0.52, 0]} castShadow>
          <cylinderGeometry args={[0.048, 0.04, 0.36, 12]} />
          <meshStandardMaterial color={skinTone} roughness={0.7} />
        </mesh>
        {/* Sneaker */}
        <mesh position={[0, -0.73, 0.05]} castShadow>
          <boxGeometry args={[0.08, 0.07, 0.2]} />
          <meshStandardMaterial color="#ffffff" roughness={0.4} />
        </mesh>
      </group>

      {/* ── Right Leg ── */}
      <group ref={rightLegRef} position={[0.1, 0.78, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.05, 0.38, 12]} />
          <meshStandardMaterial color={pantsColor} roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.52, 0]} castShadow>
          <cylinderGeometry args={[0.048, 0.04, 0.36, 12]} />
          <meshStandardMaterial color={skinTone} roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.73, 0.05]} castShadow>
          <boxGeometry args={[0.08, 0.07, 0.2]} />
          <meshStandardMaterial color="#ffffff" roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}
