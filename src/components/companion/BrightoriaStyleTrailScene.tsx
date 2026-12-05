import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Lock, Sparkles } from 'lucide-react';
import { WorldLand } from '../../types/companion';

export interface IslandSceneItem {
  land: WorldLand;
  index: number;
  masteryPct: number;
  isLocked: boolean;
  shortTitle: string;
  shortSubtitle: string;
}

interface BrightoriaStyleTrailSceneProps {
  items: IslandSceneItem[];
  activeIndex: number;
  onSelectIsland: (index: number) => void;
  onEnterIsland?: (index: number) => void;
}

// 10-island elliptical ring formation with rich Z-depth so orbiting creates true 3D parallax
// Back row (indices 0..4, left to right) + Front row (indices 9..5, left to right, forming a loop/trail)
const ISLAND_POSITIONS: [number, number, number][] = [
  [-4.4, 1.35, -2.0],  // 0: Danau Tilawah (top-left back)
  [-2.2, 2.25, -2.5],  // 1: Bukit Ziadah
  [0.0, 1.55, -2.7],   // 2: Lembah Murojaah (top-center back)
  [2.2, 2.25, -2.5],   // 3: Gua Gema
  [4.4, 1.35, -2.0],   // 4: Desa Iqra (top-right back)
  [4.2, -1.05, 1.3],   // 5: Hutan Tajwid (front-right)
  [2.1, -2.05, 2.0],   // 6: Sungai Mushaf
  [0.0, -1.25, 2.3],   // 7: Kebun Bahasa (front-center)
  [-2.1, -2.05, 2.0],  // 8: Perpustakaan Hikmah
  [-4.2, -1.05, 1.3],  // 9: Tenda Kisah (front-left)
];

const BIOME_PALETTES: { grass: string; accent: string; prop: 'lake' | 'mountain' | 'moon' | 'cave' | 'village' | 'forest' | 'river' | 'garden' | 'library' | 'camp' }[] = [
  { grass: '#47b89c', accent: '#38bdf8', prop: 'lake' },
  { grass: '#72b857', accent: '#f59e0b', prop: 'mountain' },
  { grass: '#5da67a', accent: '#818cf8', prop: 'moon' },
  { grass: '#52b788', accent: '#2dd4bf', prop: 'cave' },
  { grass: '#65c16c', accent: '#38bdf8', prop: 'village' },
  { grass: '#4ead5b', accent: '#84cc16', prop: 'forest' },
  { grass: '#55b884', accent: '#60a5fa', prop: 'river' },
  { grass: '#67c46b', accent: '#34d399', prop: 'garden' },
  { grass: '#74b863', accent: '#fbbf24', prop: 'library' },
  { grass: '#69b56f', accent: '#fb7185', prop: 'camp' },
];

function makeRng(seed: number) {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/** Faceted floating island rock base (grass top -> warm soil -> dark rock underside). */
function buildRockGeometry(seed: number, grassHex: string): THREE.BufferGeometry {
  const points: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.34),
    new THREE.Vector2(0.66, 0.3),
    new THREE.Vector2(0.92, 0.17),
    new THREE.Vector2(0.98, 0.02),
    new THREE.Vector2(0.8, -0.22),
    new THREE.Vector2(0.54, -0.54),
    new THREE.Vector2(0.29, -0.88),
    new THREE.Vector2(0.09, -1.18),
    new THREE.Vector2(0.001, -1.32),
  ];
  const geo = new THREE.LatheGeometry(points, 14);
  const pos = geo.attributes.position;
  const colors: number[] = [];
  const grass = new THREE.Color(grassHex);
  const soil = new THREE.Color('#9c6b43');
  const rock = new THREE.Color('#4a3b33');
  const rand = makeRng(seed + 11);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const horizontal = Math.sqrt(x * x + z * z);

    if (horizontal > 0.02 && y > -1.25) {
      const wobble = 1 + (rand() - 0.5) * 0.15;
      pos.setX(i, x * wobble);
      pos.setZ(i, z * wobble);
      pos.setY(i, y + (rand() - 0.5) * 0.045);
    }

    const t = THREE.MathUtils.clamp((y + 1.32) / 1.66, 0, 1);
    const c =
      t > 0.77
        ? grass.clone()
        : t > 0.44
          ? soil.clone().lerp(grass, (t - 0.44) / 0.33)
          : rock.clone().lerp(soil, t / 0.44);
    colors.push(c.r, c.g, c.b);
  }

  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Vertex-colored sunrise/sunset SkyDome matching Brightoria's warm-to-indigo sky. */
function buildSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(52, 28, 18);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const top = new THREE.Color('#5b7fc4');
  const mid = new THREE.Color('#f0b8d9');
  const horizon = new THREE.Color('#ffd9a0');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp((y + 12) / 50, 0, 1);
    if (t < 0.42) {
      tmp.copy(horizon).lerp(mid, t / 0.42);
    } else {
      tmp.copy(mid).lerp(top, (t - 0.42) / 0.58);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

/** Add biome landmarks + stylized trees + waterfall ribbon on top of an island. */
function populateIslandProps(
  parent: THREE.Group,
  seed: number,
  palette: (typeof BIOME_PALETTES)[number],
  isLocked: boolean
) {
  const rand = makeRng(seed + 41);

  const addTree = (x: number, z: number, s: number, leafColor = '#3f9f57') => {
    const g = new THREE.Group();
    g.position.set(x, 0.3, z);
    g.scale.setScalar(s);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.05, 0.24, 6),
      new THREE.MeshStandardMaterial({ color: '#7c4f2b', roughness: 0.9 })
    );
    trunk.position.y = 0.12;
    const crown1 = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.28, 7),
      new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.85, flatShading: true })
    );
    crown1.position.y = 0.3;
    const crown2 = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 0.22, 7),
      new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.85, flatShading: true })
    );
    crown2.position.y = 0.44;
    g.add(trunk, crown1, crown2);
    parent.add(g);
  };

  // Cascading miniature waterfall on most islands (signature Brightoria look)
  if (seed % 2 === 0 || palette.prop === 'lake' || palette.prop === 'river') {
    const wf = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.95, 0.08),
      new THREE.MeshStandardMaterial({
        color: '#7dd3fc',
        emissive: '#38bdf8',
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.85,
        roughness: 0.2,
      })
    );
    wf.position.set(0.28, -0.22, 0.72);
    wf.rotation.x = 0.14;
    parent.add(wf);
  }

  // Center landmark per biome
  const centerGroup = new THREE.Group();
  centerGroup.position.set(0, 0.31, 0);

  if (palette.prop === 'village' || palette.prop === 'library') {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.26, 0.38),
      new THREE.MeshStandardMaterial({ color: '#fff8ea', roughness: 0.75 })
    );
    base.position.y = 0.13;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: palette.accent, roughness: 0.35, metalness: 0.2 })
    );
    dome.position.y = 0.26;
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(0.03, 0.14, 6),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.4, roughness: 0.3 })
    );
    spire.position.y = 0.45;
    centerGroup.add(base, dome, spire);
  } else if (palette.prop === 'mountain' || palette.prop === 'cave') {
    const peak = new THREE.Mesh(
      new THREE.ConeGeometry(0.34, 0.56, 6),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85, flatShading: true })
    );
    peak.position.y = 0.26;
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.2, 6),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6, flatShading: true })
    );
    cap.position.y = 0.46;
    centerGroup.add(peak, cap);
  } else if (palette.prop === 'camp') {
    const tent = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.42, 4),
      new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.7, flatShading: true })
    );
    tent.rotation.y = Math.PI / 4;
    tent.position.y = 0.21;
    centerGroup.add(tent);
  } else if (palette.prop === 'moon') {
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.15, 0.42, 8),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.6 })
    );
    tower.position.y = 0.21;
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.13, 0),
      new THREE.MeshStandardMaterial({
        color: '#a5b4fc',
        emissive: '#818cf8',
        emissiveIntensity: 0.6,
        roughness: 0.2,
      })
    );
    orb.position.y = 0.52;
    centerGroup.add(tower, orb);
  } else {
    // Pavilion / pool / garden gazebo
    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.04, 14),
      new THREE.MeshStandardMaterial({
        color: palette.accent,
        emissive: palette.accent,
        emissiveIntensity: 0.2,
        roughness: 0.2,
      })
    );
    pool.position.y = 0.02;
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.04, 8, 14, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#fffbeb', roughness: 0.5 })
    );
    arch.position.set(0, 0.16, -0.08);
    centerGroup.add(pool, arch);
  }

  // Flag pole on island top (adds playful Brightoria landmark silhouette)
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.52, 6),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 })
  );
  pole.position.set(-0.32, 0.26, -0.22);
  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.12, 0.02),
    new THREE.MeshStandardMaterial({
      color: isLocked ? '#94a3b8' : palette.accent,
      emissive: isLocked ? '#000000' : palette.accent,
      emissiveIntensity: 0.25,
      roughness: 0.5,
    })
  );
  flag.position.set(-0.22, 0.45, -0.22);
  centerGroup.add(pole, flag);

  parent.add(centerGroup);

  // 3-4 trees around the rim
  const treeAngles = [0.6, 2.1, 3.8, 5.2];
  for (let i = 0; i < treeAngles.length; i++) {
    const a = treeAngles[i] + (rand() - 0.5) * 0.4;
    const r = 0.46 + rand() * 0.16;
    addTree(Math.cos(a) * r, Math.sin(a) * r, 0.65 + rand() * 0.35);
  }
}

