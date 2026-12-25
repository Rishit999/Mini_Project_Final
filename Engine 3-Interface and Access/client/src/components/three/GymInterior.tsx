import React, { Suspense, useRef, useState, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

import GymEnvironment from './GymEnvironment';
import Treadmill from './equipment/Treadmill';
import ExerciseBike from './equipment/ExerciseBike';
import DumbbellRack from './equipment/DumbbellRack';
import WeightBench from './equipment/WeightBench';
import SquatRack from './equipment/SquatRack';
import CableMachine from './equipment/CableMachine';
import YogaMats from './equipment/YogaMats';
import FunctionalTurf from './equipment/FunctionalTurf';
import ReceptionDesk from './equipment/ReceptionDesk';
import GymCharacter from './people/GymCharacter';
import GiftCelebrationCorner from './celebration/GiftCelebrationCorner';

// ── Realistic Gym Section Locations & Camera Targets ─────────
export const SECTIONS = [
  {
    id: 'cardio',
    label: 'Cardio Zone',
    color: '#00ff88',
    target: [-6.8, 1.2, -6.5] as [number, number, number],
    camPos: [-6.8, 3.2, -1.5] as [number, number, number],
    icon: '🏃',
    desc: 'Commercial treadmills & magnetic resistance spin bikes with digital workout tracking.',
    equipmentCount: '5 Machines',
  },
  {
    id: 'weights',
    label: 'Weight Training',
    color: '#38bdf8',
    target: [6.8, 1.2, -7.5] as [number, number, number],
    camPos: [6.8, 3.5, -2.5] as [number, number, number],
    icon: '🏋️',
    desc: 'Heavy-duty power cages, Olympic bench press stations, and 5–25kg rubber hex dumbbell racks.',
    equipmentCount: 'Full Free Weights',
  },
  {
    id: 'pt',
    label: 'Personal Training',
    color: '#f59e0b',
    target: [-6.8, 1.0, 2.5] as [number, number, number],
    camPos: [-6.8, 3.2, 7.5] as [number, number, number],
    icon: '💪',
    desc: 'Dedicated turf track, competition cast-iron kettlebells, plyometric jump boxes, and battle ropes.',
    equipmentCount: 'Functional Arena',
  },
  {
    id: 'yoga',
    label: 'Yoga Studio',
    color: '#c084fc',
    target: [6.8, 1.0, 2.5] as [number, number, number],
    camPos: [6.8, 3.0, 7.5] as [number, number, number],
    icon: '🧘',
    desc: 'Natural birch platform with premium foam mats, alignment blocks, and relaxing ambient illumination.',
    equipmentCount: 'Mindfulness Zone',
  },
];

// Equipment details dictionary for click-to-inspect
export interface EquipmentInfo {
  name: string;
  category: string;
  specs: string;
  targetMuscles: string;
}

const EQUIPMENT_CATALOG: Record<string, EquipmentInfo> = {
  treadmill: {
    name: 'TechnoGym Skillrun Commercial Treadmill',
    category: 'Cardio Zone',
    specs: '0–25 km/h, -3% to +25% incline, live biometric LCD screen',
    targetMuscles: 'Cardiovascular endurance, Hamstrings, Quads, Calves',
  },
  bike: {
    name: 'Keiser M3i Indoor Cycle',
    category: 'Cardio Zone',
    specs: 'Magnetic eddy-current resistance, drop racing handlebars',
    targetMuscles: 'Quadriceps, Glutes, Hamstrings, Core stamina',
  },
  dumbbells: {
    name: 'Rogue Commercial Rubber Hex Dumbbell Set',
    category: 'Weight Training',
    specs: '5kg to 25kg pairs, ergonomic knurled chrome handles',
    targetMuscles: 'Biceps, Triceps, Deltoids, Chest, Upper Back',
  },
  bench: {
    name: 'Olympic Flat Weight Bench Press',
    category: 'Weight Training',
    specs: 'Heavy-gauge steel frame, high-density foam leather padding, 20kg bar',
    targetMuscles: 'Pectoralis Major, Triceps, Anterior Deltoids',
  },
  squat: {
    name: 'Commercial Power Cage Squat Rack',
    category: 'Weight Training',
    specs: '2.5m steel cage, safety catch arms, Olympic colored bumper plates',
    targetMuscles: 'Quadriceps, Glutes, Hamstrings, Core, Back',
  },
  cable: {
    name: 'Dual Adjustable Cable Crossover Tower',
    category: 'Strength & Conditioning',
    specs: 'Twin 95kg selectorized weight stacks, multi-height pulley carriage',
    targetMuscles: 'Chest Flys, Lat Pulldowns, Tricep Pushdowns, Cable Crunches',
  },
  turf: {
    name: 'High-Density Sled & Agility Turf Strip',
    category: 'Personal Training',
    specs: 'Sprint yard markings, kettlebells (8–24kg), wood plyo box',
    targetMuscles: 'Explosive power, Core, Full body functional agility',
  },
  yoga: {
    name: 'Zen Studio Birch Wood Platform & Mats',
    category: 'Yoga & Mobility',
    specs: 'Non-slip eco-friendly foam mats, high-density cork blocks',
    targetMuscles: 'Flexibility, Core balance, Joint mobility, Recovery',
  },
};

// Room interior bounds matching GymEnvironment walls (x/z at +-12.5, ceiling bottom at 4.8, trusses at 4.5)
const ROOM_CAMERA_BOUNDS = {
  minX: -11.8,
  maxX: 11.8,
  minY: 0.6,
  maxY: 4.2,
  minZ: -11.8,
  maxZ: 11.8,
};

function clampCameraToRoom(camera: THREE.Camera, controls: any) {
  camera.position.x = THREE.MathUtils.clamp(camera.position.x, ROOM_CAMERA_BOUNDS.minX, ROOM_CAMERA_BOUNDS.maxX);
  camera.position.y = THREE.MathUtils.clamp(camera.position.y, ROOM_CAMERA_BOUNDS.minY, ROOM_CAMERA_BOUNDS.maxY);
  camera.position.z = THREE.MathUtils.clamp(camera.position.z, ROOM_CAMERA_BOUNDS.minZ, ROOM_CAMERA_BOUNDS.maxZ);
  if (controls?.target) {
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, ROOM_CAMERA_BOUNDS.minX, ROOM_CAMERA_BOUNDS.maxX);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.2, ROOM_CAMERA_BOUNDS.maxY);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, ROOM_CAMERA_BOUNDS.minZ, ROOM_CAMERA_BOUNDS.maxZ);
  }
}

