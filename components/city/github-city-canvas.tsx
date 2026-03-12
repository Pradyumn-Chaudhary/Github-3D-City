"use client";

import { Html, OrbitControls, Sky, Stars, useTexture } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { GitHubCityBuilding } from "@/lib/github/types";
import image1 from "@/assets/image1.png";
import image2 from "@/assets/image2.png";
import image3 from "@/assets/image3.png";
import image4 from "@/assets/image4.png";
import image5 from "@/assets/image5.png";
import image6 from "@/assets/image6.png";
import image7 from "@/assets/image7.png";
import image8 from "@/assets/image8.png";
import image9 from "@/assets/image9.jpeg";
import image10 from "@/assets/image10.jpeg";
import appIcon from "@/assets/icon.png";

const GROUND_SIZE = 560;
const BILLBOARD_EDGE = GROUND_SIZE / 2 - 8;
const CITY_BOUNDS = BILLBOARD_EDGE - 6;
const SKY_SPAWN_CENTER_Y = 138;
const SKY_SPAWN_RADIUS = 9;
const SKY_SPAWN_POINT_Y = SKY_SPAWN_CENTER_Y + SKY_SPAWN_RADIUS + 1.2;
const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.criene.app";
const BILLBOARD_CONTENT: Array<{
  image: string;
  heading: string;
  description: string;
}> = [
  {
    image: appIcon.src,
    heading: "Criene: Your Life Architect",
    description:
      "Track PAS, reflect honestly, and execute with measurable accountability.",
  },
  {
    image: image1.src,
    heading: "Home: Command Centre",
    description:
      "Your central dashboard for planning, focus, and daily execution.",
  },
  {
    image: image2.src,
    heading: "Reflection Screen",
    description:
      "Write reflection to review output, behavior, and learning every cycle.",
  },
  {
    image: image3.src,
    heading: "Task Architect",
    description:
      "Design your day with clear priorities and structured action blocks.",
  },
  {
    image: image4.src,
    heading: "Activity Analytics",
    description:
      "See growth through heatmaps and line graphs of consistency trends.",
  },
  {
    image: image5.src,
    heading: "Check Your Day",
    description:
      "Inspect past-day records to audit decisions and improve next cycles.",
  },
  {
    image: image6.src,
    heading: "Iron Rules",
    description:
      "Define non-negotiable commitments that protect discipline and integrity.",
  },
  {
    image: image7.src,
    heading: "Habits Screen",
    description:
      "Build repeatable systems and monitor habit execution with clarity.",
  },
  {
    image: image8.src,
    heading: "Death Records",
    description:
      "Review broken rules with cause and date for strict accountability.",
  },
  {
    image: image9.src,
    heading: "Ciara AI Architect",
    description:
      "Generate personalized learning roadmaps from your real goals.",
  },
  {
    image: image10.src,
    heading: "Roadmap Breakdown",
    description:
      "Convert big goals into daily feasible tasks with actionable steps.",
  },
];

type AvatarType = "male" | "female";
type AvatarControl =
  | "up"
  | "down"
  | "left"
  | "right"
  | "jump"
  | "sprint"
  | "descend";

type CityLandCanvasProps = {
  buildings: GitHubCityBuilding[];
  anchorUsername: string | null;
  spawnFromGlobe: boolean;
  selectedUsername: string | null;
  onSelect: (username: string) => void;
  walkMode: boolean;
  flyMode: boolean;
  avatarType: AvatarType;
  spawnCycle: number;
  onAvatarMove?: (x: number, z: number) => void;
};

type PositionedBuilding = {
  x: number;
  z: number;
  building: GitHubCityBuilding;
  isCentral: boolean;
};

type SpawnPoint = { x: number; y: number; z: number };
type BillboardItem = {
  key: string;
  image: string;
  position: [number, number, number];
  rotation: [number, number, number];
  heading: string;
  description: string;
};
type SatelliteBillboardItem = BillboardItem & {
  scale: number;
  baseY: number;
};

function hashOffset(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return (Math.abs(hash) % 1000) / 1000;
}

const billboardTextTextureCache = new Map<string, THREE.CanvasTexture>();

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const words = text.split(/\s+/);
  let line = "";
  let lineIndex = 0;
  for (let i = 0; i < words.length; i += 1) {
    const probe = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(probe).width <= maxWidth) {
      line = probe;
      continue;
    }
    if (lineIndex >= maxLines - 1) {
      const ellipsis = `${line}...`;
      while (ctx.measureText(ellipsis).width > maxWidth && line.length > 0) {
        line = line.slice(0, -1);
      }
      ctx.fillText(`${line}...`, x, y + lineIndex * lineHeight);
      return y + (lineIndex + 1) * lineHeight;
    }
    if (line) {
      ctx.fillText(line, x, y + lineIndex * lineHeight);
      lineIndex += 1;
    }
    line = words[i];
  }
  if (line && lineIndex < maxLines) {
    ctx.fillText(line, x, y + lineIndex * lineHeight);
    lineIndex += 1;
  }
  return y + lineIndex * lineHeight;
}

function createBillboardTextTexture(
  heading: string,
  description: string,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") {
    return null;
  }
  const cacheKey = `${heading}::${description}`;
  const cached = billboardTextTextureCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 600;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }

  const w = canvas.width;
  const h = canvas.height;

  const bgGradient = ctx.createLinearGradient(0, 0, 0, h);
  bgGradient.addColorStop(0, "#0f2b45");
  bgGradient.addColorStop(1, "#0a1a2e");
  ctx.fillStyle = bgGradient;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "rgba(111, 194, 255, 0.16)";
  ctx.fillRect(0, 0, w, 18);

  roundedRectPath(ctx, 26, 24, 154, 52, 24);
  ctx.fillStyle = "#3d9fe7";
  ctx.fill();
  ctx.font = "700 30px 'Segoe UI', sans-serif";
  ctx.fillStyle = "#e8f8ff";
  ctx.textBaseline = "middle";
  ctx.fillText("CRIENE", 48, 50);

  ctx.font = "700 56px 'Segoe UI', sans-serif";
  ctx.fillStyle = "#f7fbff";
  const bodyStartY = drawWrappedText(ctx, heading, 34, 120, w - 68, 66, 3) + 20;

  ctx.font = "500 34px 'Segoe UI', sans-serif";
  ctx.fillStyle = "#c9e7ff";
  const ctaTop =
    drawWrappedText(ctx, description, 34, bodyStartY, w - 68, 42, 4) + 38;

  roundedRectPath(ctx, 218, Math.min(ctaTop, h - 92), 464, 64, 26);
  const ctaGradient = ctx.createLinearGradient(218, 0, 682, 0);
  ctaGradient.addColorStop(0, "#8fe4ff");
  ctaGradient.addColorStop(1, "#56bbf8");
  ctx.fillStyle = ctaGradient;
  ctx.fill();
  ctx.font = "700 34px 'Segoe UI', sans-serif";
  ctx.fillStyle = "#052038";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Install on Google Play", 450, Math.min(ctaTop, h - 92) + 32);
  ctx.textAlign = "left";

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  billboardTextTextureCache.set(cacheKey, texture);
  return texture;
}

function createBoundaryBillboards(): BillboardItem[] {
  const list: BillboardItem[] = [];
  const half = BILLBOARD_EDGE;
  const step = 22;
  let index = 0;

  for (let x = -half; x <= half; x += step) {
    const content = BILLBOARD_CONTENT[index % BILLBOARD_CONTENT.length];
    list.push({
      key: `north-${index}`,
      image: content.image,
      position: [x, 0, -half],
      rotation: [0, 0, 0],
      heading: content.heading,
      description: content.description,
    });
    index += 1;
  }

  for (let x = -half; x <= half; x += step) {
    const content = BILLBOARD_CONTENT[index % BILLBOARD_CONTENT.length];
    list.push({
      key: `south-${index}`,
      image: content.image,
      position: [x, 0, half],
      rotation: [0, Math.PI, 0],
      heading: content.heading,
      description: content.description,
    });
    index += 1;
  }

  for (let z = -half + step; z <= half - step; z += step) {
    const content = BILLBOARD_CONTENT[index % BILLBOARD_CONTENT.length];
    list.push({
      key: `west-${index}`,
      image: content.image,
      position: [-half, 0, z],
      rotation: [0, Math.PI / 2, 0],
      heading: content.heading,
      description: content.description,
    });
    index += 1;
  }

  for (let z = -half + step; z <= half - step; z += step) {
    const content = BILLBOARD_CONTENT[index % BILLBOARD_CONTENT.length];
    list.push({
      key: `east-${index}`,
      image: content.image,
      position: [half, 0, z],
      rotation: [0, -Math.PI / 2, 0],
      heading: content.heading,
      description: content.description,
    });
    index += 1;
  }

  return list;
}

function createSatelliteBillboards(): SatelliteBillboardItem[] {
  const list: SatelliteBillboardItem[] = [];
  const count = 14;
  const radiusBase = 118;
  for (let i = 0; i < count; i += 1) {
    const content = BILLBOARD_CONTENT[i % BILLBOARD_CONTENT.length];
    const angle = (i / count) * Math.PI * 2;
    const radius = radiusBase + (i % 3) * 18;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = 56 + (i % 4) * 10;
    list.push({
      key: `sat-${i}`,
      image: content.image,
      position: [x, y, z],
      rotation: [0, Math.atan2(-x, -z), 0],
      heading: content.heading,
      description: content.description,
      scale: 1.42 + (i % 2) * 0.18,
      baseY: y,
    });
  }
  return list;
}

