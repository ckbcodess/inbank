"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { COIN_HALF_T, COIN_R, COIN_Z, evalCoinState, evalStoneRipple } from "./motion";
import { getBrushedSilverFaceMaps } from "./textures";

interface PlatformSilverCoinProps {
  timeRef: React.MutableRefObject<number>;
  theme: "light" | "dark";
}

/** Exact soaring GCB Eagle vector path (from public/gcb-eagle.svg). */
const GCB_EAGLE_SVG_PATH =
  "M33.377 4.70443C33.377 4.70443 30.0345 6.93938 24.271 8.92316C20.6754 10.1624 16.3994 10.7276 16.4024 10.7312C15.7226 11.7982 14.6956 12.2619 13.9085 12.4626C14.7122 12.4798 15.2657 12.538 15.2657 12.538C16.5387 12.7061 16.2637 13.2351 16.2637 13.2351C16.7983 13.3919 17.1752 13.5843 17.1752 13.5843C17.9948 13.947 17.0075 14.887 17.0075 14.887C17.017 14.4826 16.6744 14.3918 16.6744 14.3918C16.3917 14.298 16.0012 14.3579 16.0012 14.3579C15.2906 14.4399 14.4876 14.8793 14.4876 14.8793C13.5115 15.3774 12.8412 15.8495 12.8412 15.8495C12.1164 16.2912 11.4064 16.8031 11.4064 16.8031C10.358 14.7949 11.4336 12.7506 11.5717 12.5042C7.63773 11.7733 7.63121 7.65131 7.63121 7.65131C7.62707 3.78528 10.2217 0 10.2312 0C9.2367 0.0552205 7.86116 0.297478 7.28689 0.513017L5.96706 4.49127L6.01981 0.898373C5.35841 1.12044 4.87599 1.38408 4.58619 1.56221L3.59588 5.16282L3.51231 2.15716C2.93033 2.55914 2.77506 2.72599 2.522 3.05138L1.84342 6.06179L1.24899 5.02032C-1.71543 10.23 1.52754 17.8439 1.52754 17.8439L4.76576 17.8392L1.18143 20.0266C0.907626 20.7267 0.707311 21.4143 0.655751 22.0532L2.28553 21.7385L0.700792 23.2389C0.768947 23.6955 0.889847 24.1248 1.04631 24.5203L2.63164 23.1386L1.38471 25.237C2.02536 26.4417 2.8687 27.1833 2.8687 27.1833C4.18793 20.9488 9.31848 18.4716 9.31848 18.4716L9.31907 20.9595C22.1114 19.6009 26.8763 16.2912 29.3168 13.9221L27.5495 13.3669L30.4683 12.6497C30.7984 12.3171 31.1309 11.8308 31.3508 11.4324L28.4812 11.2139L31.8462 10.4379C32.0767 10.1166 32.3843 9.36433 32.507 9.05557L28.8119 9.27942L32.8371 7.56224C33.2099 6.27495 33.377 4.70443 33.377 4.70443Z";

// Cached geometries & small canvas textures (prevents StrictMode disposal bugs and duplicate triangulation)
let cachedCoinBodyGeo: THREE.BufferGeometry | null = null;
let cachedEagleGeo: THREE.BufferGeometry | null = null;
const cachedShadowTex: Partial<Record<"light" | "dark", THREE.CanvasTexture>> = {};
const cachedRippleTex: Partial<Record<"light" | "dark", THREE.CanvasTexture>> = {};

/**
 * Boldly raised, smoothly beveled 3D silver GCB Eagle relief extruded from the exact SVG path.
 * Uses clean 4-segment chamfers & 14 curve segments for smooth specular highlights without heavy
 * synchronous main-thread Earcut stalls.
 */