// ── Smooth Camera Lerp Controller ─────────────────────────────
function CameraRig({
  selectedSectionId,
  isOverview,
  isCelebrationCamera,
}: {
  selectedSectionId: string | null;
  isOverview: boolean;
  isCelebrationCamera: boolean;
}) {
  const controlsRef = useRef<any>(null);
  const isInitialMountRef = useRef(true);
  const prevCelebrationCameraRef = useRef(isCelebrationCamera);
  const userInteractedRef = useRef(false);

  // Re-enable programmatic camera glide whenever target mode changes
  useEffect(() => {
    userInteractedRef.current = false;
  }, [selectedSectionId, isOverview, isCelebrationCamera]);

  useFrame((state, delta) => {
    if (!controlsRef.current) return;

    // Immediately snap to target on first mount or when entering celebration camera without sweeping through gym
    if (isInitialMountRef.current || (isCelebrationCamera && !prevCelebrationCameraRef.current)) {
      isInitialMountRef.current = false;
      prevCelebrationCameraRef.current = isCelebrationCamera;
      if (isCelebrationCamera) {
        state.camera.position.set(7.2, 1.8, 8.6);
        controlsRef.current.target.set(9.2, 1.1, 5.8);
        userInteractedRef.current = true;
      } else {
        state.camera.position.set(0, 3.4, 11.2);
        controlsRef.current.target.set(0, 1.2, -2.5);
      }
      controlsRef.current.update();
      clampCameraToRoom(state.camera, controlsRef.current);
      return;
    }
    prevCelebrationCameraRef.current = isCelebrationCamera;

    if (userInteractedRef.current) {
      controlsRef.current.update();
      clampCameraToRoom(state.camera, controlsRef.current);
      return;
    }

    // Programmatic lerp when switching sections or returning to overview
    let targetPos = new THREE.Vector3(0, 3.4, 11.2);
    let targetLook = new THREE.Vector3(0, 1.2, -2.5);

    if (isCelebrationCamera) {
      // Framing of the celebration corner beside yoga area
      targetPos.set(7.2, 1.8, 8.6);
      targetLook.set(9.2, 1.1, 5.8);
    } else if (!isOverview && selectedSectionId) {
      const sec = SECTIONS.find((s) => s.id === selectedSectionId);
      if (sec) {
        targetPos.set(...sec.camPos);
        targetLook.set(...sec.target);
      }
    }

    // Smooth lerp camera position and look target
    state.camera.position.lerp(targetPos, delta * 3.5);
    controlsRef.current.target.lerp(targetLook, delta * 3.5);
    controlsRef.current.update();
    clampCameraToRoom(state.camera, controlsRef.current);

    // Settle once arrival is close so user has friction-free orbit control
    if (state.camera.position.distanceTo(targetPos) < 0.05) {
      userInteractedRef.current = true;
    }
  });

  // Dynamic restored orbit limits:
  // In gift view: centered at theta = -0.62 rad (-35.5°); bounded to [-1.07, -0.17] rad to prevent spinning round or wall clipping
  // In overview/zones: centered at 0 rad; bounded to [-PI/4, PI/4] rad
  // Polar angle bounded to [PI * 0.33 (~59.4°), PI * 0.49 (~88.2°)] across all views so camera never rises above ceiling or below floor
  const minAzimuth = isCelebrationCamera ? -1.07 : -Math.PI / 4;
  const maxAzimuth = isCelebrationCamera ? -0.17 : Math.PI / 4;
  const minPolar = Math.PI * 0.33;
  const maxPolar = Math.PI * 0.49;
  const minDist = isCelebrationCamera ? 2.2 : 2.0;
  const maxDist = isCelebrationCamera ? 5.5 : 14.0;

  return (
    <OrbitControls
      key={isCelebrationCamera ? 'gift-orbit' : 'overview-orbit'}
      ref={controlsRef}
      enablePan={false}
      enableZoom={true}
      enableDamping={true}
      dampingFactor={0.05}
      rotateSpeed={0.6}
      zoomSpeed={0.8}
      minAzimuthAngle={minAzimuth}
      maxAzimuthAngle={maxAzimuth}
      minPolarAngle={minPolar}
      maxPolarAngle={maxPolar}
      minDistance={minDist}
      maxDistance={maxDist}
      onStart={() => {
        userInteractedRef.current = true;
      }}
    />
  );
}