function pickDistributedItems<T>(items: T[], count: number): T[] {
  if (count >= items.length) {
    return items;
  }
  const safeCount = Math.max(1, count);
  const picked: T[] = [];
  const used = new Set<number>();
  for (let i = 0; i < safeCount; i += 1) {
    const index = Math.floor((i * items.length) / safeCount);
    if (!used.has(index)) {
      used.add(index);
      picked.push(items[index]);
    }
  }
  return picked;
}

function towerGeometry(building: GitHubCityBuilding, isCentral: boolean) {
  const coreHeight = Math.min(
    isCentral ? 30 : 13.5,
    building.height * (isCentral ? 1.72 : 1.15) + (isCentral ? 4.2 : 0.55),
  );
  const podiumHeight = Math.max(
    isCentral ? 0.95 : 0.22,
    coreHeight * (isCentral ? 0.11 : 0.14),
  );
  const baseWidth = Math.max(
    isCentral ? 3.2 : 0.5,
    Math.min(isCentral ? 8.8 : 3.6, building.width * (isCentral ? 2.2 : 1.2)),
  );
  const towerWidth = Math.max(
    isCentral ? 2.4 : 0.36,
    Math.min(isCentral ? 6.8 : 2.8, building.width * (isCentral ? 1.95 : 0.95)),
  );
  return { coreHeight, podiumHeight, baseWidth, towerWidth };
}

