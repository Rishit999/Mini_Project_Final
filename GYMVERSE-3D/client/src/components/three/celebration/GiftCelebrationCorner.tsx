import React, { useEffect, useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface GiftCelebrationCornerProps {
  tier?: string;
  durationMonths?: number;
  onAnimationComplete?: () => void;
}

/**
 * Generates high-contrast crisp CanvasTexture for the 3D Membership Banner.
 */
function createBannerCanvasTexture(tier: string, durationMonths: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Rich Crimson gradient background
    const grad = ctx.createLinearGradient(0, 0, 1024, 512);
    grad.addColorStop(0, '#450a0a');
    grad.addColorStop(0.25, '#7f1d1d');
    grad.addColorStop(0.5, '#dc2626');
    grad.addColorStop(0.75, '#991b1b');
    grad.addColorStop(1, '#2d0607');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Radial vignette for depth
    const radial = ctx.createRadialGradient(512, 256, 120, 512, 256, 520);
    radial.addColorStop(0, 'rgba(255, 255, 255, 0.15)');
    radial.addColorStop(0.65, 'rgba(0, 0, 0, 0.25)');
    radial.addColorStop(1, 'rgba(0, 0, 0, 0.85)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, 1024, 512);

    // Elegant gold border frame
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 14;
    ctx.strokeRect(16, 16, 992, 480);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, 968, 456);

    // GYMVERSE Logo & text
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🏋️  GYMVERSE 3D', 512, 85);

    // "PREMIUM MEMBER" Banner Title
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 18;
    ctx.font = '900 74px "Montserrat", sans-serif';
    const tierText = `${(tier || 'PREMIUM').toUpperCase()} MEMBER`;
    ctx.fillText(tierText, 512, 215);

    // "12 MONTHS ALL ACCESS" Gold Badge
    ctx.shadowBlur = 0;
    const badgeText = `★  ${durationMonths || 12} MONTHS ALL ACCESS  ★`;
    ctx.font = 'bold 34px "Montserrat", sans-serif';
    const textWidth = ctx.measureText(badgeText).width;
    const badgeWidth = textWidth + 80;
    const badgeHeight = 64;
    const badgeX = 512 - badgeWidth / 2;
    const badgeY = 345 - badgeHeight / 2;

    // Dark badge pill with gold border
    ctx.fillStyle = '#0f1013';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(badgeX, badgeY, badgeWidth, badgeHeight, 32);
    } else {
      ctx.rect(badgeX, badgeY, badgeWidth, badgeHeight);
    }
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.fillText(badgeText, 512, 345);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export default function GiftCelebrationCorner({
  tier = 'PREMIUM',
  durationMonths = 12,
  onAnimationComplete,
}: GiftCelebrationCornerProps) {
  const rootGroupRef = useRef<THREE.Group>(null);

  // Character references
  const staffRootRef = useRef<THREE.Group>(null);
  const staffLeftArmRef = useRef<THREE.Group>(null);
  const staffRightArmRef = useRef<THREE.Group>(null);
  const staffLeftLegRef = useRef<THREE.Group>(null);
  const staffRightLegRef = useRef<THREE.Group>(null);
  const staffTorsoRef = useRef<THREE.Mesh>(null);

  const memberRootRef = useRef<THREE.Group>(null);
  const memberLeftArmRef = useRef<THREE.Group>(null);
  const memberRightArmRef = useRef<THREE.Group>(null);
  const memberTorsoRef = useRef<THREE.Mesh>(null);

  // Gift box references
  const boxGroupRef = useRef<THREE.Group>(null);
  const lidGroupRef = useRef<THREE.Group>(null);
  const celebrationGlowRef = useRef<THREE.PointLight>(null);

  // Confetti particles reference
  const confettiMeshesRef = useRef<THREE.Mesh[]>([]);
  const confettiDataRef = useRef<
    { vel: THREE.Vector3; rotVel: THREE.Vector3 }[]
  >([]);

  // Animation timeline tracking
  const startTimeRef = useRef<number | null>(null);
  const isCompleteRef = useRef<boolean>(false);

  // Detect prefers-reduced-motion
  const prefersReducedMotion = useMemo(() => {
    return (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }, []);

  // Shared banner texture
  const bannerTexture = useMemo(() => {
    return createBannerCanvasTexture(tier, durationMonths);
  }, [tier, durationMonths]);

  // Cleanup banner texture on unmount
  useEffect(() => {
    return () => {
      bannerTexture.dispose();
    };
  }, [bannerTexture]);

  // Setup confetti initial data
  const confettiCount = 38;
  const confettiColors = useMemo(
    () => ['#f0323c', '#fbbf24', '#34d399', '#ffffff', '#dc2626'],
    []
  );

  useEffect(() => {
    const data: { vel: THREE.Vector3; rotVel: THREE.Vector3 }[] = [];
    for (let i = 0; i < confettiCount; i++) {
      const angle = (i / confettiCount) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 0.55 + Math.random() * 0.95;
      data.push({
        vel: new THREE.Vector3(
          Math.cos(angle) * speed * 0.45,
          1.3 + Math.random() * 1.1,
          Math.sin(angle) * speed * 0.45
        ),
        rotVel: new THREE.Vector3(
          Math.random() * 6 - 3,
          Math.random() * 6 - 3,
          Math.random() * 6 - 3
        ),
      });
    }
    confettiDataRef.current = data;
  }, []);

  // Animation Loop via useFrame (reusing existing R3F loop)
  useFrame((state) => {
    if (startTimeRef.current === null) {
      startTimeRef.current = state.clock.getElapsedTime();
    }

    let elapsed = state.clock.getElapsedTime() - startTimeRef.current;
    if (prefersReducedMotion) {
      elapsed = 8.0;
    }

    const staffRoot = staffRootRef.current;
    const staffLArm = staffLeftArmRef.current;
    const staffRArm = staffRightArmRef.current;
    const staffLLeg = staffLeftLegRef.current;
    const staffRLeg = staffRightLegRef.current;
    const staffTorso = staffTorsoRef.current;

    const memberRoot = memberRootRef.current;
    const memberLArm = memberLeftArmRef.current;
    const memberRArm = memberRightArmRef.current;
    const memberTorso = memberTorsoRef.current;

    const boxGroup = boxGroupRef.current;
    const lidGroup = lidGroupRef.current;
    const glow = celebrationGlowRef.current;

    if (!staffRoot || !memberRoot || !boxGroup || !lidGroup) return;

    // ── Phase 1: [0s - 2.5s] Staff walks in with box, Member waves then readies arms ──
    if (elapsed < 2.5) {
      const walkProg = Math.min(1, elapsed / 2.3);
      staffRoot.position.x = -1.25 + walkProg * 0.88; // -1.25 -> -0.37
      staffRoot.rotation.y = 0.25;

      // Leg swing
      const swing = Math.sin(elapsed * 8.5) * 0.42;
      if (staffLLeg) staffLLeg.rotation.x = swing;
      if (staffRLeg) staffRLeg.rotation.x = -swing;

      // Staff arms hold box
      if (staffLArm) {
        staffLArm.rotation.x = 0.98;
        staffLArm.rotation.z = -0.18;
      }
      if (staffRArm) {
        staffRArm.rotation.x = 0.98;
        staffRArm.rotation.z = 0.18;
      }

      boxGroup.position.set(
        staffRoot.position.x + 0.16,
        0.38,
        0.18
      );
      boxGroup.rotation.set(0, 0, 0);

      // Member B waves right hand, then prepares
      if (elapsed < 1.6) {
        if (memberRArm) {
          memberRArm.rotation.z = 2.4 + Math.sin(elapsed * 7) * 0.35;
          memberRArm.rotation.x = 0.1;
        }
        if (memberLArm) memberLArm.rotation.x = 0.1;
      } else {
        const prep = (elapsed - 1.6) / 0.9;
        if (memberRArm) {
          memberRArm.rotation.z = 2.4 - prep * 2.2;
          memberRArm.rotation.x = 0.1 + prep * 0.75;
        }
        if (memberLArm) {
          memberLArm.rotation.x = 0.1 + prep * 0.75;
        }
      }

      lidGroup.rotation.x = 0;
      if (glow) glow.intensity = 0;
    }
    // ── Phase 2: [2.5s - 4.5s] Staff bows slightly & hands box over ──
    else if (elapsed < 4.5) {
      const handoffProg = (elapsed - 2.5) / 2.0;
      if (staffLLeg) staffLLeg.rotation.x = 0;
      if (staffRLeg) staffRLeg.rotation.x = 0;
      staffRoot.position.x = -0.37;

      // Staff slight bow & arm extension
      const bow = Math.sin(handoffProg * Math.PI) * 0.16;
      if (staffTorso) staffTorso.rotation.x = bow;
      if (staffLArm) {
        staffLArm.rotation.x = 1.0 + handoffProg * 0.22;
        staffLArm.rotation.z = -0.18;
      }
      if (staffRArm) {
        staffRArm.rotation.x = 1.0 + handoffProg * 0.22;
        staffRArm.rotation.z = 0.18;
      }

      // Member arms ready to receive
      if (memberLArm) {
        memberLArm.rotation.x = 0.85 + handoffProg * 0.25;
        memberLArm.rotation.z = -0.18;
      }
      if (memberRArm) {
        memberRArm.rotation.x = 0.85 + handoffProg * 0.25;
        memberRArm.rotation.z = 0.18;
      }

      // Box travels smoothly from Staff to Member
      const startX = -0.21;
      const endX = 0.44;
      boxGroup.position.x = startX + handoffProg * (endX - startX);
      boxGroup.position.y = 0.38 + Math.sin(handoffProg * Math.PI) * 0.06;
      boxGroup.position.z = 0.18;
    }
    // ── Phase 3: [4.5s - 6.2s] Member lifts box, lid pops open, confetti bursts ──
    else if (elapsed < 6.2) {
      const liftProg = (elapsed - 4.5) / 1.7;
      if (staffTorso) staffTorso.rotation.x = 0;

      // Staff begins clapping
      const clap = Math.sin(elapsed * 12) * 0.25;
      if (staffLArm) {
        staffLArm.rotation.x = 0.85;
        staffLArm.rotation.z = clap;
      }
      if (staffRArm) {
        staffRArm.rotation.x = 0.85;
        staffRArm.rotation.z = -clap;
      }

      // Member lifts box up high
      if (memberLArm) {
        memberLArm.rotation.x = 1.1 + liftProg * 0.65;
        memberLArm.rotation.z = -0.32;
      }
      if (memberRArm) {
        memberRArm.rotation.x = 1.1 + liftProg * 0.65;
        memberRArm.rotation.z = 0.32;
      }

      boxGroup.position.set(0.44, 0.4 + liftProg * 0.42, 0.16);

      // Lid pops open at t=5.0s
      if (elapsed > 5.0) {
        const popProg = Math.min(1, (elapsed - 5.0) / 0.7);
        lidGroup.rotation.x = -popProg * 1.45;
        if (glow) glow.intensity = popProg * 2.2;
      }

      // Confetti erupts outward
      if (elapsed > 5.1) {
        const cTime = elapsed - 5.1;
        confettiMeshesRef.current.forEach((mesh, i) => {
          if (!mesh) return;
          const p = confettiDataRef.current[i];
          if (!p) return;
          mesh.visible = true;
          mesh.position.set(
            boxGroup.position.x + p.vel.x * cTime,
            boxGroup.position.y + 0.12 + p.vel.y * cTime - 0.5 * 2.4 * cTime * cTime,
            boxGroup.position.z + p.vel.z * cTime
          );
          mesh.rotation.x += p.rotVel.x * 0.04;
          mesh.rotation.y += p.rotVel.y * 0.04;
        });
      }
    }
    // ── Phase 4: [6.2s - 8.0s+] Both celebrate, then settle into idle breathing ──
    else {
      // Staff continues clapping
      const clap = Math.sin(elapsed * 9) * 0.18;
      if (staffLArm) {
        staffLArm.rotation.x = 0.85;
        staffLArm.rotation.z = clap;
      }
      if (staffRArm) {
        staffRArm.rotation.x = 0.85;
        staffRArm.rotation.z = -clap;
      }

      // Member victory pose: right arm up, left arm holding box
      if (memberRArm) {
        memberRArm.rotation.z = 2.65;
        memberRArm.rotation.x = 0.2;
      }
      if (memberLArm) {
        memberLArm.rotation.x = 1.55;
        memberLArm.rotation.z = -0.28;
      }

      // Gentle idle breathing
      const breath = Math.sin(elapsed * 2.0) * 0.012;
      if (staffTorso) staffTorso.position.y = 1.06 + breath;
      if (memberTorso) memberTorso.position.y = 1.06 + breath;

      boxGroup.position.set(0.38, 0.82 + breath, 0.16);
      lidGroup.rotation.x = -1.45;
      if (glow) glow.intensity = 1.4;

      // Settle confetti on floor mat
      const cTime = Math.min(2.5, elapsed - 5.1);
      confettiMeshesRef.current.forEach((mesh, i) => {
        if (!mesh) return;
        const p = confettiDataRef.current[i];
        if (!p) return;
        mesh.visible = true;
        const y = Math.max(
          0.04,
          boxGroup.position.y + 0.12 + p.vel.y * cTime - 0.5 * 2.4 * cTime * cTime
        );
        mesh.position.set(
          boxGroup.position.x + p.vel.x * cTime,
          y,
          boxGroup.position.z + p.vel.z * cTime
        );
      });

      if (!isCompleteRef.current) {
        isCompleteRef.current = true;
        onAnimationComplete?.();
      }
    }
  });

  return (
    <group
      ref={rootGroupRef}
      position={[9.2, 0, 5.8]}
      raycast={() => null}
    >
      {/* ── Soft Spotlight on Celebration Corner ── */}
      <spotLight
        position={[0.2, 3.8, 1.4]}
        target-position={[0.2, 1.6, 0.5]}
        intensity={2.4}
        color="#fffbeb"
        angle={Math.PI / 4}
        penumbra={0.6}
        distance={8}
      />
      {/* Celebration glow light (bursts during confetti) */}
      <pointLight
        ref={celebrationGlowRef}
        position={[0.44, 1.4, 0.35]}
        intensity={0}
        distance={4.5}
        color="#f0323c"
      />

      {/* ── Small Round Crimson Floor Platform / Mat ── */}
      <group position={[0, 0, 0]}>
        {/* Main charcoal platform */}
        <mesh position={[0, 0.015, 0]} receiveShadow>
          <cylinderGeometry args={[1.5, 1.5, 0.03, 36]} />
          <meshStandardMaterial color="#181a1f" roughness={0.8} />
        </mesh>
        {/* Crimson Accent Rim */}
        <mesh position={[0, 0.031, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.45, 1.5, 36]} />
          <meshBasicMaterial color="#f0323c" side={THREE.DoubleSide} />
        </mesh>
        {/* Subtle dark contact shadow */}
        <mesh position={[0, 0.032, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.35, 32]} />
          <meshBasicMaterial color="#0a0a0c" transparent opacity={0.45} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* ── 3D MEMBERSHIP BANNER ON THE WALL BEHIND THEM ── */}
      <group
        position={[0.6, 2.05, 0.9]}
        rotation={[0, -Math.PI * 0.65, 0]}
      >
        {/* Slim Sleek Frame */}
        <mesh position={[0, 0, -0.02]} castShadow>
          <boxGeometry args={[3.26, 1.66, 0.06]} />
          <meshStandardMaterial color="#1e2025" metalness={0.85} roughness={0.3} />
        </mesh>
        {/* Gold Frame Accent */}
        <mesh position={[0, 0, 0.005]}>
          <boxGeometry args={[3.2, 1.6, 0.01]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.7} roughness={0.3} />
        </mesh>
        {/* Banner Plane with Crisp CanvasTexture */}
        <mesh position={[0, 0, 0.015]}>
          <planeGeometry args={[3.12, 1.52]} />
          <meshStandardMaterial
            map={bannerTexture}
            roughness={0.4}
            metalness={0.1}
          />
        </mesh>
      </group>

      {/* ── CHARACTER A (Gym Staff in Crimson Shirt) ── */}
      <group ref={staffRootRef} position={[-1.25, 0, 0]}>
        {/* Head & Hair */}
        <group position={[0, 1.42, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.105, 14, 14]} />
            <meshStandardMaterial color="#f0c4a4" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.032, -0.015]}>
            <sphereGeometry args={[0.11, 14, 14, 0, Math.PI * 2, 0, Math.PI / 1.7]} />
            <meshStandardMaterial color="#1e1715" roughness={0.8} />
          </mesh>
        </group>
        {/* Neck */}
        <mesh position={[0, 1.32, 0]} castShadow>
          <cylinderGeometry args={[0.038, 0.042, 0.065, 10]} />
          <meshStandardMaterial color="#f0c4a4" roughness={0.7} />
        </mesh>
        {/* Torso (Staff Crimson Shirt) */}
        <mesh ref={staffTorsoRef} position={[0, 1.06, 0]} castShadow>
          <boxGeometry args={[0.3, 0.42, 0.17]} />
          <meshStandardMaterial color="#f0323c" roughness={0.6} />
        </mesh>
        {/* Left Arm */}
        <group ref={staffLeftArmRef} position={[-0.19, 1.22, 0]}>
          <mesh position={[0, -0.11, 0]} castShadow>
            <cylinderGeometry args={[0.036, 0.032, 0.23, 10]} />
            <meshStandardMaterial color="#f0c4a4" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.3, 0.03]} rotation={[0.2, 0, 0]}>
            <cylinderGeometry args={[0.032, 0.028, 0.21, 10]} />
            <meshStandardMaterial color="#f0c4a4" roughness={0.7} />
          </mesh>
        </group>
        {/* Right Arm */}
        <group ref={staffRightArmRef} position={[0.19, 1.22, 0]}>
          <mesh position={[0, -0.11, 0]} castShadow>
            <cylinderGeometry args={[0.036, 0.032, 0.23, 10]} />
            <meshStandardMaterial color="#f0c4a4" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.3, 0.03]} rotation={[0.2, 0, 0]}>
            <cylinderGeometry args={[0.032, 0.028, 0.21, 10]} />
            <meshStandardMaterial color="#f0c4a4" roughness={0.7} />
          </mesh>
        </group>
        {/* Hips & Legs */}
        <mesh position={[0, 0.8, 0]} castShadow>
          <boxGeometry args={[0.28, 0.13, 0.16]} />
          <meshStandardMaterial color="#141518" roughness={0.8} />
        </mesh>
        {/* Left Leg */}
        <group ref={staffLeftLegRef} position={[-0.085, 0.73, 0]}>
          <mesh position={[0, -0.16, 0]} castShadow>
            <cylinderGeometry args={[0.052, 0.044, 0.32, 10]} />
            <meshStandardMaterial color="#141518" roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.44, 0]} castShadow>
            <cylinderGeometry args={[0.042, 0.036, 0.3, 10]} />
            <meshStandardMaterial color="#f0c4a4" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.62, 0.03]} castShadow>
            <boxGeometry args={[0.068, 0.048, 0.13]} />
            <meshStandardMaterial color="#f3f4f6" roughness={0.5} />
          </mesh>
        </group>
        {/* Right Leg */}
        <group ref={staffRightLegRef} position={[0.085, 0.73, 0]}>
          <mesh position={[0, -0.16, 0]} castShadow>
            <cylinderGeometry args={[0.052, 0.044, 0.32, 10]} />
            <meshStandardMaterial color="#141518" roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.44, 0]} castShadow>
            <cylinderGeometry args={[0.042, 0.036, 0.3, 10]} />
            <meshStandardMaterial color="#f0c4a4" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.62, 0.03]} castShadow>
            <boxGeometry args={[0.068, 0.048, 0.13]} />
            <meshStandardMaterial color="#f3f4f6" roughness={0.5} />
          </mesh>
        </group>
      </group>

      {/* ── CHARACTER B (The Member in Athletic Royal Shirt) ── */}
      <group ref={memberRootRef} position={[0.48, 0, 0]} rotation={[0, -0.38, 0]}>
        {/* Head & Hair */}
        <group position={[0, 1.42, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.105, 14, 14]} />
            <meshStandardMaterial color="#fce0d2" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.032, -0.015]}>
            <sphereGeometry args={[0.11, 14, 14, 0, Math.PI * 2, 0, Math.PI / 1.7]} />
            <meshStandardMaterial color="#4a2e18" roughness={0.8} />
          </mesh>
        </group>
        {/* Neck */}
        <mesh position={[0, 1.32, 0]} castShadow>
          <cylinderGeometry args={[0.038, 0.042, 0.065, 10]} />
          <meshStandardMaterial color="#fce0d2" roughness={0.7} />
        </mesh>
        {/* Torso (Member Royal Blue Shirt) */}
        <mesh ref={memberTorsoRef} position={[0, 1.06, 0]} castShadow>
          <boxGeometry args={[0.3, 0.42, 0.17]} />
          <meshStandardMaterial color="#2563eb" roughness={0.65} />
        </mesh>
        {/* Left Arm */}
        <group ref={memberLeftArmRef} position={[-0.19, 1.22, 0]}>
          <mesh position={[0, -0.11, 0]} castShadow>
            <cylinderGeometry args={[0.036, 0.032, 0.23, 10]} />
            <meshStandardMaterial color="#fce0d2" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.3, 0.03]} rotation={[0.2, 0, 0]}>
            <cylinderGeometry args={[0.032, 0.028, 0.21, 10]} />
            <meshStandardMaterial color="#fce0d2" roughness={0.7} />
          </mesh>
        </group>
        {/* Right Arm */}
        <group ref={memberRightArmRef} position={[0.19, 1.22, 0]}>
          <mesh position={[0, -0.11, 0]} castShadow>
            <cylinderGeometry args={[0.036, 0.032, 0.23, 10]} />
            <meshStandardMaterial color="#fce0d2" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.3, 0.03]} rotation={[0.2, 0, 0]}>
            <cylinderGeometry args={[0.032, 0.028, 0.21, 10]} />
            <meshStandardMaterial color="#fce0d2" roughness={0.7} />
          </mesh>
        </group>
        {/* Hips & Legs */}
        <mesh position={[0, 0.8, 0]} castShadow>
          <boxGeometry args={[0.28, 0.13, 0.16]} />
          <meshStandardMaterial color="#24262b" roughness={0.8} />
        </mesh>
        {/* Left Leg */}
        <group position={[-0.085, 0.73, 0]}>
          <mesh position={[0, -0.16, 0]} castShadow>
            <cylinderGeometry args={[0.052, 0.044, 0.32, 10]} />
            <meshStandardMaterial color="#24262b" roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.44, 0]} castShadow>
            <cylinderGeometry args={[0.042, 0.036, 0.3, 10]} />
            <meshStandardMaterial color="#fce0d2" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.62, 0.03]} castShadow>
            <boxGeometry args={[0.068, 0.048, 0.13]} />
            <meshStandardMaterial color="#ffffff" roughness={0.5} />
          </mesh>
        </group>
        {/* Right Leg */}
        <group position={[0.085, 0.73, 0]}>
          <mesh position={[0, -0.16, 0]} castShadow>
            <cylinderGeometry args={[0.052, 0.044, 0.32, 10]} />
            <meshStandardMaterial color="#24262b" roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.44, 0]} castShadow>
            <cylinderGeometry args={[0.042, 0.036, 0.3, 10]} />
            <meshStandardMaterial color="#fce0d2" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.62, 0.03]} castShadow>
            <boxGeometry args={[0.068, 0.048, 0.13]} />
            <meshStandardMaterial color="#ffffff" roughness={0.5} />
          </mesh>
        </group>
      </group>

      {/* ── PROTEIN GIFT BOX (with Ribbon & Tub) ── */}
      <group ref={boxGroupRef} position={[-0.2, 0.38, 0.18]}>
        {/* Box body */}
        <mesh position={[0, 0.085, 0]} castShadow>
          <boxGeometry args={[0.24, 0.17, 0.22]} />
          <meshStandardMaterial color="#18191c" roughness={0.35} />
        </mesh>
        {/* Ribbon Horizontal */}
        <mesh position={[0, 0.085, 0]}>
          <boxGeometry args={[0.244, 0.172, 0.04]} />
          <meshStandardMaterial color="#f0323c" roughness={0.25} />
        </mesh>
        {/* Ribbon Vertical */}
        <mesh position={[0, 0.085, 0]}>
          <boxGeometry args={[0.04, 0.172, 0.224]} />
          <meshStandardMaterial color="#f0323c" roughness={0.25} />
        </mesh>
        {/* Hinged Lid */}
        <group ref={lidGroupRef} position={[0, 0.17, -0.11]}>
          <mesh position={[0, 0.0125, 0.11]}>
            <boxGeometry args={[0.25, 0.025, 0.23]} />
            <meshStandardMaterial color="#18191c" roughness={0.35} />
          </mesh>
        </group>
        {/* Protein Tub on Top */}
        <group position={[0, 0.19, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.042, 0.042, 0.09, 12]} />
            <meshStandardMaterial color="#f0323c" roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.044, 0.044, 0.02, 12]} />
            <meshStandardMaterial color="#0a0a0a" roughness={0.5} />
          </mesh>
        </group>
      </group>

      {/* ── CONFETTI PARTICLES ── */}
      <group>
        {Array.from({ length: confettiCount }).map((_, i) => (
          <mesh
            key={i}
            ref={(el) => {
              if (el) confettiMeshesRef.current[i] = el;
            }}
            visible={false}
          >
            <planeGeometry args={[0.038, 0.038]} />
            <meshBasicMaterial
              color={confettiColors[i % confettiColors.length]}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