function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export const BrightoriaStyleTrailScene: React.FC<BrightoriaStyleTrailSceneProps> = ({
  items,
  activeIndex,
  onSelectIsland,
  onEnterIsland,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIdxRef = useRef(activeIndex);
  const onSelectRef = useRef(onSelectIsland);
  const [webglSupported] = useState(() => isWebGLAvailable());
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    activeIdxRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    onSelectRef.current = onSelectIsland;
  }, [onSelectIsland]);

  useEffect(() => {
    if (!webglSupported) return;
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 400);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(width < 640 ? 48 : 42, width / height, 0.1, 120);

    // Lighting: warm golden sun + soft sky fill
    const hemi = new THREE.HemisphereLight('#fff5e6', '#7c6f9f', 1.15);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff1d0', 1.65);
    sun.position.set(-10, 12, 8);
    scene.add(sun);
    const rim = new THREE.DirectionalLight('#93c5fd', 0.55);
    rim.position.set(10, 4, -8);
    scene.add(rim);

    // SkyDome
    const sky = buildSkyDome();
    scene.add(sky);

    // Sun glow disc in upper-left sky
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 24),
      new THREE.MeshBasicMaterial({
        color: '#fff7d6',
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    sunDisc.position.set(-14, 10, -24);
    scene.add(sunDisc);

    // Soft puffy background clouds
    const cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.95,
      transparent: true,
      opacity: 0.85,
    });
    const cloudCoords: [number, number, number, number][] = [
      [-8, 3.8, -9, 1.4],
      [7.5, 4.2, -10, 1.3],
      [-7.2, -3.2, -4, 1.6],
      [7.8, -2.8, -5, 1.5],
      [0, -4.6, -7, 2.0],
    ];
    cloudCoords.forEach(([cx, cy, cz, sc]) => {
      const puff = new THREE.Group();
      puff.position.set(cx, cy, cz);
      puff.scale.setScalar(sc);
      const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), cloudMat);
      const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 10, 8), cloudMat);
      c2.position.set(-0.75, -0.14, 0.1);
      const c3 = new THREE.Mesh(new THREE.SphereGeometry(0.72, 10, 8), cloudMat);
      c3.position.set(0.78, -0.1, 0.05);
      puff.add(c1, c2, c3);
      cloudGroup.add(puff);
    });
    scene.add(cloudGroup);

    // Build 10 floating islands
    const islandGroups: THREE.Group[] = [];
    const hitMeshes: THREE.Mesh[] = [];

    items.forEach((item, idx) => {
      const pos = ISLAND_POSITIONS[idx] || [0, 0, 0];
      const palette = BIOME_PALETTES[idx % BIOME_PALETTES.length];
      const group = new THREE.Group();
      group.position.set(pos[0], pos[1], pos[2]);

      const rockGeo = buildRockGeometry(idx + 1, palette.grass);
      const rockMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.85,
        flatShading: true,
      });
      const rock = new THREE.Mesh(rockGeo, rockMat);
      group.add(rock);

      populateIslandProps(group, idx + 1, palette, item.isLocked);

      // Invisible generous hit-sphere for easy mobile/desktop tapping
      const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(1.18, 10, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.userData = { islandIndex: idx };
      group.add(hitMesh);
      hitMeshes.push(hitMesh);

      scene.add(group);
      islandGroups.push(group);
    });

    // Selection marker: bouncing pointer arrow + glowing ring around active island
    const markerGroup = new THREE.Group();
    const pointerMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 4), pointerMat);
    cone.rotation.z = Math.PI;
    cone.position.y = 1.45;
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), pointerMat);
    diamond.position.y = 1.82;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.06, 1.18, 32),
      new THREE.MeshBasicMaterial({
        color: '#fef08a',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.24;
    markerGroup.add(cone, diamond, ring);
    scene.add(markerGroup);

    // Flowing dotted trails (InstancedMesh) connecting islands 0 -> 1 -> ... -> 9
    const dotsPerSegment = 11;
    const totalDots = Math.max(1, (items.length - 1) * dotsPerSegment);
    const curves: THREE.QuadraticBezierCurve3[] = [];
    for (let i = 0; i < items.length - 1; i++) {
      const a = new THREE.Vector3(...(ISLAND_POSITIONS[i] || [0, 0, 0]));
      const b = new THREE.Vector3(...(ISLAND_POSITIONS[i + 1] || [0, 0, 0]));
      const mid = a.clone().add(b).multiplyScalar(0.5);
      mid.y += 0.45;
      curves.push(new THREE.QuadraticBezierCurve3(a, mid, b));
    }

    const dotGeo = new THREE.SphereGeometry(0.075, 8, 8);
    const dotMat = new THREE.MeshBasicMaterial({
      color: '#fffbeb',
      transparent: true,
      opacity: 0.92,
    });
    const pathDots = new THREE.InstancedMesh(dotGeo, dotMat, totalDots);
    scene.add(pathDots);

    // Orbit state (drag to rotate, wheel/pinch to zoom)
    let azimuth = 0;
    let polar = 0.28;
    let distance = width < 640 ? 18.8 : 12.2;
    let targetAzimuth = 0;
    let targetPolar = 0.28;
    let targetDistance = distance;

    let isDragging = false;
    let dragDist = 0;
    let prevX = 0;
    let prevY = 0;
    let pinchDist = 0;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const pickIslandAt = (clientX: number, clientY: number): number | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData?.islandIndex;
        if (typeof idx === 'number') return idx;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragDist = 0;
      prevX = e.clientX;
      prevY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        dragDist += Math.hypot(dx, dy);
        prevX = e.clientX;
        prevY = e.clientY;
        targetAzimuth = THREE.MathUtils.clamp(targetAzimuth - dx * 0.0055, -0.75, 0.75);
        targetPolar = THREE.MathUtils.clamp(targetPolar + dy * 0.004, 0.08, 0.58);
      } else {
        const hit = pickIslandAt(e.clientX, e.clientY);
        setHoveredIdx(hit);
        renderer.domElement.style.cursor = hit !== null ? 'pointer' : 'grab';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isDragging && dragDist < 8) {
        const hit = pickIslandAt(e.clientX, e.clientY);
        if (hit !== null) {
          onSelectRef.current(hit);
        }
      }
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetDistance = THREE.MathUtils.clamp(targetDistance + e.deltaY * 0.01, 8.5, 19.5);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchDist = Math.hypot(dx, dy);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchDist > 0) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const nextDist = Math.hypot(dx, dy);
        const delta = pinchDist - nextDist;
        pinchDist = nextDist;
        targetDistance = THREE.MathUtils.clamp(targetDistance + delta * 0.03, 8.5, 19.5);
      }
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('touchstart', onTouchStart, { passive: true });
    dom.addEventListener('touchmove', onTouchMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 400);
      camera.fov = w < 640 ? 48 : 42;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Animation loop
    let rafId = 0;
    const clock = new THREE.Clock();
    const dummy = new THREE.Object3D();
    const projVec = new THREE.Vector3();
    const lookTarget = new THREE.Vector3(0, 0.15, 0);

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;

      const t = clock.getElapsedTime();
      azimuth += (targetAzimuth - azimuth) * 0.09;
      polar += (targetPolar - polar) * 0.09;
      distance += (targetDistance - distance) * 0.09;

      // Subtle camera focus shift toward active island
      const activePos = ISLAND_POSITIONS[activeIdxRef.current] || [0, 0, 0];
      lookTarget.x += (activePos[0] * 0.18 - lookTarget.x) * 0.05;
      lookTarget.y += (activePos[1] * 0.12 - lookTarget.y) * 0.05;

      camera.position.set(
        lookTarget.x + Math.sin(azimuth) * Math.cos(polar) * distance,
        lookTarget.y + Math.sin(polar) * distance + 0.6,
        Math.cos(azimuth) * Math.cos(polar) * distance
      );
      camera.lookAt(lookTarget);

      // Gentle island bobbing + active island scale highlight
      islandGroups.forEach((grp, idx) => {
        const basePos = ISLAND_POSITIONS[idx] || [0, 0, 0];
        const bob = Math.sin(t * 1.15 + idx * 0.85) * 0.09;
        grp.position.y = basePos[1] + bob;
        const targetScale = idx === activeIdxRef.current ? 1.15 : 1.0;
        grp.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);
      });

      // Update selection marker above active island
      const activeGroup = islandGroups[activeIdxRef.current];
      if (activeGroup) {
        markerGroup.position.copy(activeGroup.position);
        cone.position.y = 1.38 + Math.sin(t * 3.2) * 0.1;
        diamond.position.y = 1.74 + Math.sin(t * 3.2) * 0.1;
        diamond.rotation.y = t * 1.6;
        const ringPulse = 1 + Math.sin(t * 2.5) * 0.07;
        ring.scale.set(ringPulse, ringPulse, 1);
      }

      // Animate flowing dotted trail along Bezier curves
      let dotIdx = 0;
      curves.forEach((curve, cIdx) => {
        for (let j = 0; j < dotsPerSegment; j++) {
          const u = ((j / dotsPerSegment) + t * 0.14 + cIdx * 0.05) % 1;
          const pt = curve.getPoint(u);
          dummy.position.copy(pt);
          const edgeFade = Math.sin(u * Math.PI);
          const s = 0.55 + edgeFade * 0.7;
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          pathDots.setMatrixAt(dotIdx++, dummy.matrix);
        }
      });
      pathDots.instanceMatrix.needsUpdate = true;

      // Slowly drift clouds
      cloudGroup.children.forEach((cloud, idx) => {
        cloud.position.x += Math.sin(t * 0.25 + idx) * 0.0012;
      });

      renderer.render(scene, camera);

      // Project floating HTML label cards cleanly underneath each island
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      islandGroups.forEach((grp, idx) => {
        const el = labelRefs.current[idx];
        if (!el) return;
        projVec.set(grp.position.x, grp.position.y - 1.12, grp.position.z);
        projVec.project(camera);
        if (projVec.z > 1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }
        const x = (projVec.x * 0.5 + 0.5) * cw;
        const y = (-projVec.y * 0.5 + 0.5) * ch;
        const padX = cw < 640 ? 38 : 60;
        const clampedX = Math.max(padX, Math.min(cw - padX, x));
        const clampedY = Math.max(38, Math.min(ch - 32, y));
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -10%)`;
        el.style.zIndex = idx === activeIdxRef.current ? '30' : String(Math.round((1 - projVec.z) * 20));
      });
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('touchstart', onTouchStart);
      dom.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      if (dom.parentNode === container) {
        container.removeChild(dom);
      }
    };
  }, [items, webglSupported]);

  if (!webglSupported) {
    // Graceful Brightoria-style 2D Sunrise Sky Fallback when WebGL is unavailable
    return (
      <div className="relative w-full min-h-[420px] rounded-3xl overflow-hidden shadow-2xl border-2 border-white/60 bg-gradient-to-b from-[#5b7fc4] via-[#f0b8d9] to-[#ffd9a0] p-4 sm:p-6">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-8">
          {items.map((item) => {
            const isSelected = item.index === activeIndex;
            return (
              <button
                key={item.land.id}
                onClick={() => onSelectIsland(item.index)}
                className={`p-3 rounded-2xl border-2 text-center transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#7f1d1d] text-white border-[#fde047] shadow-lg scale-105'
                    : 'bg-[#fff8ea]/95 text-[#164C68] border-white/80 hover:scale-102'
                }`}
              >
                <div className="text-2xl mb-1">{item.land.icon}</div>
                <div className="text-[11px] font-black leading-tight">{item.shortTitle}</div>
                <div className={`text-[9px] mt-0.5 ${isSelected ? 'text-amber-100' : 'text-slate-500'}`}>
                  {item.shortSubtitle}
                </div>
                <div className={`text-xs font-black mt-1 ${isSelected ? 'text-[#fde047]' : 'text-[#9a3412]'}`}>
                  {item.masteryPct}%
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[430px] sm:h-[520px] md:h-[560px] rounded-3xl overflow-hidden shadow-2xl border-2 border-white/70 select-none touch-none"
      style={{
        background: 'linear-gradient(180deg, #5b7fc4 0%, #f0b8d9 52%, #ffd9a0 100%)',
      }}
    >
      {/* Top Interactive Hint Pill (Brightoria style) */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-35 pointer-events-none max-w-[92%]">
        <div className="px-3.5 py-1.5 rounded-full bg-white/85 backdrop-blur-md border border-white/80 shadow-md text-[10px] sm:text-xs font-bold text-[#164C68] flex items-center gap-1.5 whitespace-nowrap">
          <span>🗺️</span>
          <span className="truncate">Geser untuk memutar • cubit/scroll untuk zoom • ketuk pulau</span>
        </div>
      </div>

      {/* Projected Floating Island Cards (Title + Subtitle + % Mastery) */}
      {items.map((item, idx) => {
        const isSelected = idx === activeIndex;
        const isHovered = idx === hoveredIdx;
        return (
          <button
            key={item.land.id}
            ref={(el) => {
              labelRefs.current[idx] = el;
            }}
            type="button"
            onClick={() => {
              if (isSelected && onEnterIsland && !item.isLocked) {
                onEnterIsland(idx);
              } else {
                onSelectIsland(idx);
              }
            }}
            className={`absolute top-0 left-0 px-1.5 py-1 sm:px-3 sm:py-2 rounded-xl sm:rounded-2xl border-2 text-center shadow-lg transition-colors cursor-pointer min-w-[62px] max-w-[82px] sm:min-w-[104px] sm:max-w-[162px] ${
              isSelected
                ? 'bg-[#7f1d1d]/95 text-white border-[#fde047] shadow-amber-500/25'
                : isHovered
                  ? 'bg-white text-[#164C68] border-[#08B9EF]'
                  : 'bg-[#fff8ea]/92 text-[#164C68] border-white/90 hover:bg-white'
            }`}
            style={{ opacity: 0 }}
            title={`${item.land.name} — ${item.masteryPct}%`}
          >
            <div className="flex items-center justify-center gap-0.5 sm:gap-1">
              {item.isLocked ? (
                <Lock size={9} className={isSelected ? 'text-amber-200' : 'text-slate-400'} />
              ) : isSelected ? (
                <Sparkles size={9} className="text-[#fde047]" />
              ) : null}
              <span className="text-[8.5px] sm:text-[11px] font-black leading-tight truncate">
                {item.shortTitle}
              </span>
            </div>
            <div
              className={`hidden sm:block text-[9.5px] leading-tight truncate mt-0.5 ${
                isSelected ? 'text-amber-100/90' : 'text-slate-500'
              }`}
            >
              {item.shortSubtitle}
            </div>
            <div
              className={`text-[9.5px] sm:text-xs font-black mt-0.5 leading-none ${
                isSelected ? 'text-[#fde047]' : 'text-[#9a3412]'
              }`}
            >
              {item.masteryPct}%
            </div>
          </button>
        );
      })}
    </div>
  );
};