function getBeveledEagleGeometry() {
  if (cachedEagleGeo) return cachedEagleGeo;
  const loader = new SVGLoader();
  const data = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${GCB_EAGLE_SVG_PATH}"/></svg>`);
  const shapes = data.paths.flatMap((p) => SVGLoader.createShapes(p));

  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth: 0.68,
    bevelEnabled: true,
    bevelThickness: 0.4,
    bevelSize: 0.24,
    bevelSegments: 4,
    curveSegments: 14,
  });

  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const cx = (bb.min.x + bb.max.x) * 0.5;
  const cy = (bb.min.y + bb.max.y) * 0.5;
  geo.translate(-cx, -cy, 0);

  // Rigid rotation (+1 determinant) to convert SVG Y-down -> Three.js Y-up with valid outward normals
  geo.rotateX(Math.PI);

  geo.computeBoundingBox();
  geo.translate(0, 0, -geo.boundingBox!.min.z);

  const width = bb.max.x - bb.min.x;
  const s = (COIN_R * 1.18) / width;
  geo.scale(s, s, s);
  geo.computeVertexNormals();
  cachedEagleGeo = geo;
  return geo;
}

/**
 * Clean, solid CNC-machined sterling silver medallion body via LatheGeometry (zero ridges).
 */
function getSmoothSterlingBodyGeometry() {
  if (cachedCoinBodyGeo) return cachedCoinBodyGeo;
  const R = COIN_R;
  const edgeHalf = COIN_HALF_T * 0.82;
  const rimY = COIN_HALF_T;
  const fieldY = COIN_HALF_T * 0.78;

  const pts = [
    new THREE.Vector2(0, -fieldY),
    new THREE.Vector2(R * 0.875, -fieldY),
    new THREE.Vector2(R * 0.905, -rimY),
    new THREE.Vector2(R * 0.968, -rimY),
    new THREE.Vector2(R * 0.988, -rimY * 0.94),
    new THREE.Vector2(R * 0.997, -edgeHalf - 0.003),
    new THREE.Vector2(R, -edgeHalf),
    new THREE.Vector2(R, edgeHalf),
    new THREE.Vector2(R * 0.997, edgeHalf + 0.003),
    new THREE.Vector2(R * 0.988, rimY * 0.94),
    new THREE.Vector2(R * 0.968, rimY),
    new THREE.Vector2(R * 0.905, rimY),
    new THREE.Vector2(R * 0.875, fieldY),
    new THREE.Vector2(0, fieldY),
  ];

  const geo = new THREE.LatheGeometry(pts, 96);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  cachedCoinBodyGeo = geo;
  return geo;
}

