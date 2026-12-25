import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { X, RotateCcw, Dumbbell, Sparkles } from 'lucide-react';

interface WelcomeGiftProps {
  onClose: () => void;
  tier?: string;
  durationMonths?: number;
}

export default function WelcomeGift({
  onClose,
  tier = 'PREMIUM',
  durationMonths = 12,
}: WelcomeGiftProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [hasWebGLError, setHasWebGLError] = useState(false);
  const [isAnimationComplete, setIsAnimationComplete] = useState(false);
  const [replayKey, setReplayKey] = useState(0);

  const handleReplay = useCallback(() => {
    setIsAnimationComplete(false);
    setReplayKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let animFrameId: number | null = null;
    let isDisposed = false;

    // Detect prefers-reduced-motion
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Dimensions for canvas inside the 440x340 card
    const width = 440;
    const height = 240;

    // 1. Initialize Three.js with WebGL Error Guard
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true, // Transparent canvas so the HTML banner behind is visible
        powerPreference: 'low-power',
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = false;
      container.appendChild(renderer.domElement);
    } catch (err) {
      console.warn('[WelcomeGift] WebGL initialization failed; skipping 3D canvas safely.', err);
      setHasWebGLError(true);
      return;
    }

    const scene = new THREE.Scene();

    // 2. Camera Framing: Both characters fully visible from head to feet
    // FOV 44, positioned at y=0.82, z=3.65 looking at y=0.76 ensures feet (y=0) and head (y=1.55) are well within view
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 20);
    camera.position.set(0, 0.82, 3.65);
    camera.lookAt(0, 0.76, 0);

    // 3. Simple Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(2.5, 4, 3);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xf0323c, 0.45);
    rimLight.position.set(-2.5, 2.5, 1);
    scene.add(rimLight);

    // Celebration Glow PointLight (rises during confetti pop)
    const celebrationGlow = new THREE.PointLight(0xf0323c, 0, 4);
    celebrationGlow.position.set(0.48, 1.3, 0.5);
    scene.add(celebrationGlow);

    // 4. Circular Floor Disc with soft shadow & crimson rim
    const floorGeo = new THREE.CylinderGeometry(1.65, 1.65, 0.04, 36);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x141518,
      roughness: 0.85,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(0, 0, 0);
    scene.add(floorMesh);

    // Rim accent ring
    const ringGeo = new THREE.RingGeometry(1.61, 1.65, 36);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xf0323c, side: THREE.DoubleSide });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(0, 0.021, 0);
    scene.add(ringMesh);

    // Soft dark contact shadow disc under characters
    const shadowGeo = new THREE.CircleGeometry(1.5, 32);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x08080a,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(0, 0.022, 0);
    scene.add(shadowMesh);

    // 5. Shared Geometries (Reused across both characters)
    const headGeo = new THREE.SphereGeometry(0.105, 14, 14);
    const hairGeo = new THREE.SphereGeometry(0.11, 14, 14, 0, Math.PI * 2, 0, Math.PI / 1.7);
    const neckGeo = new THREE.CylinderGeometry(0.038, 0.042, 0.065, 10);
    const torsoGeo = new THREE.BoxGeometry(0.3, 0.42, 0.17);
    const upperArmGeo = new THREE.CylinderGeometry(0.036, 0.032, 0.23, 10);
    const foreArmGeo = new THREE.CylinderGeometry(0.032, 0.028, 0.21, 10);
    const hipsGeo = new THREE.BoxGeometry(0.28, 0.13, 0.16);
    const thighGeo = new THREE.CylinderGeometry(0.052, 0.044, 0.32, 10);
    const calfGeo = new THREE.CylinderGeometry(0.042, 0.036, 0.3, 10);
    const shoeGeo = new THREE.BoxGeometry(0.068, 0.048, 0.13);

    // Shared Materials
    const staffSkinMat = new THREE.MeshStandardMaterial({ color: 0xf0c4a4, roughness: 0.7 });
    const memberSkinMat = new THREE.MeshStandardMaterial({ color: 0xfce0d2, roughness: 0.7 });
    const staffShirtMat = new THREE.MeshStandardMaterial({ color: 0xf0323c, roughness: 0.6 }); // Crimson Power staff shirt
    const memberShirtMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.65 }); // Royal athletic member shirt
    const darkPantsMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.8 });
    const memberPantsMat = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.8 });
    const staffHairMat = new THREE.MeshStandardMaterial({ color: 0x1e1715, roughness: 0.8 });
    const memberHairMat = new THREE.MeshStandardMaterial({ color: 0x4a2e18, roughness: 0.8 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.5 });

    // Helper: Build stylized low-poly humanoid character
    function createHumanoid(options: {
      skinMat: THREE.Material;
      shirtMat: THREE.Material;
      pantsMat: THREE.Material;
      hairMat: THREE.Material;
    }) {
      const root = new THREE.Group();

      // Head & Hair
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.42, 0);
      const head = new THREE.Mesh(headGeo, options.skinMat);
      const hair = new THREE.Mesh(hairGeo, options.hairMat);
      hair.position.set(0, 0.032, -0.015);
      headGroup.add(head);
      headGroup.add(hair);
      root.add(headGroup);

      // Neck
      const neck = new THREE.Mesh(neckGeo, options.skinMat);
      neck.position.set(0, 1.32, 0);
      root.add(neck);

      // Torso
      const torso = new THREE.Mesh(torsoGeo, options.shirtMat);
      torso.position.set(0, 1.06, 0);
      root.add(torso);

      // Left Arm Hierarchy
      const leftArm = new THREE.Group();
      leftArm.position.set(-0.19, 1.22, 0);
      const leftUpper = new THREE.Mesh(upperArmGeo, options.skinMat);
      leftUpper.position.set(0, -0.11, 0);
      const leftFore = new THREE.Mesh(foreArmGeo, options.skinMat);
      leftFore.position.set(0, -0.3, 0.03);
      leftFore.rotation.x = 0.2;
      leftArm.add(leftUpper);
      leftArm.add(leftFore);
      root.add(leftArm);

      // Right Arm Hierarchy
      const rightArm = new THREE.Group();
      rightArm.position.set(0.19, 1.22, 0);
      const rightUpper = new THREE.Mesh(upperArmGeo, options.skinMat);
      rightUpper.position.set(0, -0.11, 0);
      const rightFore = new THREE.Mesh(foreArmGeo, options.skinMat);
      rightFore.position.set(0, -0.3, 0.03);
      rightFore.rotation.x = 0.2;
      rightArm.add(rightUpper);
      rightArm.add(rightFore);
      root.add(rightArm);

      // Hips
      const hips = new THREE.Mesh(hipsGeo, options.pantsMat);
      hips.position.set(0, 0.8, 0);
      root.add(hips);

      // Left Leg Hierarchy
      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.085, 0.73, 0);
      const leftThigh = new THREE.Mesh(thighGeo, options.pantsMat);
      leftThigh.position.set(0, -0.16, 0);
      const leftCalf = new THREE.Mesh(calfGeo, options.pantsMat);
      leftCalf.position.set(0, -0.44, 0);
      const leftShoe = new THREE.Mesh(shoeGeo, shoeMat);
      leftShoe.position.set(0, -0.62, 0.03);
      leftLeg.add(leftThigh);
      leftLeg.add(leftCalf);
      leftLeg.add(leftShoe);
      root.add(leftLeg);

      // Right Leg Hierarchy
      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.085, 0.73, 0);
      const rightThigh = new THREE.Mesh(thighGeo, options.pantsMat);
      rightThigh.position.set(0, -0.16, 0);
      const rightCalf = new THREE.Mesh(calfGeo, options.pantsMat);
      rightCalf.position.set(0, -0.44, 0);
      const rightShoe = new THREE.Mesh(shoeGeo, shoeMat);
      rightShoe.position.set(0, -0.62, 0.03);
      rightLeg.add(rightThigh);
      rightLeg.add(rightCalf);
      rightLeg.add(rightShoe);
      root.add(rightLeg);

      return {
        root,
        headGroup,
        neck,
        torso,
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
      };
    }

    // 6. Character A (Gym Staff in Crimson Shirt)
    const staff = createHumanoid({
      skinMat: staffSkinMat,
      shirtMat: staffShirtMat,
      pantsMat: darkPantsMat,
      hairMat: staffHairMat,
    });
    staff.root.position.set(-1.5, 0.66, 0);
    scene.add(staff.root);

    // Character B (Member in Athletic Blue Shirt)
    const member = createHumanoid({
      skinMat: memberSkinMat,
      shirtMat: memberShirtMat,
      pantsMat: memberPantsMat,
      hairMat: memberHairMat,
    });
    member.root.position.set(0.52, 0.66, 0);
    member.root.rotation.y = -0.38;
    scene.add(member.root);

    // 7. Protein Gift Box with Ribbon & Tub
    const boxGroup = new THREE.Group();

    // Box body
    const boxBodyGeo = new THREE.BoxGeometry(0.24, 0.17, 0.22);
    const boxBodyMat = new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.35 });
    const boxBody = new THREE.Mesh(boxBodyGeo, boxBodyMat);
    boxBody.position.set(0, 0.085, 0);
    boxGroup.add(boxBody);

    // Ribbon accents
    const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xf0323c, roughness: 0.25 });
    const ribHGeo = new THREE.BoxGeometry(0.244, 0.172, 0.04);
    const ribH = new THREE.Mesh(ribHGeo, ribbonMat);
    ribH.position.set(0, 0.085, 0);
    boxGroup.add(ribH);

    const ribVGeo = new THREE.BoxGeometry(0.04, 0.172, 0.224);
    const ribV = new THREE.Mesh(ribVGeo, ribbonMat);
    ribV.position.set(0, 0.085, 0);
    boxGroup.add(ribV);

    // Box Lid (hinged at back)
    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, 0.17, -0.11);
    const lidGeo = new THREE.BoxGeometry(0.25, 0.025, 0.23);
    const lidMesh = new THREE.Mesh(lidGeo, boxBodyMat);
    lidMesh.position.set(0, 0.0125, 0.11);
    lidGroup.add(lidMesh);
    boxGroup.add(lidGroup);

    // Small Protein Tub on top
    const tubGroup = new THREE.Group();
    tubGroup.position.set(0, 0.19, 0);
    const tubGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.09, 12);
    const tubMat = new THREE.MeshStandardMaterial({ color: 0xf0323c, roughness: 0.3 });
    const tubMesh = new THREE.Mesh(tubGeo, tubMat);
    tubGroup.add(tubMesh);

    const tubCapGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.02, 12);
    const tubCapMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.5 });
    const tubCap = new THREE.Mesh(tubCapGeo, tubCapMat);
    tubCap.position.set(0, 0.05, 0);
    tubGroup.add(tubCap);
    boxGroup.add(tubGroup);

    scene.add(boxGroup);

    // 8. Confetti Particles
    const confettiCount = 38;
    const confettiGeo = new THREE.PlaneGeometry(0.038, 0.038);
    const confettiColors = [0xf0323c, 0xfbbf24, 0x34d399, 0xffffff, 0xd92830];
    const confettiParticles: {
      mesh: THREE.Mesh;
      vel: THREE.Vector3;
      rotVel: THREE.Vector3;
    }[] = [];

    const confettiGroup = new THREE.Group();
    scene.add(confettiGroup);

    for (let i = 0; i < confettiCount; i++) {
      const cMat = new THREE.MeshBasicMaterial({
        color: confettiColors[i % confettiColors.length],
        side: THREE.DoubleSide,
      });
      const cMesh = new THREE.Mesh(confettiGeo, cMat);
      cMesh.visible = false;
      confettiGroup.add(cMesh);

      const angle = (i / confettiCount) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 0.55 + Math.random() * 0.95;
      confettiParticles.push({
        mesh: cMesh,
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

    // 9. Animation Loop & Timeline (~8 seconds)
    const startTime = performance.now();
    let isPaused = false;

    const handleVisibilityChange = () => {
      isPaused = document.hidden;
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const animate = (currentTime: number) => {
      if (isDisposed) return;

      if (!isPaused) {
        let elapsed = (currentTime - startTime) / 1000;

        if (prefersReducedMotion) {
          elapsed = 8.0;
        }

        // ── Phase 1: [0s - 2.5s] Staff walks in, Member waves then readies arms ──
        if (elapsed < 2.5) {
          const walkProg = Math.min(1, elapsed / 2.3);
          staff.root.position.x = -1.5 + walkProg * 1.08; // -1.5 -> -0.42
          staff.root.rotation.y = 0.3;

          // Leg swing
          const swing = Math.sin(elapsed * 8.5) * 0.45;
          staff.leftLeg.rotation.x = swing;
          staff.rightLeg.rotation.x = -swing;

          // Staff arms hold box
          staff.leftArm.rotation.x = 0.98;
          staff.leftArm.rotation.z = -0.18;
          staff.rightArm.rotation.x = 0.98;
          staff.rightArm.rotation.z = 0.18;

          boxGroup.position.set(
            staff.root.position.x + 0.16,
            staff.root.position.y + 0.38,
            0.18
          );
          boxGroup.rotation.set(0, 0, 0);

          // Member B waves right hand, then prepares
          if (elapsed < 1.6) {
            member.rightArm.rotation.z = 2.4 + Math.sin(elapsed * 7) * 0.35;
            member.rightArm.rotation.x = 0.1;
            member.leftArm.rotation.x = 0.1;
          } else {
            const prep = (elapsed - 1.6) / 0.9;
            member.rightArm.rotation.z = 2.4 - prep * 2.2; // down to 0.2
            member.rightArm.rotation.x = 0.1 + prep * 0.75; // reaches forward
            member.leftArm.rotation.x = 0.1 + prep * 0.75;
          }

          lidGroup.rotation.x = 0;
          celebrationGlow.intensity = 0;
        }

        // ── Phase 2: [2.5s - 4.5s] Staff bows slightly & hands box over to Member ──
        else if (elapsed < 4.5) {
          const handoffProg = (elapsed - 2.5) / 2.0;
          staff.leftLeg.rotation.x = 0;
          staff.rightLeg.rotation.x = 0;
          staff.root.position.x = -0.42;

          // Staff slight bow & arm extension
          const bow = Math.sin(handoffProg * Math.PI) * 0.16;
          staff.torso.rotation.x = bow;
          staff.leftArm.rotation.x = 1.0 + handoffProg * 0.22;
          staff.rightArm.rotation.x = 1.0 + handoffProg * 0.22;

          // Member arms ready to receive
          member.leftArm.rotation.x = 0.85 + handoffProg * 0.25;
          member.rightArm.rotation.x = 0.85 + handoffProg * 0.25;
          member.leftArm.rotation.z = -0.18;
          member.rightArm.rotation.z = 0.18;

          // Box travels smoothly from Staff to Member
          const startX = -0.26;
          const endX = 0.48;
          boxGroup.position.x = startX + handoffProg * (endX - startX);
          boxGroup.position.y = 1.04 + Math.sin(handoffProg * Math.PI) * 0.06;
          boxGroup.position.z = 0.2;
        }

        // ── Phase 3: [4.5s - 6.2s] Member lifts box, lid pops open, confetti bursts & glow rises ──
        else if (elapsed < 6.2) {
          const liftProg = (elapsed - 4.5) / 1.7;
          staff.torso.rotation.x = 0;

          // Staff begins clapping
          const clap = Math.sin(elapsed * 12) * 0.25;
          staff.leftArm.rotation.x = 0.85;
          staff.rightArm.rotation.x = 0.85;
          staff.leftArm.rotation.z = clap;
          staff.rightArm.rotation.z = -clap;

          // Member lifts box up high
          member.leftArm.rotation.x = 1.1 + liftProg * 0.65; // 1.1 -> 1.75
          member.rightArm.rotation.x = 1.1 + liftProg * 0.65;
          member.leftArm.rotation.z = -0.32;
          member.rightArm.rotation.z = 0.32;

          boxGroup.position.set(0.48, 1.06 + liftProg * 0.42, 0.16); // up to y=1.48

          // Lid pops open at t=5.0s
          if (elapsed > 5.0) {
            const popProg = Math.min(1, (elapsed - 5.0) / 0.7);
            lidGroup.rotation.x = -popProg * 1.45;
            celebrationGlow.intensity = popProg * 1.6;
          }

          // Confetti erupts outward
          if (elapsed > 5.1) {
            const cTime = elapsed - 5.1;
            confettiParticles.forEach((p) => {
              p.mesh.visible = true;
              p.mesh.position.set(
                boxGroup.position.x + p.vel.x * cTime,
                boxGroup.position.y + 0.12 + p.vel.y * cTime - 0.5 * 2.4 * cTime * cTime,
                boxGroup.position.z + p.vel.z * cTime
              );
              p.mesh.rotation.x += p.rotVel.x * 0.04;
              p.mesh.rotation.y += p.rotVel.y * 0.04;
            });
          }
        }

        // ── Phase 4: [6.2s - 8.0s+] Both characters celebrate, message appears, idle breathing ──
        else {
          // Staff continues rhythmic clapping
          const clap = Math.sin(elapsed * 9) * 0.2;
          staff.leftArm.rotation.x = 0.85;
          staff.rightArm.rotation.x = 0.85;
          staff.leftArm.rotation.z = clap;
          staff.rightArm.rotation.z = -clap;

          // Member victory pose: right arm held up in celebration, left hand supports box
          member.rightArm.rotation.z = 2.65;
          member.rightArm.rotation.x = 0.2;
          member.leftArm.rotation.x = 1.55;
          member.leftArm.rotation.z = -0.28;

          // Subtle idle breathing
          const breath = Math.sin(elapsed * 2.0) * 0.012;
          staff.torso.position.y = 1.06 + breath;
          member.torso.position.y = 1.06 + breath;

          boxGroup.position.set(0.42, 1.42 + breath, 0.16);
          lidGroup.rotation.x = -1.45;
          celebrationGlow.intensity = 1.2;

          // Settle confetti on floor
          const cTime = Math.min(2.5, elapsed - 5.1);
          confettiParticles.forEach((p) => {
            p.mesh.visible = true;
            const y = Math.max(
              0.03,
              boxGroup.position.y + 0.12 + p.vel.y * cTime - 0.5 * 2.4 * cTime * cTime
            );
            p.mesh.position.set(
              boxGroup.position.x + p.vel.x * cTime,
              y,
              boxGroup.position.z + p.vel.z * cTime
            );
          });

          if (!isAnimationComplete) {
            setIsAnimationComplete(true);
          }
        }

        renderer.render(scene, camera);
      }

      if (!prefersReducedMotion) {
        animFrameId = requestAnimationFrame(animate);
      }
    };

    animFrameId = requestAnimationFrame(animate);

    // 10. Comprehensive Disposal on Unmount or Close
    return () => {
      isDisposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);

      if (animFrameId !== null) {
        cancelAnimationFrame(animFrameId);
      }

      // Dispose Geometries
      [
        floorGeo,
        ringGeo,
        shadowGeo,
        headGeo,
        hairGeo,
        neckGeo,
        torsoGeo,
        upperArmGeo,
        foreArmGeo,
        hipsGeo,
        thighGeo,
        calfGeo,
        shoeGeo,
        boxBodyGeo,
        ribHGeo,
        ribVGeo,
        lidGeo,
        tubGeo,
        tubCapGeo,
        confettiGeo,
      ].forEach((g) => g.dispose());

      // Dispose Materials
      [
        floorMat,
        ringMat,
        shadowMat,
        staffSkinMat,
        memberSkinMat,
        staffShirtMat,
        memberShirtMat,
        darkPantsMat,
        memberPantsMat,
        staffHairMat,
        memberHairMat,
        shoeMat,
        boxBodyMat,
        ribbonMat,
        tubMat,
        tubCapMat,
      ].forEach((m) => m.dispose());

      confettiParticles.forEach((p) => {
        if (p.mesh.material) {
          (p.mesh.material as THREE.Material).dispose();
        }
      });

      // Dispose Renderer
      if (renderer) {
        renderer.dispose();
        renderer.forceContextLoss();
        if (renderer.domElement && renderer.domElement.parentNode) {
          renderer.domElement.parentNode.removeChild(renderer.domElement);
        }
      }
    };
  }, [replayKey]);

  if (hasWebGLError) {
    return null;
  }

  return (
    <div
      className="fixed bottom-6 right-6 z-40 w-[440px] max-w-[calc(100vw-32px)] h-[340px] bg-[#1A1B1E] border border-[#2A2C30] rounded-xl shadow-2xl overflow-hidden flex flex-col transition-all duration-300"
      style={{
        boxShadow:
          '0 24px 48px -12px rgba(0, 0, 0, 0.85), 0 0 28px rgba(240, 50, 60, 0.18)',
      }}
    >
      {/* ── Top Header Controls ── */}
      <div className="bg-[#101113]/90 backdrop-blur-sm border-b border-[#2A2C30] px-3.5 py-2 flex items-center justify-between select-none z-20">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-md bg-[#F0323C] flex items-center justify-center shadow-sm">
            <Dumbbell size={11} className="text-white" />
          </div>
          <span className="font-display text-xs font-bold tracking-wider text-white">
            WELCOME CELEBRATION
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleReplay}
            className="p-1.5 rounded-lg text-[#A3A6AB] hover:text-white hover:bg-[#2A2C30] transition-colors"
            title="Replay Celebration"
            aria-label="Replay celebration"
          >
            <RotateCcw size={14} />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#A3A6AB] hover:text-[#FF7A80] hover:bg-[#2A2C30] transition-colors"
            title="Close"
            aria-label="Close welcome gift"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* ── Main Viewport: Large HTML Backdrop Banner + Transparent Three.js Canvas ── */}
      <div className="relative flex-1 w-full overflow-hidden">
        {/* MEMBERSHIP BANNER BEHIND THE CHARACTERS (HTML/CSS) */}
        <div className="absolute inset-0 z-0 flex flex-col items-center justify-start pt-5 pointer-events-none select-none bg-gradient-to-b from-[#1A1B1E] via-[#241215] to-[#101113]">
          {/* Subtle crimson radial glow */}
          <div
            className="absolute inset-0 opacity-40 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 50% 30%, rgba(240, 50, 60, 0.35) 0%, transparent 70%)',
            }}
          />

          {/* Logo & Brand text */}
          <div className="relative flex items-center gap-2 mb-1.5 opacity-90">
            <div className="w-6 h-6 rounded bg-[#F0323C] flex items-center justify-center shadow-md">
              <Dumbbell size={13} className="text-white" />
            </div>
            <span className="font-display text-xs font-black tracking-widest text-white">
              GYMVERSE <span className="text-[#F0323C]">3D</span>
            </span>
          </div>

          {/* "PREMIUM MEMBER" Banner Title */}
          <h2 className="relative font-display text-2xl sm:text-3xl font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-white via-[#F0323C] to-white drop-shadow-sm uppercase">
            {tier} MEMBER
          </h2>

          {/* "12 MONTHS" Duration Badge */}
          <div className="relative mt-1 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#F0323C]/15 border border-[#F0323C]/35 text-[11px] font-bold text-[#F0323C] tracking-wide">
            <Sparkles size={11} className="text-[#FBBF24]" />
            {durationMonths} MONTHS ALL ACCESS
          </div>
        </div>

        {/* Transparent Three.js Canvas Mount */}
        <div
          ref={mountRef}
          className="relative z-10 w-full h-full flex items-center justify-center pointer-events-none"
        />
      </div>

      {/* ── Bottom Text Notification ── */}
      <div className="bg-[#101113] border-t border-[#2A2C30] px-4 py-2.5 text-center select-none min-h-[44px] flex items-center justify-center z-20">
        {isAnimationComplete ? (
          <p className="text-xs font-medium text-white leading-tight animate-fade-in">
            Welcome gift unlocked! Your protein gift box is on its way. 🎁
          </p>
        ) : (
          <p className="text-xs text-[#A3A6AB] flex items-center gap-1.5">
            <Sparkles size={13} className="text-[#FBBF24]" />
            Delivering your exclusive protein gift box...
          </p>
        )}
      </div>
    </div>
  );
}