// ── Main Gym Interior Scene Component ─────────────────────────
interface GymInteriorProps {
  onSectionSelect: (sectionId: string | null) => void;
  selectedSection: string | null;
  onInspectEquipment?: (info: EquipmentInfo | null) => void;
  celebrationData?: { tier: string; durationMonths: number } | null;
  onCelebrationEnd?: () => void;
  overviewTrigger?: number;
}

export default function GymInterior({
  onSectionSelect,
  selectedSection,
  onInspectEquipment,
  celebrationData,
  onCelebrationEnd,
  overviewTrigger,
}: GymInteriorProps) {
  const [selectedEquip, setSelectedEquip] = useState<EquipmentInfo | null>(null);
  const [isOverview, setIsOverview] = useState(!celebrationData);
  const [isCelebrationCamera, setIsCelebrationCamera] = useState(Boolean(celebrationData));

  // When celebration starts, activate celebration camera
  useEffect(() => {
    if (celebrationData) {
      setIsCelebrationCamera(true);
      setIsOverview(false);
    }
  }, [celebrationData]);

  // When parent selects a section, focus into it
  useEffect(() => {
    if (selectedSection) {
      setIsOverview(false);
      setIsCelebrationCamera(false);
    }
  }, [selectedSection]);

  // When user clicks Full Gym Overview from bottom bar
  useEffect(() => {
    if (overviewTrigger && overviewTrigger > 0) {
      setIsOverview(true);
      setIsCelebrationCamera(false);
      setSelectedEquip(null);
    }
  }, [overviewTrigger]);

  const handleEquipmentClick = (key: string) => {
    const info = EQUIPMENT_CATALOG[key];
    if (info) {
      setSelectedEquip(info);
      onInspectEquipment?.(info);
    }
  };

  const handleReturnToEntrance = () => {
    setIsOverview(true);
    setIsCelebrationCamera(false);
    onSectionSelect(null);
    setSelectedEquip(null);
    onInspectEquipment?.(null);
  };

  return (
    <div className="w-full h-full relative">
      <Canvas
        shadows
        camera={{
          position: celebrationData ? [7.2, 1.8, 8.6] : [0, 3.4, 11.2],
          fov: 62,
        }}
        dpr={[1, 1.75]}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
        style={{ background: '#121418' }}
      >
        <Suspense fallback={null}>
          {/* ─────────────────────────────────────────────────────────────
              WARM REALISTIC COMMERCIAL ARCHITECTURAL LIGHTING
          ───────────────────────────────────────────────────────────── */}
          {/* Soft ambient hemisphere fill so nothing is ever pitch black */}
          <hemisphereLight args={['#f8fafc', '#334155', 0.8]} />

          {/* Main Key Ceiling Downlight (Natural 3500K Warm White) */}
          <directionalLight
            position={[4, 8, 4]}
            intensity={1.1}
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
            shadow-bias={-0.0001}
            color="#fffbeb"
          />

          {/* Secondary Fill Light from Mirrors */}
          <directionalLight position={[-5, 7, -4]} intensity={0.6} color="#e0f2fe" />

          {/* Dedicated Realistic Section Downlights */}
          <pointLight position={[-6.8, 4.3, -6.5]} intensity={2.0} color="#f0fdf4" distance={14} />
          <pointLight position={[6.8, 4.3, -7.5]} intensity={2.2} color="#f0f9ff" distance={14} />
          <pointLight position={[-6.8, 4.3, 2.5]} intensity={1.8} color="#fffbeb" distance={14} />
          <pointLight position={[6.8, 4.3, 2.5]} intensity={1.8} color="#fef3c7" distance={14} />
          <pointLight position={[0, 4.0, 8.5]} intensity={2.0} color="#fffbeb" distance={12} />

          {/* ─────────────────────────────────────────────────────────────
              ARCHITECTURAL SHELL & ROOM SURFACES
          ───────────────────────────────────────────────────────────── */}
          <GymEnvironment />

          {/* ─────────────────────────────────────────────────────────────
              ENTRANCE / RECEPTION DESK & RECEPTIONIST
          ───────────────────────────────────────────────────────────── */}
          <ReceptionDesk position={[0, 0, 8.5]} />
          {/* Friendly Receptionist behind front desk */}
          <GymCharacter
            position={[0, 0, 9.15]}
            rotation={[0, Math.PI, 0]}
            pose="receptionist"
            shirtColor="#0284c7"
            pantsColor="#1e293b"
            skinTone="#f5d0b5"
            hairColor="#2d1a0e"
            isFemale={true}
          />

          {/* ─────────────────────────────────────────────────────────────
              ZONE 1: CARDIO SECTION (North-West Quadrant)
          ───────────────────────────────────────────────────────────── */}
          <group>
            {/* Row of 3 Commercial Treadmills */}
            <Treadmill position={[-8.5, 0, -8.2]} onClick={() => handleEquipmentClick('treadmill')} />
            <Treadmill position={[-6.8, 0, -8.2]} onClick={() => handleEquipmentClick('treadmill')} />
            <Treadmill position={[-5.1, 0, -8.2]} onClick={() => handleEquipmentClick('treadmill')} />

            {/* Row of 2 Magnetic Resistance Spin Bikes */}
            <ExerciseBike position={[-8.0, 0, -5.2]} onClick={() => handleEquipmentClick('bike')} />
            <ExerciseBike position={[-6.2, 0, -5.2]} onClick={() => handleEquipmentClick('bike')} />

            {/* People in Cardio: 2 Runners on treadmills + 1 cyclist on bike */}
            <GymCharacter
              position={[-6.8, 0.22, -8.3]}
              rotation={[0, 0, 0]}
              pose="treadmill_running"
              shirtColor="#ef4444"
              pantsColor="#0f172a"
              skinTone="#fcd34d"
              hairColor="#18181b"
            />
            <GymCharacter
              position={[-8.5, 0.22, -8.3]}
              rotation={[0, 0, 0]}
              pose="treadmill_running"
              shirtColor="#10b981"
              pantsColor="#1e293b"
              skinTone="#fed7aa"
              hairColor="#451a03"
              isFemale={true}
            />
            <GymCharacter
              position={[-6.2, 0.35, -5.2]}
              rotation={[0, 0, 0]}
              pose="cycling"
              shirtColor="#3b82f6"
              pantsColor="#1e293b"
              skinTone="#f5d0b5"
              hairColor="#1c1917"
            />
          </group>

          {/* ─────────────────────────────────────────────────────────────
              ZONE 2: WEIGHT TRAINING (North-East Quadrant)
          ───────────────────────────────────────────────────────────── */}
          <group>
            {/* Long 2-Tier Dumbbell Rack along the back mirror wall */}
            <DumbbellRack position={[6.8, 0, -10.5]} onClick={() => handleEquipmentClick('dumbbells')} />

            {/* Heavy-Duty Olympic Squat Rack Power Cage */}
            <SquatRack position={[8.8, 0, -6.0]} onClick={() => handleEquipmentClick('squat')} />

            {/* Olympic Flat Bench Press Station */}
            <WeightBench position={[5.4, 0, -6.0]} onClick={() => handleEquipmentClick('bench')} />

            {/* People in Weights: 1 Squatting athlete + 1 on bench press */}
            <GymCharacter
              position={[8.8, 0, -6.0]}
              rotation={[0, 0, 0]}
              pose="squatting"
              shirtColor="#f59e0b"
              pantsColor="#09090b"
              skinTone="#fcd34d"
              hairColor="#1c1917"
            />
            <GymCharacter
              position={[5.4, 0, -6.0]}
              rotation={[0, 0, 0]}
              pose="bench_press"
              shirtColor="#06b6d4"
              pantsColor="#18181b"
              skinTone="#f5d0b5"
              hairColor="#3e2723"
            />
          </group>

          {/* ─────────────────────────────────────────────────────────────
              CENTER WALKWAY: DUAL CABLE CROSSOVER MACHINE
          ───────────────────────────────────────────────────────────── */}
          <CableMachine position={[0, 0, -6.5]} onClick={() => handleEquipmentClick('cable')} />

          {/* ─────────────────────────────────────────────────────────────
              ZONE 3: PERSONAL TRAINING / TURF (South-West Quadrant)
          ───────────────────────────────────────────────────────────── */}
          <group>
            <FunctionalTurf position={[-6.8, 0, 2.5]} onClick={() => handleEquipmentClick('turf')} />
            {/* Athlete doing kettlebell swings on turf */}
            <GymCharacter
              position={[-6.8, 0, 2.5]}
              rotation={[0, Math.PI / 4, 0]}
              pose="kettlebell_swing"
              shirtColor="#ec4899"
              pantsColor="#0f172a"
              skinTone="#ffedd5"
              hairColor="#4a044e"
              isFemale={true}
            />
            {/* Personal trainer observing */}
            <GymCharacter
              position={[-5.2, 0, 3.4]}
              rotation={[0, -Math.PI / 2.2, 0]}
              pose="standing_idle"
              shirtColor="#1e293b"
              pantsColor="#334155"
              skinTone="#fed7aa"
              hairColor="#1c1917"
            />
          </group>

          {/* ─────────────────────────────────────────────────────────────
              ZONE 4: YOGA & MOBILITY STUDIO (South-East Quadrant)
          ───────────────────────────────────────────────────────────── */}
          <group>
            <YogaMats position={[6.8, 0, 2.5]} onClick={() => handleEquipmentClick('yoga')} />
            {/* 2 Yoga practitioners in calming meditative poses */}
            <GymCharacter
              position={[5.6, 0.05, 2.7]}
              rotation={[0, Math.PI / 3, 0]}
              pose="yoga_pose"
              shirtColor="#a855f7"
              pantsColor="#18181b"
              skinTone="#fde047"
              hairColor="#78350f"
              isFemale={true}
            />
            <GymCharacter
              position={[8.0, 0.05, 2.7]}
              rotation={[0, -Math.PI / 3, 0]}
              pose="yoga_pose"
              shirtColor="#06b6d4"
              pantsColor="#0f172a"
              skinTone="#f5d0b5"
              hairColor="#1e293b"
            />
          </group>

          {/* ─────────────────────────────────────────────────────────────
              WELCOME GIFT 3D CELEBRATION CORNER (Beside Yoga Studio)
          ───────────────────────────────────────────────────────────── */}
          {celebrationData && (
            <GiftCelebrationCorner
              tier={celebrationData.tier}
              durationMonths={celebrationData.durationMonths}
              onAnimationComplete={() => {
                onCelebrationEnd?.();
              }}
            />
          )}

          {/* Camera Rig & Orbit Controls */}
          <CameraRig
            selectedSectionId={selectedSection}
            isOverview={isOverview}
            isCelebrationCamera={isCelebrationCamera}
          />
        </Suspense>
      </Canvas>

      {/* Floating Equipment Quick-Inspect Card (2D Overlay) */}
      {selectedEquip && (
        <div className="absolute top-20 right-4 z-20 max-w-sm bg-[#1A1B1E] rounded-xl p-5 border border-[#2A2C30] shadow-xl animate-in fade-in slide-in-from-right-4 duration-300">
          <div className="flex items-start justify-between gap-3 mb-2">
            <div>
              <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F0323C]/15 text-[#F0323C] border border-[#F0323C]/30 mb-1.5">
                {selectedEquip.category}
              </span>
              <h3 className="text-base font-bold text-white">{selectedEquip.name}</h3>
            </div>
            <button
              onClick={() => setSelectedEquip(null)}
              className="text-[#A3A6AB] hover:text-white p-1 rounded-lg"
            >
              ✕
            </button>
          </div>
          <p className="text-xs text-[#A3A6AB] leading-relaxed mb-3">
            <strong className="text-[#F0323C]">Specs:</strong> {selectedEquip.specs}
          </p>
          <div className="text-xs text-[#A3A6AB] mb-4 bg-[#101113] p-2.5 rounded-lg border border-[#2A2C30]">
            <span className="text-[#34D399] font-semibold block mb-0.5">Target Muscles:</span>
            {selectedEquip.targetMuscles}
          </div>
          <p className="text-[11px] text-[#A3A6AB] text-center italic">
            💡 Click any gym equipment in 3D to inspect its details
          </p>
        </div>
      )}

      {/* Return to Entrance / Full View Button */}
      {!isOverview && (
        <div className="absolute top-20 left-28 z-20">
          <button
            onClick={handleReturnToEntrance}
            className="bg-[#1A1B1E] rounded-xl px-4 py-2 text-xs font-semibold text-white flex items-center gap-2 hover:border-[#F0323C]/40 hover:bg-[#1A1B1E]/80 transition-all border border-[#2A2C30] shadow-md"
          >
            🏛️ Return to Overview / Entrance
          </button>
        </div>
      )}
    </div>
  );
}