/** Soft radial grounding shadow texture directly beneath the rolling & toppling coin. */
function getCoinGroundShadowTex(theme: "light" | "dark") {
  const existing = cachedShadowTex[theme];
  if (existing) return existing;

  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 3, size / 2, size / 2, size * 0.48);
  if (theme === "light") {
    g.addColorStop(0, "rgba(18, 22, 30, 0.52)");
    g.addColorStop(0.45, "rgba(28, 34, 44, 0.22)");
    g.addColorStop(1, "rgba(28, 34, 44, 0)");
  } else {
    g.addColorStop(0, "rgba(0, 0, 0, 0.78)");
    g.addColorStop(0.5, "rgba(0, 0, 0, 0.30)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  cachedShadowTex[theme] = tex;
  return tex;
}

/** Subtle radial metallic sheen ring texture for the stone impact ripple as the coin settles. */
function getRippleTex(theme: "light" | "dark") {
  const existing = cachedRippleTex[theme];
  if (existing) return existing;

  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.34, size / 2, size / 2, size * 0.5);
  if (theme === "light") {
    g.addColorStop(0, "rgba(255, 255, 255, 0)");
    g.addColorStop(0.42, "rgba(204, 204, 208, 0.30)");
    g.addColorStop(0.62, "rgba(255, 255, 255, 0.72)");
    g.addColorStop(0.82, "rgba(182, 182, 186, 0.24)");
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
  } else {
    g.addColorStop(0, "rgba(230, 230, 234, 0)");
    g.addColorStop(0.45, "rgba(200, 200, 204, 0.26)");
    g.addColorStop(0.65, "rgba(250, 250, 252, 0.68)");
    g.addColorStop(1, "rgba(230, 230, 234, 0)");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  cachedRippleTex[theme] = tex;
  return tex;
}

/**
 * Single solid sterling silver coin living directly on the architectural honed stone platform
 * in front of the real MacBook Pro. Rolls, topples smoothly via Euler's disk precession,
 * and sends a subtle metallic ripple across the stone to awaken the laptop lid.
 */
export function PlatformSilverCoin({ timeRef, theme }: PlatformSilverCoinProps) {
  const outerRef = useRef<THREE.Group>(null);
  const precessRef = useRef<THREE.Group>(null);
  const tiltRef = useRef<THREE.Group>(null);
  const rollRef = useRef<THREE.Group>(null);
  const groundShadowRef = useRef<THREE.Mesh>(null);
  const groundShadowMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rippleRef = useRef<THREE.Mesh>(null);
  const rippleMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const coinBodyGeo = useMemo(() => getSmoothSterlingBodyGeometry(), []);
  const eagleGeo = useMemo(() => getBeveledEagleGeometry(), []);
  const faceMaps = useMemo(() => getBrushedSilverFaceMaps(), []);
  const shadowTex = useMemo(() => getCoinGroundShadowTex(theme), [theme]);
  const rippleTex = useMemo(() => getRippleTex(theme), [theme]);

  const wasHiddenRef = useRef(false);

  useFrame(() => {
    const t = timeRef.current;
    const state = evalCoinState(t);
    const rp = evalStoneRipple(t);

    // Once the coin & ripple have finished disappearing, skip all per-frame transform work
    if (!state.visible && !rp.visible) {
      if (!wasHiddenRef.current) {
        wasHiddenRef.current = true;
        if (outerRef.current) outerRef.current.visible = false;
        if (groundShadowRef.current) groundShadowRef.current.visible = false;
        if (rippleRef.current) rippleRef.current.visible = false;
      }
      return;
    }
    wasHiddenRef.current = false;

    if (outerRef.current) {
      outerRef.current.position.set(state.x, state.y, state.z);
      const safeScale = Math.max(0.0001, state.scale);
      outerRef.current.scale.set(safeScale, safeScale, safeScale);
      outerRef.current.visible = state.visible;
    }
    if (precessRef.current) {
      precessRef.current.rotation.y = state.precessY;
    }
    if (tiltRef.current) {
      tiltRef.current.rotation.x = state.tiltX;
    }
    if (rollRef.current) {
      rollRef.current.rotation.z = state.rollZ;
    }

    if (groundShadowRef.current && groundShadowMatRef.current) {
      const hn = Math.min(1, state.heightAboveStone / 0.68);
      const sx = (1.12 + 0.34 * hn) * state.scale;
      const sz = (0.44 + 0.72 * state.flatness + 0.25 * hn) * state.scale;
      groundShadowRef.current.position.set(state.x, 0.003, state.z);
      groundShadowRef.current.rotation.z = -state.precessY;
      groundShadowRef.current.scale.set(Math.max(0.0001, sx), Math.max(0.0001, sz), 1);
      groundShadowMatRef.current.opacity = (1 - 0.72 * Math.pow(hn, 0.72)) * state.scale;
      groundShadowRef.current.visible = state.visible;
    }

    if (rippleRef.current && rippleMatRef.current) {
      rippleRef.current.visible = rp.visible;
      if (rp.visible) {
        rippleRef.current.position.set(0.08, 0.004, COIN_Z);
        rippleRef.current.scale.set(rp.radius * 2, rp.radius * 2, 1);
        rippleMatRef.current.opacity = rp.opacity;
      }
    }
  });

  const fieldZ = COIN_HALF_T * 0.785;
  const eagleZ = COIN_HALF_T * 0.74;
  const isLight = theme === "light";
  // Balanced envMapIntensity + 0.76-0.84 metalness so live 3-point Key/Fill/Rim lights sculpt the silver directly
  const silverEnv = isLight ? 1.05 : 1.15;

  return (
    <group>
      {/* Grounding contact shadow directly beneath the coin on the honed stone plinth */}
      <mesh ref={groundShadowRef} position={[-2.35, 0.003, COIN_Z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[COIN_R * 2.15, COIN_R * 2.15]} />
        <meshBasicMaterial ref={groundShadowMatRef} map={shadowTex} transparent depthWrite={false} />
      </mesh>

      {/* Subtle silver stone sheen ripple radiating outward as the coin settles flat */}
      <mesh ref={rippleRef} position={[0.08, 0.004, COIN_Z]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial ref={rippleMatRef} map={rippleTex} transparent depthWrite={false} />
      </mesh>

      {/* 4-level rigid-body transform hierarchy: Position -> Precession (Y) -> Tilt (X) -> Roll (Z) */}
      <group ref={outerRef} position={[-2.35, COIN_R, COIN_Z]}>
        <group ref={precessRef}>
          <group ref={tiltRef}>
            <group ref={rollRef}>
              {/* Luminous machined sterling silver body & rounded rim (zero ridges) */}
              <mesh geometry={coinBodyGeo} castShadow receiveShadow>
                <meshPhysicalMaterial
                  color="#ebebee"
                  metalness={0.82}
                  roughness={0.18}
                  clearcoat={0.28}
                  clearcoatRoughness={0.12}
                  envMapIntensity={silverEnv}
                />
              </mesh>

              {/* Satin-brushed sterling silver face discs — responds cleanly to direct Key, Fill & Rim lights */}
              <mesh position={[0, 0, fieldZ]} receiveShadow>
                <circleGeometry args={[COIN_R * 0.885, 72]} />
                <meshPhysicalMaterial
                  color="#e2e2e6"
                  metalness={0.76}
                  roughness={1.0}
                  roughnessMap={faceMaps.roughnessMap}
                  bumpMap={faceMaps.bumpMap}
                  bumpScale={0.0006}
                  clearcoat={0.18}
                  clearcoatRoughness={0.16}
                  envMapIntensity={silverEnv * 0.92}
                />
              </mesh>
              <mesh position={[0, 0, -fieldZ]} rotation={[0, Math.PI, 0]} receiveShadow>
                <circleGeometry args={[COIN_R * 0.885, 72]} />
                <meshPhysicalMaterial
                  color="#e2e2e6"
                  metalness={0.76}
                  roughness={1.0}
                  roughnessMap={faceMaps.roughnessMap}
                  bumpMap={faceMaps.bumpMap}
                  bumpScale={0.0006}
                  clearcoat={0.18}
                  clearcoatRoughness={0.16}
                  envMapIntensity={silverEnv * 0.92}
                />
              </mesh>

              {/* Boldly raised, specular-honed beveled 3D silver GCB Eagle — Front face (casts real micro-shadow!) */}
              <mesh geometry={eagleGeo} position={[0, COIN_R * 0.015, eagleZ]} castShadow receiveShadow>
                <meshPhysicalMaterial
                  color="#f7f7fa"
                  metalness={0.84}
                  roughness={0.14}
                  clearcoat={0.38}
                  clearcoatRoughness={0.08}
                  envMapIntensity={silverEnv * 1.15}
                />
              </mesh>

              {/* Boldly raised, specular-honed beveled 3D silver GCB Eagle — Back face */}
              <mesh geometry={eagleGeo} position={[0, COIN_R * 0.015, -eagleZ]} rotation={[0, Math.PI, 0]} castShadow receiveShadow>
                <meshPhysicalMaterial
                  color="#f7f7fa"
                  metalness={0.84}
                  roughness={0.14}
                  clearcoat={0.38}
                  clearcoatRoughness={0.08}
                  envMapIntensity={silverEnv * 1.15}
                />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