function FarBuildingsInstances({ items }: { items: PositionedBuilding[] }) {
  const podiumRef = useRef<THREE.InstancedMesh>(null);
  const towerRef = useRef<THREE.InstancedMesh>(null);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const position = useMemo(() => new THREE.Vector3(), []);
  const quaternion = useMemo(() => new THREE.Quaternion(), []);
  const scale = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (!podiumRef.current || !towerRef.current) {
      return;
    }
    items.forEach((item, index) => {
      const { podiumHeight, baseWidth, coreHeight, towerWidth } = towerGeometry(
        item.building,
        false,
      );
      position.set(item.x, podiumHeight / 2, item.z);
      scale.set(baseWidth, podiumHeight, baseWidth);
      matrix.compose(position, quaternion, scale);
      podiumRef.current!.setMatrixAt(index, matrix);

      position.set(item.x, podiumHeight + coreHeight / 2, item.z);
      scale.set(towerWidth, coreHeight, towerWidth);
      matrix.compose(position, quaternion, scale);
      towerRef.current!.setMatrixAt(index, matrix);
    });

    podiumRef.current.count = items.length;
    towerRef.current.count = items.length;
    podiumRef.current.instanceMatrix.needsUpdate = true;
    towerRef.current.instanceMatrix.needsUpdate = true;
  }, [items, matrix, position, quaternion, scale]);

  if (!items.length) {
    return null;
  }

  return (
    <>
      <instancedMesh ref={podiumRef} args={[undefined, undefined, items.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color="#516982"
          roughness={0.58}
          metalness={0.18}
        />
      </instancedMesh>
      <instancedMesh ref={towerRef} args={[undefined, undefined, items.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color="#bbdaff"
          emissive="#23384b"
          emissiveIntensity={0.14}
          roughness={0.2}
          metalness={0.14}
        />
      </instancedMesh>
    </>
  );
}

function SkySpawnGlobe() {
  return (
    <group position={[0, SKY_SPAWN_CENTER_Y, 0]}>
      <mesh>
        <sphereGeometry args={[SKY_SPAWN_RADIUS, 28, 28]} />
        <meshStandardMaterial
          color="#d8ebff"
          emissive="#75b8ff"
          emissiveIntensity={0.35}
          roughness={0.16}
          metalness={0.12}
        />
      </mesh>
      <mesh scale={[1.04, 1.04, 1.04]}>
        <sphereGeometry args={[SKY_SPAWN_RADIUS, 24, 24]} />
        <meshBasicMaterial
          color="#8ed6ff"
          transparent
          opacity={0.26}
          wireframe
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh
        position={[0, -SKY_SPAWN_RADIUS - 0.34, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[1.5, 3.8, 48]} />
        <meshBasicMaterial color="#a8e6ff" transparent opacity={0.42} toneMapped={false} />
      </mesh>
    </group>
  );
}

function AvatarWalker({
  enabled,
  flyMode,
  avatarType,
  spawnPoint,
  spawnToken,
  onMove,
}: {
  enabled: boolean;
  flyMode: boolean;
  avatarType: AvatarType;
  spawnPoint: SpawnPoint;
  spawnToken: string;
  onMove?: (x: number, z: number) => void;
}) {
  const { camera } = useThree();
  const avatarRef = useRef<THREE.Group>(null);
  const landRingRef = useRef<THREE.Mesh>(null);
  const landGlowRef = useRef<THREE.Mesh>(null);
  const pressed = useRef({
    KeyW: false,
    KeyA: false,
    KeyS: false,
    KeyD: false,
    KeyQ: false,
    KeyE: false,
    Space: false,
    ShiftLeft: false,
    ShiftRight: false,
    ControlLeft: false,
    ControlRight: false,
  });
  const move = useRef(new THREE.Vector3());
  const forwardDir = useRef(new THREE.Vector3());
  const rightDir = useRef(new THREE.Vector3());
  const targetCamera = useRef(new THREE.Vector3());
  const lookTarget = useRef(new THREE.Vector3());
  const orbitOffset = useRef(new THREE.Vector3(0, 5.1, -8.8));
  const orbitRight = useRef(new THREE.Vector3(1, 0, 0));
  const orbitUp = useRef(new THREE.Vector3(0, 1, 0));
  const velocityY = useRef(0);
  const cameraYaw = useRef(0);
  const cameraPitch = useRef(-0.14);
  const zoomDistance = useRef(8.8);
  const zoomHeight = useRef(5.1);
  const landingPulse = useRef(0);
  const drag = useRef({ active: false, x: 0, y: 0 });
  const dragPointerId = useRef<number | null>(null);
  const touchPointers = useRef<Map<number, { x: number; y: number }>>(
    new Map(),
  );
  const pinchDistance = useRef<number | null>(null);
  const moveEmitElapsed = useRef(0);
  const joystick = useRef({ x: 0, y: 0, active: false });

  const updateOrbitOffset = (): void => {
    orbitOffset.current.set(0, 0, -zoomDistance.current);
    orbitOffset.current.applyAxisAngle(orbitUp.current, cameraYaw.current);
    orbitRight.current
      .set(1, 0, 0)
      .applyAxisAngle(orbitUp.current, cameraYaw.current);
    orbitOffset.current.applyAxisAngle(orbitRight.current, cameraPitch.current);
    orbitOffset.current.y += zoomHeight.current;
  };

  const setPressedKey = (event: KeyboardEvent, active: boolean): void => {
    const key = event.key.toLowerCase();
    if (event.code === "KeyW" || key === "w" || event.code === "ArrowUp") {
      pressed.current.KeyW = active;
      event.preventDefault();
      return;
    }
    if (event.code === "KeyS" || key === "s" || event.code === "ArrowDown") {
      pressed.current.KeyS = active;
      event.preventDefault();
      return;
    }
    if (event.code === "KeyA" || key === "a" || event.code === "ArrowLeft") {
      pressed.current.KeyA = active;
      event.preventDefault();
      return;
    }
    if (event.code === "KeyD" || key === "d" || event.code === "ArrowRight") {
      pressed.current.KeyD = active;
      event.preventDefault();
      return;
    }
    if (event.code === "KeyQ" || key === "q") {
      pressed.current.KeyQ = active;
      event.preventDefault();
      return;
    }
    if (event.code === "KeyE" || key === "e") {
      pressed.current.KeyE = active;
      event.preventDefault();
      return;
    }
    if (event.code === "Space" || key === " ") {
      pressed.current.Space = active;
      event.preventDefault();
      return;
    }
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") {
      pressed.current.ShiftLeft = active;
      pressed.current.ShiftRight = active;
      return;
    }
    if (event.code === "ControlLeft" || event.code === "ControlRight") {
      pressed.current.ControlLeft = active;
      pressed.current.ControlRight = active;
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!enabled) {
        return;
      }
      setPressedKey(event, true);
    };
    const onKeyUp = (event: KeyboardEvent) => setPressedKey(event, false);
    const onBlur = () => {
      pressed.current.KeyW = false;
      pressed.current.KeyA = false;
      pressed.current.KeyS = false;
      pressed.current.KeyD = false;
      pressed.current.KeyQ = false;
      pressed.current.KeyE = false;
      pressed.current.Space = false;
      pressed.current.ShiftLeft = false;
      pressed.current.ShiftRight = false;
      pressed.current.ControlLeft = false;
      pressed.current.ControlRight = false;
      joystick.current = { x: 0, y: 0, active: false };
      drag.current.active = false;
      dragPointerId.current = null;
      touchPointers.current.clear();
      pinchDistance.current = null;
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [enabled]);

  useEffect(() => {
    const onVirtualControl = (event: Event) => {
      const custom = event as CustomEvent<{
        control: AvatarControl;
        active: boolean;
      }>;
      if (!custom.detail) {
        return;
      }
      const { control, active } = custom.detail;
      if (control === "up") pressed.current.KeyW = active;
      if (control === "down") pressed.current.KeyS = active;
      if (control === "left") pressed.current.KeyA = active;
      if (control === "right") pressed.current.KeyD = active;
      if (control === "jump") pressed.current.Space = active;
      if (control === "sprint") {
        pressed.current.ShiftLeft = active;
        pressed.current.ShiftRight = active;
      }
      if (control === "descend") {
        pressed.current.ControlLeft = active;
        pressed.current.ControlRight = active;
      }
    };
    window.addEventListener(
      "avatar-control",
      onVirtualControl as EventListener,
    );
    return () =>
      window.removeEventListener(
        "avatar-control",
        onVirtualControl as EventListener,
      );
  }, []);

  useEffect(() => {
    const onVirtualJoystick = (event: Event) => {
      const custom = event as CustomEvent<{
        x: number;
        y: number;
        active: boolean;
      }>;
      if (!custom.detail) {
        return;
      }
      joystick.current = {
        x: THREE.MathUtils.clamp(custom.detail.x, -1, 1),
        y: THREE.MathUtils.clamp(custom.detail.y, -1, 1),
        active: Boolean(custom.detail.active),
      };
    };
    window.addEventListener("avatar-joystick", onVirtualJoystick as EventListener);
    return () =>
      window.removeEventListener(
        "avatar-joystick",
        onVirtualJoystick as EventListener,
      );
  }, []);

  useEffect(() => {
    if (!avatarRef.current) {
      return;
    }
    avatarRef.current.position.set(spawnPoint.x, spawnPoint.y, spawnPoint.z);
    avatarRef.current.rotation.set(0, Math.PI, 0);
    velocityY.current = 0;
    landingPulse.current = 0;
    moveEmitElapsed.current = 0;
    cameraYaw.current = 0;
    cameraPitch.current = -0.14;
    zoomDistance.current = 8.8;
    zoomHeight.current = 5.1;
    updateOrbitOffset();
    onMove?.(spawnPoint.x, spawnPoint.z);
  }, [onMove, spawnPoint.x, spawnPoint.y, spawnPoint.z, spawnToken]);

  useEffect(() => {
    const onWheel = (event: WheelEvent) => {
      if (!enabled) {
        return;
      }
      event.preventDefault();
      zoomDistance.current = THREE.MathUtils.clamp(
        zoomDistance.current + (event.deltaY > 0 ? 0.8 : -0.8),
        4.6,
        24,
      );
      zoomHeight.current = THREE.MathUtils.clamp(
        zoomDistance.current * 0.58,
        3.1,
        11.2,
      );
      updateOrbitOffset();
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, [enabled]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!enabled) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (!target?.closest("canvas")) {
        return;
      }
      if (event.pointerType === "touch") {
        touchPointers.current.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY,
        });
        if (touchPointers.current.size >= 2) {
          const points = Array.from(touchPointers.current.values());
          const [first, second] = points;
          pinchDistance.current = Math.hypot(
            second.x - first.x,
            second.y - first.y,
          );
          drag.current.active = false;
          dragPointerId.current = null;
          return;
        }
        pinchDistance.current = null;
      }
      if (event.pointerType === "mouse" && event.button !== 0) {
        return;
      }
      drag.current.active = true;
      dragPointerId.current = event.pointerId;
      drag.current.x = event.clientX;
      drag.current.y = event.clientY;
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!enabled) {
        return;
      }
      if (event.pointerType === "touch") {
        const tracked = touchPointers.current.get(event.pointerId);
        if (tracked) {
          tracked.x = event.clientX;
          tracked.y = event.clientY;
          touchPointers.current.set(event.pointerId, tracked);
        }
        if (touchPointers.current.size >= 2) {
          const points = Array.from(touchPointers.current.values());
          const [first, second] = points;
          const nextDistance = Math.hypot(
            second.x - first.x,
            second.y - first.y,
          );
          if (pinchDistance.current !== null) {
            const zoomDelta = (pinchDistance.current - nextDistance) * 0.018;
            if (Math.abs(zoomDelta) > 0.0001) {
              zoomDistance.current = THREE.MathUtils.clamp(
                zoomDistance.current + zoomDelta,
                4.6,
                24,
              );
              zoomHeight.current = THREE.MathUtils.clamp(
                zoomDistance.current * 0.58,
                3.1,
                11.2,
              );
              updateOrbitOffset();
            }
          }
          pinchDistance.current = nextDistance;
          event.preventDefault();
          return;
        }
      }
      if (!drag.current.active) {
        return;
      }
      if (
        dragPointerId.current !== null &&
        event.pointerId !== dragPointerId.current
      ) {
        return;
      }
      if (event.pointerType !== "mouse") {
        event.preventDefault();
      }
      const dx = event.clientX - drag.current.x;
      const dy = event.clientY - drag.current.y;
      drag.current.x = event.clientX;
      drag.current.y = event.clientY;
      cameraYaw.current -= dx * 0.006;
      cameraPitch.current = THREE.MathUtils.clamp(
        cameraPitch.current - dy * 0.0045,
        -0.52,
        0.62,
      );
      updateOrbitOffset();
    };
    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        touchPointers.current.delete(event.pointerId);
        if (touchPointers.current.size >= 2) {
          const points = Array.from(touchPointers.current.values());
          const [first, second] = points;
          pinchDistance.current = Math.hypot(
            second.x - first.x,
            second.y - first.y,
          );
        } else {
          pinchDistance.current = null;
        }
      }
      if (
        dragPointerId.current !== null &&
        event.pointerId !== dragPointerId.current
      ) {
        return;
      }
      drag.current.active = false;
      dragPointerId.current = null;
      if (event.pointerType === "touch" && touchPointers.current.size === 1) {
        const remaining = Array.from(touchPointers.current.entries())[0];
        if (remaining) {
          const [remainingId, point] = remaining;
          drag.current.active = true;
          dragPointerId.current = remainingId;
          drag.current.x = point.x;
          drag.current.y = point.y;
        }
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [enabled]);

  useFrame((_, delta) => {
    if (!avatarRef.current) {
      return;
    }

    if (enabled) {
      const keyInputX =
        (pressed.current.KeyA ? 1 : 0) - (pressed.current.KeyD ? 1 : 0);
      const keyInputZ =
        (pressed.current.KeyW ? 1 : 0) - (pressed.current.KeyS ? 1 : 0);
      const stickInputX = joystick.current.active ? -joystick.current.x : 0;
      const stickInputZ = joystick.current.active ? joystick.current.y : 0;
      const inputX = THREE.MathUtils.clamp(keyInputX + stickInputX, -1, 1);
      const inputZ = THREE.MathUtils.clamp(keyInputZ + stickInputZ, -1, 1);
      if (Math.abs(inputX) > 0.03 || Math.abs(inputZ) > 0.03) {
        const speed = flyMode
          ? 14
          : pressed.current.ShiftLeft || pressed.current.ShiftRight
            ? 18
            : 11;
        forwardDir.current
          .set(0, 0, 1)
          .applyAxisAngle(orbitUp.current, cameraYaw.current)
          .normalize();
        rightDir.current
          .crossVectors(orbitUp.current, forwardDir.current)
          .normalize();
        move.current
          .set(0, 0, 0)
          .addScaledVector(rightDir.current, inputX)
          .addScaledVector(forwardDir.current, inputZ)
          .normalize()
          .multiplyScalar(speed * delta);
        avatarRef.current.position.add(move.current);
        avatarRef.current.rotation.y = Math.atan2(
          move.current.x,
          move.current.z,
        );
      }

      const camTurn =
        (pressed.current.KeyE ? 1 : 0) - (pressed.current.KeyQ ? 1 : 0);
      if (camTurn !== 0) {
        cameraYaw.current -= camTurn * delta * 1.75;
      }

      avatarRef.current.position.x = THREE.MathUtils.clamp(
        avatarRef.current.position.x,
        -CITY_BOUNDS,
        CITY_BOUNDS,
      );
      avatarRef.current.position.z = THREE.MathUtils.clamp(
        avatarRef.current.position.z,
        -CITY_BOUNDS,
        CITY_BOUNDS,
      );

      if (flyMode) {
        const descend =
          pressed.current.ControlLeft ||
          pressed.current.ControlRight ||
          pressed.current.ShiftLeft ||
          pressed.current.ShiftRight;
        const verticalInput =
          (pressed.current.Space ? 1 : 0) - (descend ? 1 : 0);
        if (verticalInput !== 0) {
          avatarRef.current.position.y += verticalInput * 12.5 * delta;
        }
        avatarRef.current.position.y = THREE.MathUtils.clamp(
          avatarRef.current.position.y,
          0,
          160,
        );
        velocityY.current = 0;
      }
    }

    if (
      enabled &&
      !flyMode &&
      pressed.current.Space &&
      avatarRef.current.position.y <= 0.001 &&
      velocityY.current === 0
    ) {
      velocityY.current = 8.2;
    }

    const airborne =
      avatarRef.current.position.y > 0.001 || velocityY.current !== 0;
    if (enabled && !flyMode && airborne) {
      velocityY.current -= 19 * delta;
      avatarRef.current.position.y += velocityY.current * delta;
      if (avatarRef.current.position.y <= 0) {
        const impact = Math.abs(velocityY.current);
        avatarRef.current.position.y = 0;
        velocityY.current = 0;
        if (impact > 7.5) {
          landingPulse.current = 1;
        }
      }
    }

    landingPulse.current = Math.max(0, landingPulse.current - delta * 1.65);
    const pulse = landingPulse.current;
    if (landRingRef.current) {
      landRingRef.current.visible = pulse > 0.01;
      const spread = 1 + (1 - pulse) * 5.2;
      landRingRef.current.scale.set(spread, spread, spread);
      (landRingRef.current.material as THREE.MeshBasicMaterial).opacity =
        pulse * 0.6;
    }
    if (landGlowRef.current) {
      landGlowRef.current.visible = pulse > 0.01;
      const spread = 1.6 + (1 - pulse) * 7.3;
      landGlowRef.current.scale.set(spread, spread, spread);
      (landGlowRef.current.material as THREE.MeshBasicMaterial).opacity =
        pulse * 0.2;
    }

    if (enabled) {
      moveEmitElapsed.current += delta;
      if (moveEmitElapsed.current >= 0.35) {
        moveEmitElapsed.current = 0;
        onMove?.(avatarRef.current.position.x, avatarRef.current.position.z);
      }
      updateOrbitOffset();
      targetCamera.current
        .copy(avatarRef.current.position)
        .add(orbitOffset.current);
      camera.position.lerp(targetCamera.current, 1 - Math.pow(0.01, delta));
      lookTarget.current
        .copy(avatarRef.current.position)
        .add(new THREE.Vector3(0, 1.5, 0));
      camera.lookAt(lookTarget.current);
    }
  });

  return (
    <group ref={avatarRef}>
      <mesh
        ref={landGlowRef}
        visible={false}
        position={[0, 0.02, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <circleGeometry args={[1, 40]} />
        <meshBasicMaterial
          color="#b8edff"
          transparent
          opacity={0}
          depthWrite={false}
        />
      </mesh>
      <mesh
        ref={landRingRef}
        visible={false}
        position={[0, 0.03, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[0.35, 0.6, 36]} />
        <meshBasicMaterial
          color="#8ad8ff"
          transparent
          opacity={0}
          depthWrite={false}
        />
      </mesh>

      <mesh position={[0, 1.56, 0]}>
        <sphereGeometry args={[0.32, 18, 18]} />
        <meshStandardMaterial
          color={avatarType === "male" ? "#e9c39a" : "#f2c9b5"}
          roughness={0.76}
        />
      </mesh>
      <mesh position={[-0.1, 1.62, 0.28]}>
        <sphereGeometry args={[0.035, 10, 10]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      <mesh position={[0.1, 1.62, 0.28]}>
        <sphereGeometry args={[0.035, 10, 10]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      <mesh position={[0, 1.55, 0.305]}>
        <sphereGeometry args={[0.024, 10, 10]} />
        <meshStandardMaterial color="#d79d7f" />
      </mesh>
      <mesh position={[0, 1.45, 0.3]}>
        <boxGeometry args={[0.13, 0.018, 0.02]} />
        <meshStandardMaterial color="#6b1d1d" />
      </mesh>

      {avatarType === "male" ? (
        <>
          <mesh position={[0, 1.78, -0.01]} scale={[1.01, 0.42, 1.02]}>
            <sphereGeometry args={[0.325, 18, 18]} />
            <meshStandardMaterial color="#2b1e18" />
          </mesh>
          <mesh position={[-0.2, 1.6, -0.02]} scale={[0.24, 0.62, 0.56]}>
            <sphereGeometry args={[0.22, 14, 14]} />
            <meshStandardMaterial color="#241913" />
          </mesh>
          <mesh position={[0.2, 1.6, -0.02]} scale={[0.24, 0.62, 0.56]}>
            <sphereGeometry args={[0.22, 14, 14]} />
            <meshStandardMaterial color="#241913" />
          </mesh>
          <mesh position={[0, 1.02, 0]}>
            <boxGeometry args={[0.74, 0.92, 0.36]} />
            <meshStandardMaterial color="#2a76a8" />
          </mesh>
          <mesh position={[-0.2, 0.35, 0]}>
            <boxGeometry args={[0.2, 0.7, 0.2]} />
            <meshStandardMaterial color="#2f3340" />
          </mesh>
          <mesh position={[0.2, 0.35, 0]}>
            <boxGeometry args={[0.2, 0.7, 0.2]} />
            <meshStandardMaterial color="#2f3340" />
          </mesh>
        </>
      ) : (
        <>
          <mesh position={[0, 1.72, -0.03]} scale={[1.06, 0.72, 1.06]}>
            <sphereGeometry args={[0.34, 20, 20]} />
            <meshStandardMaterial color="#4a2d22" />
          </mesh>
          <mesh position={[0, 1.46, -0.15]} scale={[0.82, 1.36, 0.7]}>
            <sphereGeometry args={[0.29, 18, 18]} />
            <meshStandardMaterial color="#3a241c" />
          </mesh>
          <mesh position={[0, 1.36, -0.2]}>
            <torusGeometry args={[0.08, 0.02, 10, 16]} />
            <meshStandardMaterial color="#cc95a8" />
          </mesh>
          <mesh position={[0, 1.08, -0.26]}>
            <cylinderGeometry args={[0.07, 0.1, 0.52, 12]} />
            <meshStandardMaterial color="#3a241c" />
          </mesh>
          <mesh position={[0, 0.83, -0.26]}>
            <sphereGeometry args={[0.085, 12, 12]} />
            <meshStandardMaterial color="#3a241c" />
          </mesh>
          <mesh position={[0, 1.05, 0]}>
            <boxGeometry args={[0.66, 0.88, 0.32]} />
            <meshStandardMaterial color="#ad5fa1" />
          </mesh>
          <mesh position={[0, 0.55, 0]}>
            <coneGeometry args={[0.42, 0.7, 10]} />
            <meshStandardMaterial color="#3f4764" />
          </mesh>
          <mesh position={[-0.11, 0.1, 0.01]}>
            <boxGeometry args={[0.11, 0.2, 0.11]} />
            <meshStandardMaterial color="#2f3340" />
          </mesh>
          <mesh position={[0.11, 0.1, 0.01]}>
            <boxGeometry args={[0.11, 0.2, 0.11]} />
            <meshStandardMaterial color="#2f3340" />
          </mesh>
        </>
      )}
    </group>
  );
}

const CityBuilding = memo(function CityBuilding({
  data,
  selected,
  onSelect,
  lowPerf,
}: {
  data: PositionedBuilding;
  selected: boolean;
  onSelect: (username: string) => void;
  lowPerf: boolean;
}) {
  const { building, x, z, isCentral } = data;
  const { coreHeight, podiumHeight, baseWidth, towerWidth } = towerGeometry(
    building,
    isCentral,
  );
  const lightCoreRef = useRef<THREE.Mesh>(null);
  const litFactor = Math.min(
    1,
    Math.max(isCentral ? 0.45 : 0.03, building.activeContributionDays / 365),
  );
  const pulseSeed = hashOffset(building.username) * Math.PI * 2;

  const windows = useMemo(() => {
    const windowDensity = lowPerf ? 0.45 : 1;
    const rows = Math.min(
      isCentral ? (lowPerf ? 10 : 16) : lowPerf ? 5 : 10,
      Math.max(
        isCentral ? 8 : 4,
        Math.round(coreHeight * (isCentral ? 1.2 : 1.55) * windowDensity),
      ),
    );
    const cols = Math.min(
      isCentral ? (lowPerf ? 5 : 7) : lowPerf ? 3 : 4,
      Math.max(
        isCentral ? 3 : 2,
        Math.round(towerWidth * (isCentral ? 1.8 : 2.6) * windowDensity),
      ),
    );
    const total = rows * cols * 4;
    const litCount = Math.round(total * litFactor);
    const list: Array<{
      key: string;
      pos: [number, number, number];
      size: [number, number, number];
      lit: boolean;
    }> = [];
    let i = 0;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const y = podiumHeight + ((r + 1) * coreHeight) / (rows + 1);
        const xPos = -towerWidth / 2 + ((c + 1) * towerWidth) / (cols + 1);
        const zPos = xPos;
        const w = Math.max(0.08, towerWidth * (isCentral ? 0.095 : 0.12));
        const h = Math.max(
          0.1,
          (coreHeight / (rows + 2)) * (isCentral ? 0.5 : 0.45),
        );
        const picks: Array<[number, number, number, number, number, number]> = [
          [xPos, y, towerWidth / 2 + 0.04, w, h, 0.03],
          [xPos, y, -towerWidth / 2 - 0.04, w, h, 0.03],
          [towerWidth / 2 + 0.04, y, zPos, 0.03, h, w],
          [-towerWidth / 2 - 0.04, y, zPos, 0.03, h, w],
        ];
        picks.forEach((p) => {
          const score = hashOffset(`${building.username}-window-${i++}`);
          list.push({
            key: `${i}`,
            pos: [p[0], p[1], p[2]],
            size: [p[3], p[4], p[5]],
            lit: score <= litCount / total,
          });
        });
      }
    }
    return list;
  }, [
    building.username,
    coreHeight,
    isCentral,
    litFactor,
    lowPerf,
    podiumHeight,
    towerWidth,
  ]);

  useFrame(({ clock }) => {
    if (!lightCoreRef.current) {
      return;
    }
    if (lowPerf && !selected && !isCentral) {
      return;
    }
    const wave =
      (Math.sin(clock.getElapsedTime() * (isCentral ? 2.4 : 1.2) + pulseSeed) +
        1) /
      2;
    (
      lightCoreRef.current.material as THREE.MeshStandardMaterial
    ).emissiveIntensity =
      (isCentral ? 1.4 : 0.2) + litFactor * 1.25 + wave * litFactor * 0.9;
  });

  return (
    <group
      position={[x, 0, z]}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(building.username);
      }}
    >
      <mesh position={[0, podiumHeight / 2, 0]}>
        <boxGeometry args={[baseWidth, podiumHeight, baseWidth]} />
        <meshStandardMaterial
          color={isCentral ? "#496c8f" : "#516982"}
          roughness={0.54}
          metalness={0.2}
        />
      </mesh>
      <mesh position={[0, podiumHeight + coreHeight / 2, 0]}>
        <boxGeometry args={[towerWidth, coreHeight, towerWidth]} />
        {lowPerf ? (
          <meshStandardMaterial
            color={selected ? "#d8ecff" : isCentral ? "#9fd1ff" : "#bbdaff"}
            roughness={0.24}
            metalness={0.14}
            emissive={selected ? "#6fa2d3" : "#213346"}
            emissiveIntensity={selected ? 0.38 : 0.16}
          />
        ) : (
          <meshPhysicalMaterial
            color={selected ? "#d8ecff" : isCentral ? "#9fd1ff" : "#bbdaff"}
            transmission={0.82}
            opacity={1}
            roughness={0.1}
            metalness={0.18}
            clearcoat={1}
            clearcoatRoughness={0.08}
            thickness={0.9}
            ior={1.2}
          />
        )}
      </mesh>
      <mesh ref={lightCoreRef} position={[0, podiumHeight + coreHeight / 2, 0]}>
        <boxGeometry
          args={[towerWidth * 0.76, coreHeight * 0.92, towerWidth * 0.76]}
        />
        <meshStandardMaterial
          color={building.color}
          emissive={selected ? "#ffe39f" : isCentral ? "#9cd5ff" : "#92d8ff"}
          emissiveIntensity={
            selected ? 2.3 : isCentral ? 2.6 : building.lightIntensity
          }
          roughness={0.25}
          metalness={0.24}
        />
      </mesh>

      {isCentral ? (
        <>
          <mesh position={[0, podiumHeight + coreHeight + 0.2, 0]}>
            <cylinderGeometry
              args={[towerWidth * 0.7, towerWidth * 0.7, 0.3, 36]}
            />
            <meshStandardMaterial
              color="#a6d4ff"
              emissive="#84c3ff"
              emissiveIntensity={1.2}
            />
          </mesh>
          <mesh position={[0, podiumHeight + coreHeight + 4.8, 0]}>
            <cylinderGeometry
              args={[towerWidth * 0.06, towerWidth * 0.14, 9, 12]}
            />
            <meshStandardMaterial
              color="#9ad3ff"
              emissive="#76c6ff"
              emissiveIntensity={2.4}
              transparent
              opacity={0.74}
            />
          </mesh>
        </>
      ) : null}

      {windows.map((w) => (
        <mesh key={w.key} position={w.pos}>
          <boxGeometry args={w.size} />
          <meshStandardMaterial
            color={w.lit ? "#ffe5ad" : "#3a4e61"}
            emissive={w.lit ? "#ffc56a" : "#223241"}
            emissiveIntensity={w.lit ? 1.1 + litFactor * 1.2 : 0.08}
            roughness={0.3}
            metalness={0.1}
          />
        </mesh>
      ))}

      <Html
        transform
        sprite
        center
        distanceFactor={isCentral ? 24 : 18}
        position={[0, podiumHeight + coreHeight + (isCentral ? 0.85 : 0.58), 0]}
      >
        <img
          src={building.avatarUrl}
          alt={`${building.username} avatar`}
          className={`buildingAvatar ${isCentral ? "buildingAvatarLarge" : ""}`}
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      </Html>

    </group>
  );
});

const BoundaryBillboard = memo(function BoundaryBillboard({ item }: { item: BillboardItem }) {
  const texture = useTexture(item.image);
  texture.colorSpace = THREE.SRGBColorSpace;
  const textTexture = useMemo(
    () => createBillboardTextTexture(item.heading, item.description),
    [item.heading, item.description],
  );

  return (
    <group
      position={item.position}
      rotation={item.rotation}
      onClick={(event) => {
        event.stopPropagation();
        if (typeof window !== "undefined") {
          window.open(PLAY_STORE_URL, "_blank", "noopener,noreferrer");
        }
      }}
    >
      <mesh position={[-6.95, 3.3, -0.64]}>
        <cylinderGeometry args={[0.26, 0.3, 6.6, 10]} />
        <meshStandardMaterial
          color="#5f6770"
          roughness={0.48}
          metalness={0.34}
        />
      </mesh>
      <mesh position={[6.95, 3.3, -0.64]}>
        <cylinderGeometry args={[0.26, 0.3, 6.6, 10]} />
        <meshStandardMaterial
          color="#5f6770"
          roughness={0.48}
          metalness={0.34}
        />
      </mesh>
      <mesh position={[0, 6.62, -0.64]}>
        <boxGeometry args={[14.1, 0.18, 0.18]} />
        <meshStandardMaterial
          color="#667381"
          roughness={0.52}
          metalness={0.3}
        />
      </mesh>

      <mesh position={[0, 7.3, -0.35]}>
        <boxGeometry args={[13.8, 8.8, 0.45]} />
        <meshStandardMaterial
          color="#1f2a37"
          roughness={0.68}
          metalness={0.16}
        />
      </mesh>

      <mesh position={[-4.8, 7.3, -0.11]}>
        <planeGeometry args={[3.9, 7.8]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>

      <mesh position={[1.95, 7.3, -0.112]}>
        <planeGeometry args={[9.45, 7.8]} />
        <meshPhysicalMaterial
          color="#0f2740"
          emissive="#1a4a74"
          emissiveIntensity={0.42}
          roughness={0.24}
          metalness={0.12}
          clearcoat={1}
          clearcoatRoughness={0.1}
          transmission={0.06}
          thickness={0.8}
        />
      </mesh>

      <mesh position={[1.95, 7.3, -0.106]}>
        <boxGeometry args={[9.7, 8.05, 0.05]} />
        <meshStandardMaterial
          color="#86cfff"
          emissive="#72c5ff"
          emissiveIntensity={0.36}
          roughness={0.62}
        />
      </mesh>
      <mesh position={[1.95, 7.3, -0.088]}>
        <planeGeometry args={[9.05, 7.35]} />
        <meshStandardMaterial
          color="#0b2036"
          emissive="#153755"
          emissiveIntensity={0.28}
          roughness={0.7}
        />
      </mesh>
      <mesh position={[1.95, 10.74, -0.086]}>
        <boxGeometry args={[8.2, 0.14, 0.04]} />
        <meshStandardMaterial
          color="#78c7ff"
          emissive="#78c7ff"
          emissiveIntensity={0.65}
          roughness={0.68}
        />
      </mesh>
      <mesh position={[1.95, 7.28, -0.078]}>
        <planeGeometry args={[8.72, 5.86]} />
        <meshBasicMaterial
          map={textTexture ?? undefined}
          color={textTexture ? "#ffffff" : "#0d2034"}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
});

function SkyWeatherSystem({
  lowPerf = false,
}: {
  lowPerf?: boolean;
}) {
  const { scene } = useThree();
  const skyGroupRef = useRef<THREE.Group>(null);
  const fogRef = useRef<THREE.Fog>(null);
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const moonLightRef = useRef<THREE.DirectionalLight>(null);
  const fillLightRef = useRef<THREE.PointLight>(null);
  const sunOrbRef = useRef<THREE.Mesh>(null);
  const moonOrbRef = useRef<THREE.Mesh>(null);
  const starsGroupRef = useRef<THREE.Group>(null);
  const rainRef = useRef<THREE.Points>(null);
  const rainMaterialRef = useRef<THREE.PointsMaterial>(null);
  const cloudsRef = useRef<THREE.Group>(null);
  const starsOpacityRef = useRef(-1);
  const cloudTickRef = useRef(0);
  const rainTickRef = useRef(0);
  const weatherTickRef = useRef(0);

  const dayColor = useMemo(() => new THREE.Color("#95ceff"), []);
  const duskColor = useMemo(() => new THREE.Color("#6fa7ea"), []);
  const nightColor = useMemo(() => new THREE.Color("#020812"), []);
  const fogNightColor = useMemo(() => new THREE.Color("#060b16"), []);
  const tempColor = useMemo(() => new THREE.Color(), []);

  const rainCount = lowPerf ? 260 : 900;
  const rainPositions = useMemo(() => {
    const arr = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i += 1) {
      const n = i * 3;
      arr[n] = (Math.random() - 0.5) * GROUND_SIZE * 1.2;
      arr[n + 1] = 12 + Math.random() * 150;
      arr[n + 2] = (Math.random() - 0.5) * GROUND_SIZE * 1.2;
    }
    return arr;
  }, []);
  const rainVelocities = useMemo(() => {
    const arr = new Float32Array(rainCount);
    for (let i = 0; i < rainCount; i += 1) {
      arr[i] = 0.7 + Math.random() * 0.75;
    }
    return arr;
  }, []);
  const cloudSeeds = useMemo(
    () =>
      Array.from({ length: lowPerf ? 6 : 14 }).map((_, index, arr) => {
        const angle = (index / arr.length) * Math.PI * 2;
        const radius = 90 + (index % 6) * 30 + Math.random() * 16;
        return {
          x: Math.cos(angle) * radius,
          y: 48 + (index % 5) * 5 + Math.random() * 7,
          z: Math.sin(angle) * radius,
          sx: 12 + Math.random() * 16,
          sy: 3 + Math.random() * 2.2,
          sz: 8 + Math.random() * 10,
          driftX: 0.8 + Math.random() * 1.3,
          driftZ: (Math.random() - 0.5) * 0.55,
        };
      }),
    [lowPerf],
  );

  useFrame(({ clock }, delta) => {
    weatherTickRef.current += delta;
    const weatherStep = lowPerf ? 1 / 22 : 1 / 34;
    if (weatherTickRef.current < weatherStep) {
      return;
    }
    const tickDelta = weatherTickRef.current;
    weatherTickRef.current = 0;
    const elapsed = clock.getElapsedTime();
    const cycleSeconds = 210;
    const phase = (elapsed % cycleSeconds) / cycleSeconds;
    const sunAngle = phase * Math.PI * 2 - Math.PI / 2;
    const sunHeight = Math.sin(sunAngle);
    const daylight = THREE.MathUtils.clamp((sunHeight + 0.13) / 1.12, 0, 1);
    const night = 1 - daylight;
    const deepNight = THREE.MathUtils.clamp((night - 0.34) / 0.66, 0, 1);
    const twilight = THREE.MathUtils.clamp(
      1 - Math.abs(sunHeight) * 1.45,
      0,
      1,
    );
    const weatherWave =
      (Math.sin(elapsed * 0.11) + Math.sin(elapsed * 0.041 + 1.6) + 2) / 4;
    const rainLevel = THREE.MathUtils.clamp((weatherWave - 0.62) / 0.38, 0, 1);

    tempColor
      .copy(nightColor)
      .lerp(duskColor, twilight * 0.22)
      .lerp(dayColor, daylight);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(tempColor);
    } else {
      scene.background = tempColor.clone();
    }
    if (fogRef.current) {
      fogRef.current.color
        .copy(tempColor)
        .lerp(fogNightColor, 0.35 + night * 0.25);
      fogRef.current.near = 120;
      fogRef.current.far = 520 + daylight * 150;
    }
    if (skyGroupRef.current) {
      skyGroupRef.current.visible = daylight > 0.34;
    }

    const sunX = Math.cos(sunAngle) * 180;
    const sunY = 42 + sunHeight * 120;
    const sunZ = Math.sin(sunAngle) * 120;
    const moonX = -sunX * 0.92;
    const moonY = 40 - sunHeight * 95;
    const moonZ = -sunZ * 0.92;

    if (ambientRef.current) {
      ambientRef.current.intensity =
        0.17 + daylight * 0.56 + deepNight * 0.18 + rainLevel * 0.03;
      ambientRef.current.color.set(daylight > 0.35 ? "#e4f2ff" : "#c5d8ef");
    }
    if (sunLightRef.current) {
      sunLightRef.current.position.set(sunX, sunY, sunZ);
      sunLightRef.current.intensity = 0.16 + daylight * 1.35;
      sunLightRef.current.color.set(daylight > 0.2 ? "#fff8ee" : "#9ab9dc");
    }
    if (moonLightRef.current) {
      moonLightRef.current.position.set(moonX, moonY, moonZ);
      moonLightRef.current.intensity = 0.2 + deepNight * 1.28;
      moonLightRef.current.color.set("#f3f7ff");
    }
    if (fillLightRef.current) {
      fillLightRef.current.intensity =
        0.24 + deepNight * 0.5 + rainLevel * 0.08;
      fillLightRef.current.color.set("#dce9ff");
      fillLightRef.current.position.set(
        -sunX * 0.45,
        26 + night * 10,
        -sunZ * 0.45,
      );
    }

    if (sunOrbRef.current) {
      sunOrbRef.current.position.set(sunX * 0.95, sunY * 0.95, sunZ * 0.95);
      const mat = sunOrbRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.clamp(daylight * 1.1, 0.08, 1);
    }
    if (moonOrbRef.current) {
      moonOrbRef.current.position.set(moonX * 0.95, moonY * 0.95, moonZ * 0.95);
      const mat = moonOrbRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.clamp(0.08 + deepNight * 1.2, 0.08, 1);
    }

    if (starsGroupRef.current) {
      const starsStrength = THREE.MathUtils.clamp((night - 0.12) / 0.58, 0, 1);
      starsGroupRef.current.visible = starsStrength > 0.02;
      if (starsStrength > 0.02) {
        starsGroupRef.current.rotation.y += tickDelta * (lowPerf ? 0.0022 : 0.004);
        if (Math.abs(starsStrength - starsOpacityRef.current) > 0.035) {
          starsOpacityRef.current = starsStrength;
          starsGroupRef.current.traverse((obj) => {
            const material = (obj as { material?: THREE.Material }).material as
              | (THREE.Material & {
                  opacity?: number;
                  transparent?: boolean;
                  fog?: boolean;
                  toneMapped?: boolean;
                })
              | undefined;
            if (!material) {
              return;
            }
            material.fog = false;
            material.toneMapped = false;
            if (typeof material.opacity === "number") {
              material.transparent = true;
              material.opacity = THREE.MathUtils.clamp(
                0.12 + starsStrength * 1.08,
                0,
                1,
              );
            }
          });
        }
      }
    }

    if (cloudsRef.current) {
      cloudTickRef.current += tickDelta;
      const cloudStep = lowPerf ? 1 / 20 : 1 / 36;
      if (cloudTickRef.current >= cloudStep) {
        const cloudDelta = cloudTickRef.current;
        cloudTickRef.current = 0;
        const cloudOpacity = 0.02 + daylight * 0.18 + rainLevel * 0.18;
        cloudsRef.current.children.forEach((obj, idx) => {
          obj.position.x += cloudDelta * cloudSeeds[idx].driftX;
          obj.position.z += cloudDelta * cloudSeeds[idx].driftZ;
          const lim = GROUND_SIZE * 0.68;
          if (obj.position.x > lim) obj.position.x = -lim;
          if (obj.position.x < -lim) obj.position.x = lim;
          if (obj.position.z > lim) obj.position.z = -lim;
          if (obj.position.z < -lim) obj.position.z = lim;
          const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
          mat.opacity = cloudOpacity;
          mat.color.set(daylight > 0.35 ? "#f6f9ff" : "#9bb2cb");
          mat.emissive.set("#2a3d52");
          mat.emissiveIntensity = night * 0.14;
        });
      }
      cloudsRef.current.visible = daylight > 0.35 || rainLevel > 0.28;
    }

    if (rainRef.current && rainMaterialRef.current) {
      rainMaterialRef.current.opacity =
        rainLevel > 0.02 ? 0.08 + rainLevel * 0.46 : 0;
      rainMaterialRef.current.size = 0.06 + rainLevel * 0.06;
      rainRef.current.visible = rainLevel > 0.02;
      if (rainLevel > 0.02) {
        rainTickRef.current += tickDelta;
        const rainStep = lowPerf ? 1 / 18 : 1 / 32;
        if (rainTickRef.current >= rainStep) {
          const rainDelta = rainTickRef.current;
          rainTickRef.current = 0;
          const positions = rainRef.current.geometry.attributes.position
            .array as Float32Array;
          for (let i = 0; i < rainCount; i += 1) {
            const n = i * 3;
            positions[n + 1] -=
              rainDelta *
              (18 + rainVelocities[i] * 28) *
              (0.45 + rainLevel * 0.85);
            positions[n] +=
              rainDelta * (Math.sin(elapsed * 0.6 + i * 0.13) * 0.45);
            if (positions[n + 1] < 0.4) {
              positions[n + 1] = 72 + Math.random() * 90;
              positions[n] = (Math.random() - 0.5) * GROUND_SIZE * 1.2;
              positions[n + 2] = (Math.random() - 0.5) * GROUND_SIZE * 1.2;
            }
          }
          rainRef.current.geometry.attributes.position.needsUpdate = true;
        }
      } else {
        rainTickRef.current = 0;
      }
    }
  });

  return (
    <>
      <color attach="background" args={["#040913"]} />
      <fog ref={fogRef} attach="fog" args={["#040913", 120, 560]} />
      <group ref={skyGroupRef}>
        <Sky
          distance={980}
          sunPosition={[80, 70, 30]}
          inclination={0.56}
          azimuth={0.22}
          turbidity={8}
          rayleigh={1.15}
        />
      </group>
      <ambientLight ref={ambientRef} intensity={0.6} />
      <directionalLight
        ref={sunLightRef}
        position={[80, 80, 10]}
        intensity={1.2}
      />
      <directionalLight
        ref={moonLightRef}
        position={[-80, 46, -30]}
        intensity={0.28}
        color="#87a9d8"
      />
      <pointLight
        ref={fillLightRef}
        position={[-34, 22, -20]}
        intensity={0.6}
        color="#8bc4ff"
      />

      <mesh ref={sunOrbRef}>
        <sphereGeometry args={[7.5, 18, 18]} />
        <meshBasicMaterial
          color="#ffd9a1"
          transparent
          opacity={1}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={moonOrbRef}>
        <sphereGeometry args={[6.2, 18, 18]} />
        <meshBasicMaterial
          color="#f4f8ff"
          transparent
          opacity={0.75}
          toneMapped={false}
        />
      </mesh>

      <group ref={starsGroupRef}>
        <Stars
          radius={860}
          depth={320}
          count={lowPerf ? 900 : 2600}
          factor={lowPerf ? 1.65 : 3}
          saturation={0}
          fade={false}
        />
        <Stars
          radius={600}
          depth={180}
          count={lowPerf ? 420 : 1200}
          factor={lowPerf ? 1.3 : 2.45}
          saturation={0.16}
          speed={0.55}
          fade={false}
        />
      </group>

      <group ref={cloudsRef}>
        {cloudSeeds.map((cloud, index) => (
          <mesh
            key={`cloud-${index}`}
            position={[cloud.x, cloud.y, cloud.z]}
            scale={[cloud.sx, cloud.sy, cloud.sz]}
          >
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial
              color="#f8fbff"
              transparent
              opacity={0.2}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>

      <points ref={rainRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[rainPositions, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          ref={rainMaterialRef}
          color="#9fd6ff"
          size={0.08}
          transparent
          opacity={0}
          depthWrite={false}
        />
      </points>
    </>
  );
}

const SatelliteBillboard = memo(function SatelliteBillboard({ item }: { item: SatelliteBillboardItem }) {
  const texture = useTexture(item.image);
  texture.colorSpace = THREE.SRGBColorSpace;
  const textTexture = useMemo(
    () => createBillboardTextTexture(item.heading, item.description),
    [item.heading, item.description],
  );
  const groupRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  const pulseSeed = useMemo(
    () => hashOffset(item.key) * Math.PI * 2,
    [item.key],
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (groupRef.current) {
      groupRef.current.position.y =
        item.baseY + Math.sin(t * 0.8 + pulseSeed) * 1.4;
      groupRef.current.rotation.y =
        item.rotation[1] + Math.sin(t * 0.38 + pulseSeed * 0.7) * 0.04;
    }
    if (glowRef.current) {
      const wave = (Math.sin(t * 2.6 + pulseSeed) + 1) / 2;
      const material = glowRef.current.material as THREE.MeshBasicMaterial;
      material.opacity = 0.12 + wave * 0.22;
    }
  });

  return (
    <group
      ref={groupRef}
      position={item.position}
      rotation={item.rotation}
      scale={[item.scale, item.scale, item.scale]}
      onClick={(event) => {
        event.stopPropagation();
        if (typeof window !== "undefined") {
          window.open(PLAY_STORE_URL, "_blank", "noopener,noreferrer");
        }
      }}
    >
      <mesh position={[0, 4.6, -0.36]}>
        <boxGeometry args={[11.2, 7.3, 0.5]} />
        <meshStandardMaterial
          color="#0f1622"
          roughness={0.5}
          metalness={0.34}
        />
      </mesh>
      <mesh position={[0, 4.6, -0.31]}>
        <boxGeometry args={[11.45, 7.55, 0.08]} />
        <meshStandardMaterial
          color="#7ad3ff"
          emissive="#7ad3ff"
          emissiveIntensity={0.56}
          roughness={0.72}
        />
      </mesh>

      <mesh position={[-3.6, 4.6, -0.11]}>
        <planeGeometry args={[2.95, 6.25]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <mesh position={[1.65, 4.6, -0.112]}>
        <planeGeometry args={[7.2, 6.25]} />
        <meshStandardMaterial
          color="#101e30"
          emissive="#1b3e62"
          emissiveIntensity={0.36}
          roughness={0.48}
        />
      </mesh>
      <mesh position={[1.65, 4.56, -0.1]}>
        <planeGeometry args={[6.78, 4.76]} />
        <meshBasicMaterial
          map={textTexture ?? undefined}
          color={textTexture ? "#ffffff" : "#0d2034"}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={glowRef} position={[1.65, 4.56, -0.098]}>
        <planeGeometry args={[6.96, 4.96]} />
        <meshBasicMaterial
          color="#61ccff"
          transparent
          opacity={0.2}
          depthWrite={false}
          toneMapped={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      <mesh position={[0, 1.2, -0.6]}>
        <cylinderGeometry args={[0.18, 0.24, 2.35, 10]} />
        <meshStandardMaterial
          color="#5f6d7e"
          metalness={0.36}
          roughness={0.46}
        />
      </mesh>
      <mesh position={[0, 0.05, -0.62]}>
        <cylinderGeometry args={[0.95, 1.2, 0.4, 18]} />
        <meshStandardMaterial
          color="#2a3d53"
          emissive="#4aaef5"
          emissiveIntensity={0.48}
          roughness={0.52}
        />
      </mesh>
      <mesh position={[0, -0.08, -0.62]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.75, 1.42, 42]} />
        <meshBasicMaterial color="#74d3ff" transparent opacity={0.34} />
      </mesh>
    </group>
  );
});

function SelectedBuildingSpotlight({
  target,
}: {
  target: { x: number; y: number; z: number } | null;
}) {
  const lightRef = useRef<THREE.SpotLight>(null);
  const lightTargetRef = useRef<THREE.Object3D>(null);
  const sourceOrbRef = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const sourcePos = useMemo(() => new THREE.Vector3(), []);
  const targetPos = useMemo(() => new THREE.Vector3(), []);
  const direction = useMemo(() => new THREE.Vector3(), []);
  const beamMid = useMemo(() => new THREE.Vector3(), []);
  const beamQuaternion = useMemo(() => new THREE.Quaternion(), []);
  const beamAxis = useMemo(() => new THREE.Vector3(0, 1, 0), []);

  useEffect(() => {
    if (!lightRef.current || !lightTargetRef.current) {
      return;
    }
    lightRef.current.target = lightTargetRef.current;
  }, []);

  useFrame(({ clock }) => {
    if (!lightRef.current || !lightTargetRef.current || !sourceOrbRef.current || !beamRef.current) {
      return;
    }

    if (!target) {
      lightRef.current.visible = false;
      sourceOrbRef.current.visible = false;
      beamRef.current.visible = false;
      return;
    }

    const elapsed = clock.getElapsedTime();
    const orbitRadius = 7.5;
    const sourceY = SKY_SPAWN_CENTER_Y + 16 + Math.sin(elapsed * 0.9) * 1.8;
    sourcePos.set(
      target.x + Math.cos(elapsed * 0.52) * orbitRadius,
      sourceY,
      target.z + Math.sin(elapsed * 0.52) * orbitRadius,
    );
    targetPos.set(target.x, Math.max(1.3, target.y), target.z);

    lightTargetRef.current.position.copy(targetPos);
    lightRef.current.visible = true;
    lightRef.current.position.copy(sourcePos);
    lightRef.current.intensity = 3 + Math.sin(elapsed * 2.4) * 0.25;
    lightRef.current.distance = 360;
    lightRef.current.angle = 0.2;
    lightRef.current.penumbra = 0.58;
    lightRef.current.decay = 1.2;
    lightRef.current.target.updateMatrixWorld();

    sourceOrbRef.current.visible = true;
    sourceOrbRef.current.position.copy(sourcePos);

    direction.subVectors(targetPos, sourcePos);
    const beamLength = Math.max(0.001, direction.length());
    beamMid.copy(sourcePos).addScaledVector(direction, 0.5);
    // Cone tip should stay in the sky and spread toward the building.
    direction.multiplyScalar(-1).normalize();
    beamQuaternion.setFromUnitVectors(beamAxis, direction);

    beamRef.current.visible = true;
    beamRef.current.position.copy(beamMid);
    beamRef.current.quaternion.copy(beamQuaternion);
    beamRef.current.scale.set(2.3, beamLength, 2.3);
    (beamRef.current.material as THREE.MeshBasicMaterial).opacity =
      0.09 + ((Math.sin(elapsed * 4.2) + 1) / 2) * 0.06;
  });

  return (
    <>
      <object3D ref={lightTargetRef} />
      <spotLight
        ref={lightRef}
        position={[0, SKY_SPAWN_CENTER_Y + 16, 0]}
        intensity={3}
        distance={360}
        angle={0.2}
        penumbra={0.58}
        decay={1.2}
        color="#bce7ff"
      />
      <mesh ref={sourceOrbRef} position={[0, SKY_SPAWN_CENTER_Y + 16, 0]}>
        <sphereGeometry args={[1.35, 18, 18]} />
        <meshBasicMaterial color="#8dd6ff" toneMapped={false} />
      </mesh>
      <mesh ref={beamRef} position={[0, SKY_SPAWN_CENTER_Y / 2, 0]}>
        <coneGeometry args={[1, 1, 24, 1, true]} />
        <meshBasicMaterial
          color="#83d4ff"
          transparent
          opacity={0.12}
          depthWrite={false}
          toneMapped={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
        />
      </mesh>
    </>
  );
}

export function CityLandCanvas({
  buildings,
  anchorUsername,
  spawnFromGlobe,
  selectedUsername,
  onSelect,
  walkMode,
  flyMode,
  avatarType,
  spawnCycle,
  onAvatarMove,
}: CityLandCanvasProps) {
  const [interactionCenter, setInteractionCenter] = useState<{
    x: number;
    z: number;
  } | null>(null);
  const boundaryBillboards = useMemo(() => createBoundaryBillboards(), []);
  const satelliteBillboards = useMemo(() => createSatelliteBillboards(), []);
  const streamMode = buildings.length > 130;
  const lowPerfMode = buildings.length > 160;
  const maxVisibleBuildings = lowPerfMode
    ? 180
    : streamMode
      ? 220
      : 260;
  const fullDetailCount = lowPerfMode
    ? 44
    : streamMode
      ? 62
      : 90;
  const roadOffsets = useMemo(() => {
    const lanes = lowPerfMode ? 19 : streamMode ? 27 : 33;
    const span = 512;
    const step = span / (lanes - 1);
    return Array.from({ length: lanes }, (_, index) => -span / 2 + index * step);
  }, [lowPerfMode, streamMode]);
  const visibleBoundaryBillboards = useMemo(
    () =>
      lowPerfMode
        ? boundaryBillboards.filter((_, index) => index % 3 === 0)
        : streamMode
          ? boundaryBillboards.filter((_, index) => index % 2 === 0)
          : boundaryBillboards,
    [boundaryBillboards, lowPerfMode, streamMode],
  );
  const visibleSatelliteBillboards = useMemo(() => {
    if (lowPerfMode || streamMode) {
      const target = 10;
      return pickDistributedItems(satelliteBillboards, target);
    }
    return satelliteBillboards;
  }, [lowPerfMode, streamMode, satelliteBillboards]);

  useEffect(() => {
    if (!walkMode) {
      setInteractionCenter(null);
    }
  }, [walkMode]);

  const onAvatarMoveTracked = useCallback(
    (x: number, z: number) => {
      if (walkMode) {
        setInteractionCenter((prev) => {
          if (prev && Math.abs(prev.x - x) < 1 && Math.abs(prev.z - z) < 1) {
            return prev;
          }
          return { x, z };
        });
      }
      onAvatarMove?.(x, z);
    },
    [onAvatarMove, walkMode],
  );

  const selectedSpotTarget = useMemo(() => {
    if (!selectedUsername) {
      return null;
    }
    const selected = buildings.find((item) => item.username === selectedUsername);
    if (!selected) {
      return null;
    }
    const geometry = towerGeometry(selected, false);
    return {
      x: selected.cityX,
      y: geometry.podiumHeight + geometry.coreHeight + 0.8,
      z: selected.cityZ,
    };
  }, [buildings, selectedUsername]);

  const layout = useMemo(() => {
    if (!buildings.length) {
      return {
        nearPlaced: [] as PositionedBuilding[],
        farPlaced: [] as PositionedBuilding[],
        spawnPoint: { x: 0, y: SKY_SPAWN_POINT_Y, z: 0 } as SpawnPoint,
        spawnToken: `sky-empty:${spawnCycle}`,
      };
    }

    const anchor =
      buildings.find((b) => b.username === anchorUsername) ?? buildings[0];
    const interactionOrigin =
      walkMode && interactionCenter
        ? interactionCenter
        : { x: anchor.cityX, z: anchor.cityZ };
    const anchorGeo = towerGeometry(anchor, false);
    const placed = buildings
      .map((building) => ({
        x: building.cityX,
        z: building.cityZ,
        building,
        isCentral: false,
      }))
      .filter(
        (item) =>
          Math.abs(item.x) < CITY_BOUNDS - 6 &&
          Math.abs(item.z) < CITY_BOUNDS - 6
      )
      .sort((a, b) => {
        const aDist =
          (a.x - interactionOrigin.x) ** 2 + (a.z - interactionOrigin.z) ** 2;
        const bDist =
          (b.x - interactionOrigin.x) ** 2 + (b.z - interactionOrigin.z) ** 2;
        return aDist - bDist;
      })
      .slice(0, maxVisibleBuildings);
    const nearPlaced = placed.slice(0, fullDetailCount);
    const nearSet = new Set(nearPlaced.map((item) => item.building.username));
    const selected = selectedUsername
      ? placed.find((item) => item.building.username === selectedUsername) ?? null
      : null;
    if (selected && !nearSet.has(selected.building.username)) {
      nearPlaced.push(selected);
      nearSet.add(selected.building.username);
    }
    const farPlaced = placed.filter((item) => !nearSet.has(item.building.username));

    return {
      nearPlaced,
      farPlaced,
      spawnPoint: (spawnFromGlobe
        ? {
            x: 0,
            y: SKY_SPAWN_POINT_Y,
            z: 0,
          }
        : {
            x: anchor.cityX + anchorGeo.towerWidth * 0.64 + 1.1,
            y: anchorGeo.podiumHeight + anchorGeo.coreHeight + 1.25,
            z: anchor.cityZ,
          }) as SpawnPoint,
      spawnToken: spawnFromGlobe
        ? `sky:${anchor.username}:${spawnCycle}`
        : `anchor:${anchor.username}:${anchor.cityX}:${anchor.cityZ}:${spawnCycle}`,
    };
  }, [
    anchorUsername,
    buildings,
    fullDetailCount,
    interactionCenter,
    maxVisibleBuildings,
    selectedUsername,
    spawnFromGlobe,
    spawnCycle,
    walkMode,
  ]);

  return (
    <Canvas
      dpr={lowPerfMode ? [0.62, 0.95] : streamMode ? [0.85, 1.3] : [1, 1.6]}
      gl={{ powerPreference: "high-performance", antialias: !lowPerfMode }}
      performance={{ min: lowPerfMode ? 0.45 : streamMode ? 0.65 : 0.75 }}
      camera={
        walkMode
          ? { position: [0, 8.2, 20], fov: 73 }
          : { position: [0, 62, 104], fov: 50 }
      }
    >
      <SkyWeatherSystem lowPerf={lowPerfMode || streamMode} />
      <SkySpawnGlobe />
      <SelectedBuildingSpotlight target={selectedSpotTarget} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]}>
        <planeGeometry args={[GROUND_SIZE, GROUND_SIZE]} />
        <meshStandardMaterial
          color="#3a5a43"
          emissive="#223327"
          emissiveIntensity={0.08}
          roughness={0.95}
          metalness={0.03}
        />
      </mesh>
      <gridHelper
        args={[GROUND_SIZE, lowPerfMode ? 72 : 112, "#6e90a5", "#49614f"]}
        position={[0, 0.02, 0]}
      />

      {roadOffsets.map((offset) => {
        return (
          <group key={`road-${offset}`}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[offset, 0.025, 0]}>
              <planeGeometry args={[4.2, 520]} />
              <meshStandardMaterial
                color="#46566c"
                roughness={0.9}
                metalness={0.06}
              />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, offset]}>
              <planeGeometry args={[520, 4.2]} />
              <meshStandardMaterial
                color="#46566c"
                roughness={0.9}
                metalness={0.06}
              />
            </mesh>
          </group>
        );
      })}

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[8, 11, 72]} />
        <meshBasicMaterial color="#94ddff" transparent opacity={0.26} />
      </mesh>

      {visibleBoundaryBillboards.map((item) => (
        <BoundaryBillboard key={item.key} item={item} />
      ))}
      {visibleSatelliteBillboards.map((item) => (
        <SatelliteBillboard key={item.key} item={item} />
      ))}

      <FarBuildingsInstances items={layout.farPlaced} />
      {layout.nearPlaced.map((item) => (
        <CityBuilding
          key={item.building.username}
          data={item}
          selected={item.building.username === selectedUsername}
          onSelect={onSelect}
          lowPerf={lowPerfMode}
        />
      ))}

      <AvatarWalker
        enabled={walkMode}
        flyMode={flyMode}
        avatarType={avatarType}
        spawnPoint={layout.spawnPoint}
        spawnToken={layout.spawnToken}
        onMove={onAvatarMoveTracked}
      />

      {!walkMode ? (
        <OrbitControls
          enablePan
          enableRotate
          minDistance={28}
          maxDistance={360}
          maxPolarAngle={Math.PI / 2.05}
        />
      ) : null}
    </Canvas>
  );
}

export type { AvatarType };
