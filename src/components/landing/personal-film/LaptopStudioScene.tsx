"use client";

import { ContactShadows, Environment, Lightformer, RoundedBox } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { loadMacBookScene } from "./macbook-loader";
import { evalLidOpenAngle, evalLightChoreography, evalMainCamera, evalScreenWake, smooth3 } from "./motion";
import { PlatformSilverCoin } from "./PlatformSilverCoin";
import { ScreenUIRenderer } from "./screen-ui";
import { useStudioLights, type BoxLightConfig } from "./studio-lights-store";
import { getBeadBlastedAluminumMaps, getHonedStoneMaps } from "./textures";

interface LaptopStudioSceneProps {
  theme: "light" | "dark";
  playing: boolean;
  onReady?: () => void;
}

const LID_NODE_NAME = "VCQqxpxkUlzqcJI_62";
const SCREEN_NODE_NAME = "Object_123";
const SCREEN_MAT_NAME = "sfCQkHOWyrsLmor";
const BEZEL_MAT_NAME = "XCYkeTCxqFmKTKe";
const TRACKPAD_MAT_NAME = "YYwBgwvcyZVOOAA";
const APPLE_LOGO_MAT_NAME = "CdgEAaPUlrQWQuD";
const KEYCAP_MAT_NAMES = new Set(["WnHKXHhScfUbJQi", "IcpudUyxprDYhfw"]);

// Materials in the GLB that represent the CNC bead-blasted anodized aluminum shell & lid
const ALUMINUM_MAT_NAMES = new Set([
  "lmWQsEjxpsebDlK",
  "iyDJFXmHelnMTbD",
  "CRQixVLpahJzhJc",
  "bsEIHfblEXNcUMs",
  "LpqXZqhaGCeSzdu",
  "gMtYExgrEUqPfln",
  "wjAYtisbflXilXi",
  "RyKTMHTpkkwQkvB",
]);

const BOX_LIGHT_TARGET = new THREE.Vector3(0.0, 1.1, -0.5);

function updateScreenBoxGlassUniforms(mat: THREE.ShaderMaterial, box: BoxLightConfig) {
  const pos = new THREE.Vector3(box.x, box.y, box.z);
  const normal = new THREE.Vector3().subVectors(BOX_LIGHT_TARGET, pos).normalize();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const baseRight = new THREE.Vector3().crossVectors(worldUp, normal).normalize();
  const baseUp = new THREE.Vector3().crossVectors(normal, baseRight).normalize();

  const roll = (11 * Math.PI) / 180;
  const right = baseRight.clone().multiplyScalar(Math.cos(roll)).addScaledVector(baseUp, Math.sin(roll)).normalize();
  const up = baseUp.clone().multiplyScalar(Math.cos(roll)).addScaledVector(baseRight, -Math.sin(roll)).normalize();

  (mat.uniforms.uBoxPos.value as THREE.Vector3).copy(pos);
  (mat.uniforms.uBoxNormal.value as THREE.Vector3).copy(normal);
  (mat.uniforms.uBoxRight.value as THREE.Vector3).copy(right);
  (mat.uniforms.uBoxUp.value as THREE.Vector3).copy(up);
  (mat.uniforms.uHalfSize.value as THREE.Vector2).set(box.halfW, box.halfH);
  mat.uniforms.uStrength.value = box.strength;
}

const warmGlowTexCache: Partial<Record<"light" | "dark", THREE.CanvasTexture>> = {};

/** Feathered neutral-white radial glow mask tinted dynamically by backGlow.color in material.color. */
function getWarmHorizonGlowTex(theme: "light" | "dark") {
  const existing = warmGlowTexCache[theme];
  if (existing) return existing;

  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size * 0.5);
  if (theme === "light") {
    g.addColorStop(0, "rgba(255, 255, 255, 0.55)");
    g.addColorStop(0.35, "rgba(255, 255, 255, 0.25)");
    g.addColorStop(0.7, "rgba(255, 255, 255, 0.06)");
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
  } else {
    g.addColorStop(0, "rgba(255, 255, 255, 0.78)");
    g.addColorStop(0.28, "rgba(255, 255, 255, 0.40)");
    g.addColorStop(0.62, "rgba(255, 255, 255, 0.11)");
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  warmGlowTexCache[theme] = tex;
  return tex;
}

/**
 * Creates the optical AR-glass ShaderMaterial reflecting the 3D rectangular studio softbox
 * onto the MacBook screen with zero white wash outside the reflection.
 */
function createScreenBoxGlassMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: false,
    uniforms: {
      uBoxPos: { value: new THREE.Vector3(-2.95, 5.45, 4.75) },
      uBoxNormal: { value: new THREE.Vector3(0, 0, -1) },
      uBoxRight: { value: new THREE.Vector3(1, 0, 0) },
      uBoxUp: { value: new THREE.Vector3(0, 1, 0) },
      uHalfSize: { value: new THREE.Vector2(2.35, 1.35) },
      uStrength: { value: 0.14 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBoxPos;
      uniform vec3 uBoxNormal;
      uniform vec3 uBoxRight;
      uniform vec3 uBoxUp;
      uniform vec2 uHalfSize;
      uniform float uStrength;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 N = normalize(vWorldNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);

        float denom = dot(R, uBoxNormal);
        if (denom >= -0.001) discard;

        float t = dot(uBoxPos - vWorldPos, uBoxNormal) / denom;
        if (t <= 0.0) discard;

        vec3 hit = vWorldPos + R * t;
        vec3 rel = hit - uBoxPos;
        vec2 uv = vec2(dot(rel, uBoxRight), dot(rel, uBoxUp)) / uHalfSize;

        vec2 d = abs(uv);
        float boxCore = (1.0 - smoothstep(0.84, 1.02, d.x)) * (1.0 - smoothstep(0.82, 1.02, d.y));
        float boxHalo = (1.0 - smoothstep(0.95, 1.38, d.x)) * (1.0 - smoothstep(0.95, 1.38, d.y)) * 0.22;

        float silkFalloff = 0.72 + 0.28 * clamp(1.0 - dot(uv * 0.65, uv * 0.65), 0.0, 1.0);
        float boxLight = (boxCore * silkFalloff) + boxHalo;
        if (boxLight <= 0.001) discard;

        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = 0.72 + 0.55 * pow(1.0 - ndotv, 3.0);

        vec3 col = vec3(1.0, 0.996, 0.988) * (boxLight * uStrength * fresnel);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

interface MacBookModelProps {
  theme: "light" | "dark";
  boxScreen: BoxLightConfig;
  screenUI: ScreenUIRenderer;
  timeRef: React.MutableRefObject<number>;
  onLoaded: () => void;
}

/**
 * Loads the real MacBook Pro M3 16" GLB model, deduplicates & upgrades its PBR materials
 * (Space Silver in light mode / Space Black titanium-graphite in dark mode, etched-glass trackpad,
 * velvety matte ABS keycaps, mirror-black Apple logo, glossy optical bezel, pure OLED Liquid Retina
 * display), strips unused embedded GLB textures on overridden materials to slash first-frame GPU upload
 * and shader-compile stalls, and inserts a verified hinge pivot on the display lid (VCQqxpxkUlzqcJI_62).
 */
function MacBookProModel({ theme, boxScreen, screenUI, timeRef, onLoaded }: MacBookModelProps) {
  const [sourceScene, setSourceScene] = useState<THREE.Group | null>(null);
  const isLight = theme === "light";
  const beadAluMaps = useMemo(() => getBeadBlastedAluminumMaps(), []);

  // Load from our shared pre-fetched 510 KB .glb.gz cache (no Suspense waterfall or double-fetch!)
  useEffect(() => {
    let cancelled = false;
    void loadMacBookScene().then((grp) => {
      if (!cancelled) setSourceScene(grp);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Clone geometry hierarchy & install the lid hinge pivot ONCE when the GLB loads
  const prepared = useMemo(() => {
    if (!sourceScene) return null;
    const cloned = sourceScene.clone(true);
    cloned.updateMatrixWorld(true);

    const displayMaterial = new THREE.MeshBasicMaterial({
      map: screenUI.texture,
      color: new THREE.Color(0, 0, 0),
      toneMapped: false,
    });
    const screenGlassMaterial = createScreenBoxGlassMaterial();

    // Shared deduplicated studio materials (cuts 61 shader compilations down to ~6!)
    const aluMat = new THREE.MeshStandardMaterial({
      color: "#c6cad2",
      metalness: 0.91,
      roughness: 0.94,
      roughnessMap: beadAluMaps.roughnessMap,
      bumpMap: beadAluMaps.bumpMap,
      bumpScale: 0.0006,
      envMapIntensity: 1.45,
    });
    const trackpadMat = new THREE.MeshStandardMaterial({
      color: "#b7bbc4",
      metalness: 0.62,
      roughness: 0.22,
      envMapIntensity: 1.35,
    });
    const keycapMat = new THREE.MeshStandardMaterial({
      color: "#15161a",
      metalness: 0.04,
      roughness: 0.68,
      envMapIntensity: 0.65,
    });
    const bezelMat = new THREE.MeshStandardMaterial({
      color: "#030305",
      metalness: 0.04,
      roughness: 0.05,
      envMapIntensity: 1.35,
    });
    const genericMetalMat = new THREE.MeshStandardMaterial({
      color: "#aeb3bc",
      metalness: 0.88,
      roughness: 0.28,
      envMapIntensity: 1.2,
    });

    const fallbackCache = new Map<string, THREE.Material>();
    let screenMesh: THREE.Mesh | null = null;

    cloned.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;

      const origMat = obj.material as THREE.MeshStandardMaterial;
      if (!origMat) return;
      const matName = origMat.name;

      // 1. Liquid Retina Display mesh
      if (obj.name === SCREEN_NODE_NAME || matName === SCREEN_MAT_NAME) {
        obj.material = displayMaterial;
        obj.castShadow = false;
        obj.receiveShadow = false;
        screenMesh = obj;
        return;
      }

      // 2. Replace with deduplicated studio PBR materials (no redundant 4K GLB PNG uploads)
      if (matName === BEZEL_MAT_NAME) {
        obj.material = bezelMat;
        obj.castShadow = false;
        obj.receiveShadow = false;
      } else if (matName === APPLE_LOGO_MAT_NAME || obj.name === "Object_125") {
        // Hide the Apple logo on the back of the lid (lid shell behind it is solid anodized aluminum)
        obj.visible = false;
        obj.castShadow = false;
        obj.receiveShadow = false;
      } else if (matName === TRACKPAD_MAT_NAME) {
        obj.material = trackpadMat;
        obj.castShadow = false;
        obj.receiveShadow = true;
      } else if (KEYCAP_MAT_NAMES.has(matName)) {
        obj.material = keycapMat;
        obj.castShadow = false;
        obj.receiveShadow = true;
      } else if (ALUMINUM_MAT_NAMES.has(matName)) {
        obj.material = aluMat;
        obj.castShadow = true;
        obj.receiveShadow = true;
      } else if (!origMat.map && origMat.roughness >= 0.95 && origMat.metalness >= 0.95) {
        obj.material = genericMetalMat;
        obj.castShadow = false;
        obj.receiveShadow = true;
      } else {
        let cached = fallbackCache.get(origMat.uuid);
        if (!cached) {
          const m = origMat.clone();
          m.envMapIntensity = 1.0;
          fallbackCache.set(origMat.uuid, m);
          cached = m;
        }
        obj.material = cached;
        obj.castShadow = false;
        obj.receiveShadow = true;
      }
    });

    // Attach optical AR-glass box-light reflection overlay directly inside the lid alongside Object_123
    const targetScreen = screenMesh as THREE.Mesh | null;
    if (targetScreen && targetScreen.parent) {
      const glassOverlay = new THREE.Mesh(targetScreen.geometry, screenGlassMaterial);
      glassOverlay.name = "MacBookScreenBoxGlass";
      glassOverlay.position.copy(targetScreen.position);
      glassOverlay.quaternion.copy(targetScreen.quaternion);
      glassOverlay.scale.copy(targetScreen.scale);
      glassOverlay.renderOrder = 2;
      targetScreen.parent.add(glassOverlay);
    }

    // Insert verified 3D lid hinge pivot around barrel center (0, 0.01, -12.43) in raw GLB cm space
    let pivot: THREE.Group | null = null;
    const lidNode = cloned.getObjectByName(LID_NODE_NAME);
    if (lidNode && lidNode.parent) {
      // Disable shadow casting on the display lid frame so back/side lights never cast a harsh
      // rectangular screen-frame shadow across the keyboard deck or front stone platform.
      lidNode.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = false;
        }
      });

      const parent = lidNode.parent;
      parent.updateWorldMatrix(true, false);
      const hingeLocal = parent.worldToLocal(new THREE.Vector3(0, 0.01, -12.43));

      pivot = new THREE.Group();
      pivot.name = "MacBookLidHingePivot";
      pivot.position.copy(hingeLocal);
      parent.add(pivot);

      lidNode.position.sub(hingeLocal);
      pivot.add(lidNode);
      pivot.rotation.x = evalLidOpenAngle(0);
    }

    return {
      model: cloned,
      lidPivot: pivot as THREE.Group | null,
      screenMat: displayMaterial,
      glassMat: screenGlassMaterial,
      themedMats: { aluMat, trackpadMat, keycapMat, bezelMat, genericMetalMat },
    };
  }, [sourceScene, screenUI, beadAluMaps]);

  // Update theme colors in-place on the shared materials (instant theme switches, zero re-cloning!)
  useEffect(() => {
    if (!prepared) return;
    const { aluMat, trackpadMat, keycapMat, bezelMat, genericMetalMat } = prepared.themedMats;
    aluMat.color.set(isLight ? "#c8c8cc" : "#646467");
    aluMat.metalness = isLight ? 0.91 : 0.92;
    aluMat.roughness = isLight ? 0.94 : 0.86;
    aluMat.envMapIntensity = isLight ? 1.45 : 1.7;

    trackpadMat.color.set(isLight ? "#b8b8bc" : "#525255");
    trackpadMat.metalness = isLight ? 0.62 : 0.66;
    trackpadMat.roughness = isLight ? 0.22 : 0.2;
    trackpadMat.envMapIntensity = isLight ? 1.35 : 1.55;

    keycapMat.color.set(isLight ? "#151517" : "#111112");
    keycapMat.envMapIntensity = isLight ? 0.65 : 0.55;

    bezelMat.envMapIntensity = isLight ? 1.35 : 1.5;

    genericMetalMat.color.set(isLight ? "#b0b0b4" : "#545457");
    genericMetalMat.envMapIntensity = isLight ? 1.2 : 1.45;
  }, [prepared, isLight]);

  useEffect(() => {
    if (!prepared) return;
    updateScreenBoxGlassUniforms(prepared.glassMat, boxScreen);
  }, [prepared, boxScreen]);

  useEffect(() => {
    if (prepared) onLoaded();
  }, [prepared, onLoaded]);

  useFrame(() => {
    if (!prepared) return;
    const t = timeRef.current;
    if (prepared.lidPivot) {
      prepared.lidPivot.rotation.x = evalLidOpenAngle(t);
    }
    const wake = evalScreenWake(t);
    prepared.screenMat.color.setRGB(wake, wake, wake);
  });

  if (!prepared) return null;

  return (
    // GLB is authored in centimeters with rubber feet bottom at y = -1.0653 cm.
    // Scaling by 0.1 and lifting +0.1065 places the rubber feet flush on the stone platform (y = 0).
    <group position={[0, 0.1065, 0.35]} scale={0.1}>
      <primitive object={prepared.model} />
    </group>
  );
}

/**
 * Main R3F Studio Scene (Light & Dark Modes):
 * - High-contrast specular studio softbox rig with dark negative-fill flags
 * - Architectural honed limestone (light) / honed dark basalt (dark) plinth & companion monoliths
 * - Mirror-luster sterling silver coin rolling and smoothly Euler's-disk toppling on the stone apron
 * - Real MacBook Pro M3 16" GLB that physically opens its lid on cue and wakes the crisp live GCB UI
 */
export function LaptopStudioScene({ theme, playing, onReady }: LaptopStudioSceneProps) {
  const { camera, gl, scene } = useThree();
  const timeRef = useRef(0);
  const readySignalled = useRef(false);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const fillLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.DirectionalLight>(null);
  const sweepLightRef = useRef<THREE.PointLight>(null);
  const backPointLightRef = useRef<THREE.PointLight>(null);
  const backHaloGroupRef = useRef<THREE.Group>(null);
  const backHaloInnerMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const backHaloOuterMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const screenGlowRef = useRef<THREE.PointLight>(null);
  const mouseTargetRef = useRef({ x: 0, y: 0 });
  const mouseSmoothRef = useRef({ x: 0, y: 0 });
  const [modelLoaded, setModelLoaded] = useState(false);
  const handleModelLoaded = useCallback(() => setModelLoaded(true), []);
  const warmFramesRef = useRef(0);

  // Subtle dynamic mouse-driven camera parallax (fine pointer only; smoothly recentered on leave)
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const onMove = (e: PointerEvent) => {
      mouseTargetRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouseTargetRef.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const onLeave = () => {
      mouseTargetRef.current.x = 0;
      mouseTargetRef.current.y = 0;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
    };
  }, []);

  const isLight = theme === "light";
  const lights = useStudioLights(theme);
  const shadowsFrozenRef = useRef(false);

  useEffect(() => {
    gl.toneMappingExposure = isLight ? 1.08 : 1.12;
  }, [gl, isLight]);

  // Whenever lights or theme change (e.g., via dev Lights tuner), refresh static shadow maps once
  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
  }, [gl, theme, lights.key, lights.rim, lights.holdCoin]);

  const stoneMaps = useMemo(() => getHonedStoneMaps(theme), [theme]);
  const warmGlowTex = useMemo(() => getWarmHorizonGlowTex(theme), [theme]);
  const screenUI = useMemo(() => new ScreenUIRenderer(), []);

  // Reset warm-frame counter when the model finishes loading so we wait for 3 real rendered
  // WebGL frames (ensuring Environment PMREM, ContactShadows, and MacBook shaders are 100% warm)
  // before signalling onReady and starting the opacity fade.
  useEffect(() => {
    if (!modelLoaded) {
      warmFramesRef.current = 0;
    }
  }, [modelLoaded]);

  // Position camera accurately on mount
  useEffect(() => {
    const { pos, target } = evalMainCamera(timeRef.current);
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.lookAt(target[0], target[1], target[2]);
    screenUI.draw(timeRef.current);
  }, [camera, screenUI]);

  useFrame((_, delta) => {
    if (modelLoaded && !readySignalled.current) {
      warmFramesRef.current += 1;
      if (warmFramesRef.current >= 3) {
        readySignalled.current = true;
        onReady?.();
      }
    }

    const dt = Math.min(delta, 0.05);
    if (lights.holdCoin) {
      timeRef.current = 1.05;
    } else if (playing && modelLoaded) {
      timeRef.current += dt;
    }

    const t = timeRef.current;

    // Freeze shadow-map re-renders once the coin, lid, and sweeping Key/Rim lights have all settled (t > 5.05s)
    const shouldFreezeShadows = t > 5.05 && !lights.holdCoin;
    if (shouldFreezeShadows !== shadowsFrozenRef.current) {
      shadowsFrozenRef.current = shouldFreezeShadows;
      gl.shadowMap.autoUpdate = !shouldFreezeShadows;
      if (shouldFreezeShadows) {
        gl.shadowMap.needsUpdate = true;
      }
    }

    // Smoothly damp mouse parallax and blend in gently once the camera rises from the macro coin shot
    mouseSmoothRef.current.x = THREE.MathUtils.damp(mouseSmoothRef.current.x, mouseTargetRef.current.x, 3.2, dt);
    mouseSmoothRef.current.y = THREE.MathUtils.damp(mouseSmoothRef.current.y, mouseTargetRef.current.y, 3.2, dt);
    const parallaxBlend = smooth3((t - 3.3) / 1.85);

    const { pos, target } = evalMainCamera(t);
    const mx = mouseSmoothRef.current.x * parallaxBlend;
    const my = mouseSmoothRef.current.y * parallaxBlend;
    camera.position.set(pos[0] + mx * 0.62, pos[1] - my * 0.28, pos[2] - Math.abs(mx) * 0.09);
    camera.lookAt(target[0] + mx * 0.08, target[1] - my * 0.05, target[2]);

    // Sequential 4-stage studio light turn-on + sweeping reflection/beam motion (all main lights settle at 4.82s when lid opens; Back Glow rises last!)
    const choreo = lights.holdCoin
      ? {
          key: { intensity: 1, offset: [0, 0, 0] as [number, number, number] },
          fill: { intensity: 1, offset: [0, 0, 0] as [number, number, number] },
          rim: { intensity: 1, offset: [0, 0, 0] as [number, number, number] },
          backGlow: { intensity: 1, yOffset: 0, scaleMul: 1 },
          sweepSpot: { intensity: 0, pos: [0, 4, 3] as [number, number, number] },
          envIntensityDark: 1,
          envIntensityLight: 1,
          envRotY: 0,
          hemiMulDark: 1,
          hemiMulLight: 1,
        }
      : evalLightChoreography(t);

    // Animate IBL environment intensity (3 distinct power-on beats) & reflection rotation sweep!
    scene.environmentIntensity = isLight ? choreo.envIntensityLight : choreo.envIntensityDark;
    scene.environmentRotation.set(0, choreo.envRotY, 0);

    if (hemiLightRef.current) {
      hemiLightRef.current.intensity = isLight ? 0.58 * choreo.hemiMulLight : 0.18 * choreo.hemiMulDark;
    }
    if (keyLightRef.current) {
      keyLightRef.current.intensity = lights.key.intensity * choreo.key.intensity;
      keyLightRef.current.position.set(
        lights.key.x + choreo.key.offset[0],
        lights.key.y + choreo.key.offset[1],
        lights.key.z + choreo.key.offset[2],
      );
    }
    if (fillLightRef.current) {
      fillLightRef.current.intensity = lights.fill.intensity * choreo.fill.intensity;
      fillLightRef.current.position.set(
        lights.fill.x + choreo.fill.offset[0],
        lights.fill.y + choreo.fill.offset[1],
        lights.fill.z + choreo.fill.offset[2],
      );
    }
    if (rimLightRef.current) {
      rimLightRef.current.intensity = lights.rim.intensity * choreo.rim.intensity;
      rimLightRef.current.position.set(
        lights.rim.x + choreo.rim.offset[0],
        lights.rim.y + choreo.rim.offset[1],
        lights.rim.z + choreo.rim.offset[2],
      );
    }
    if (sweepLightRef.current) {
      sweepLightRef.current.intensity = (isLight ? 4.5 : 11.0) * choreo.sweepSpot.intensity;
      sweepLightRef.current.position.set(choreo.sweepSpot.pos[0], choreo.sweepSpot.pos[1], choreo.sweepSpot.pos[2]);
    }
    if (backPointLightRef.current) {
      backPointLightRef.current.intensity = lights.backGlow.pointIntensity * choreo.backGlow.intensity;
      backPointLightRef.current.position.set(
        lights.backGlow.x,
        Math.min(0.35, lights.backGlow.y - 0.55) + choreo.backGlow.yOffset * 0.5,
        lights.backGlow.z + 0.35,
      );
    }
    if (backHaloGroupRef.current) {
      backHaloGroupRef.current.position.set(0, choreo.backGlow.yOffset, 0);
      const s = choreo.backGlow.scaleMul;
      backHaloGroupRef.current.scale.set(s, s, 1);
    }
    if (backHaloInnerMatRef.current) {
      backHaloInnerMatRef.current.opacity = lights.backGlow.haloOpacity * choreo.backGlow.intensity;
      backHaloInnerMatRef.current.visible = choreo.backGlow.intensity > 0.002;
    }
    if (backHaloOuterMatRef.current) {
      backHaloOuterMatRef.current.opacity = lights.backGlow.haloOpacity * 0.52 * choreo.backGlow.intensity;
      backHaloOuterMatRef.current.visible = choreo.backGlow.intensity > 0.002;
    }

    // Wake subtle display spill light onto the keyboard deck only as the OLED actually wakes
    if (screenGlowRef.current) {
      const wake = evalScreenWake(t);
      screenGlowRef.current.intensity = (isLight ? 0.22 : 0.56) * wake;
    }

    // Draw live banking UI once the display is about to wake (avoids wasted canvas uploads while closed)
    if (t === 0 || t >= 3.72) {
      screenUI.draw(t);
    }
  });

  const stoneColor = isLight ? "#f3f3f5" : "#1a1a1c";
  const companionStoneColor = isLight ? "#ebebee" : "#101012";
  const stoneRoughness = isLight ? 0.78 : 0.54;
  const stoneMetalness = isLight ? 0.03 : 0.08;

  return (
    <>
      <color attach="background" args={[isLight ? "#f3f3f5" : "#000000"]} />
      <fog attach="fog" args={[isLight ? "#f3f3f5" : "#000000", isLight ? 16 : 13, isLight ? 38 : 31]} />

      {/* 3-Point Studio Softbox Environment (128px = 4x faster GPU PMREM bake on first frame!) */}
      <Environment key={`env-${theme}`} resolution={128} frames={1}>
        {/* Negative-fill studio walls & floor (pure neutral charcoal/black — zero blue cast) */}
        <Lightformer
          form="rect"
          intensity={isLight ? 0.12 : 0.04}
          color={isLight ? "#161618" : "#050506"}
          position={[0, 1.5, -14]}
          scale={[38, 22, 1]}
        />
        <Lightformer
          form="rect"
          intensity={isLight ? 0.12 : 0.03}
          color={isLight ? "#18181a" : "#040405"}
          position={[0, -5, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[30, 30, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.05}
          color="#0c0c0d"
          position={[-8.5, 2.5, -5.5]}
          rotation={[0.1, Math.PI / 3, 0]}
          scale={[8, 12, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.06}
          color="#0d0d0e"
          position={[8.5, 4.5, 0.5]}
          rotation={[0.15, -Math.PI / 2, 0]}
          scale={[7, 10, 1]}
        />

        {/* 1. KEY SOFTBOX (45 deg front-left, elevated, clean warm-daylight 5500K) + studio box light */}
        <Lightformer
          form="rect"
          intensity={isLight ? 4.4 : 4.8}
          color="#fffcf7"
          position={[-6.8, 6.2, 6.4]}
          rotation={[0.45, Math.PI / 4, 0.08]}
          scale={[7.8, 5.6, 1]}
        />
        {/* Dedicated studio rectangular box light matching the screen's AR-glass reflection */}
        <Lightformer
          form="rect"
          intensity={isLight ? 3.8 : 4.2}
          color="#fffdf9"
          position={[-2.95, 5.45, 4.75]}
          target={[0, 1.1, -0.5]}
          scale={[4.7, 2.7, 1]}
        />
        <Lightformer
          form="rect"
          intensity={isLight ? 2.8 : 2.7}
          color="#ffffff"
          position={[-1.4, 8.8, 2.4]}
          rotation={[Math.PI / 2.08, 0, 0.1]}
          scale={[10.5, 3.8, 1]}
        />

        {/* 2. FILL SOFTBOX (opposite front-right, lower neutral studio white — preserves Key-to-Fill ratio) */}
        <Lightformer
          form="rect"
          intensity={isLight ? 1.85 : 1.25}
          color="#f2f2f3"
          position={[7.8, 2.6, 6.2]}
          rotation={[0.15, -Math.PI * 0.72, 0]}
          scale={[6.8, 5.2, 1]}
        />

        {/* 3. NEUTRAL HIGH RIM STRIP (keeps horizontal stone & Space Black deck clean neutral, zero top-down orange wash!) */}
        <Lightformer
          form="rect"
          intensity={isLight ? 3.2 : 4.4}
          color="#f5f5f7"
          position={[3.6, 4.6, -8.2]}
          rotation={[0.4, -0.35, 0]}
          scale={[10.5, 2.8, 1]}
        />
        {/* Subtle low warm horizon band behind the platform for warm rear edge speculars */}
        <Lightformer
          form="rect"
          intensity={isLight ? 1.1 : 1.9}
          color={lights.backGlow.color}
          position={[lights.backGlow.x, 0.4, -11.2]}
          rotation={[0.04, 0, 0]}
          scale={[11.0, 2.2, 1]}
        />

        {/* 4. FRONT CAMERA-SIDE STUDIO REFLECTOR WALL (+Z behind camera) — balanced so live Key/Fill/Rim lights sculpt the silver coin */}
        <Lightformer
          form="rect"
          intensity={isLight ? 0.65 : 0.55}
          color="#e4e4e8"
          position={[0, 1.2, 13.5]}
          rotation={[0, Math.PI, 0]}
          scale={[26, 16, 1]}
        />
        <Lightformer
          form="rect"
          intensity={isLight ? 1.8 : 2.1}
          color="#ffffff"
          position={[-3.4, 2.4, 11.8]}
          rotation={[0.12, Math.PI + 0.18, 0.22]}
          scale={[5.6, 8.5, 1]}
        />
        <Lightformer
          form="rect"
          intensity={isLight ? 1.3 : 1.5}
          color="#f5f5f7"
          position={[4.6, -0.4, 11.6]}
          rotation={[-0.08, Math.PI - 0.2, -0.18]}
          scale={[4.8, 7.2, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.12}
          color="#161618"
          position={[0.8, 0.8, 11.2]}
          rotation={[0, Math.PI, 0.2]}
          scale={[1.8, 12, 1]}
        />
      </Environment>

      {/* Neutral studio sky/floor hemisphere bounce (brighter base in light mode so stone blends into #f3f3f5) */}
      <hemisphereLight
        ref={hemiLightRef}
        args={[isLight ? "#f6f6f7" : "#a8a8ac", isLight ? "#e5e5e8" : "#0b0b0c", isLight ? 0.58 * 0.72 : 0.18 * 0.15]}
      />

      {/* 1. KEY LIGHT — Turns on first (0.05 -> 0.90s) & sweeps across the rolling coin (only casts shadow when overhead!) */}
      <directionalLight
        ref={keyLightRef}
        position={[lights.key.x, lights.key.y, lights.key.z]}
        intensity={0}
        color={lights.key.color}
        castShadow={lights.key.y > 0.5}
        shadow-mapSize-width={512}
        shadow-mapSize-height={512}
        shadow-camera-near={1}
        shadow-camera-far={22}
        shadow-camera-left={-4.8}
        shadow-camera-right={4.8}
        shadow-camera-top={4.8}
        shadow-camera-bottom={-4.8}
        shadow-bias={-0.00025}
        shadow-normalBias={0.015}
        shadow-radius={4}
      />

      {/* 2. FILL LIGHT — Turns on second (1.35 -> 2.25s) & sweeps across the right flank */}
      <directionalLight
        ref={fillLightRef}
        position={[lights.fill.x, lights.fill.y, lights.fill.z]}
        intensity={0}
        color={lights.fill.color}
      />

      {/* 3. RIM LIGHT — Turns on third (2.65 -> 3.65s), no shadow-casting so the lid frame never casts weird artifacts */}
      <directionalLight
        ref={rimLightRef}
        position={[lights.rim.x, lights.rim.y, lights.rim.z]}
        intensity={0}
        color={lights.rim.color}
      />

      {/* Traveling studio sweep light that glides across the coin, stone & opening MacBook and settles cleanly by 4.82s */}
      <pointLight ref={sweepLightRef} position={[-5.8, 3.4, 4.8]} intensity={0} distance={16} decay={2} color="#fffcf5" />

      {/* 4. BACK LIGHT — Turns on LAST (4.85 -> 6.00s) right after the MacBook lid finishes opening */}
      <pointLight
        ref={backPointLightRef}
        position={[lights.backGlow.x, Math.min(0.35, lights.backGlow.y - 0.55), lights.backGlow.z + 0.35]}
        intensity={0}
        distance={lights.backGlow.distance}
        decay={2}
        color={lights.backGlow.color}
      />

      {/* Subtle practical glow from the Liquid Retina OLED onto the keyboard & palm rest once awake */}
      <pointLight ref={screenGlowRef} position={[0, 1.25, -0.15]} intensity={0} distance={4.2} decay={2} color="#f2f2f0" />

      {/* Warm backlight glow sitting physically behind the stone platform (z < -3.65) — rises last after lid opens */}
      <group ref={backHaloGroupRef}>
        <mesh position={[lights.backGlow.x, lights.backGlow.y, lights.backGlow.z]} rotation={[0, 0.16, 0]} renderOrder={1}>
          <planeGeometry args={[7.4 * lights.backGlow.haloScale, 4.4 * lights.backGlow.haloScale]} />
          <meshBasicMaterial
            ref={backHaloInnerMatRef}
            map={warmGlowTex}
            color={lights.backGlow.color}
            transparent
            opacity={0}
            visible={false}
            depthWrite={false}
            depthTest
            toneMapped={false}
            blending={isLight ? THREE.NormalBlending : THREE.AdditiveBlending}
          />
        </mesh>
        <mesh
          position={[lights.backGlow.x - 0.1, lights.backGlow.y + 0.45, lights.backGlow.z - 0.45]}
          rotation={[0, 0.16, 0]}
          renderOrder={1}
        >
          <planeGeometry args={[13.2 * lights.backGlow.haloScale, 7.6 * lights.backGlow.haloScale]} />
          <meshBasicMaterial
            ref={backHaloOuterMatRef}
            map={warmGlowTex}
            color={lights.backGlow.color}
            transparent
            opacity={0}
            visible={false}
            depthWrite={false}
            depthTest
            toneMapped={false}
            blending={isLight ? THREE.NormalBlending : THREE.AdditiveBlending}
          />
        </mesh>
      </group>

      {/* Optional dev-only 3D light position markers (toggled via Lights tuner -> Gizmos) */}
      {lights.showMarkers ? (
        <group>
          <mesh position={[lights.key.x, lights.key.y, lights.key.z]}>
            <sphereGeometry args={[0.22, 16, 16]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
          <mesh position={[lights.fill.x, lights.fill.y, lights.fill.z]}>
            <sphereGeometry args={[0.2, 16, 16]} />
            <meshBasicMaterial color="#93c5fd" toneMapped={false} />
          </mesh>
          <mesh position={[lights.rim.x, lights.rim.y, lights.rim.z]}>
            <sphereGeometry args={[0.22, 16, 16]} />
            <meshBasicMaterial color="#f59e0b" toneMapped={false} />
          </mesh>
          <mesh position={[lights.backGlow.x, lights.backGlow.y, lights.backGlow.z]}>
            <sphereGeometry args={[0.26, 16, 16]} />
            <meshBasicMaterial color="#fbbf24" wireframe toneMapped={false} />
          </mesh>
          <mesh position={[lights.boxScreen.x, lights.boxScreen.y, lights.boxScreen.z]}>
            <boxGeometry args={[lights.boxScreen.halfW * 0.4, lights.boxScreen.halfH * 0.4, 0.08]} />
            <meshBasicMaterial color="#34d399" wireframe toneMapped={false} />
          </mesh>
        </group>
      ) : null}

      {/* Baked once (frames={1}) under the static MacBook base only (far={0.55}) for zero per-frame GPU cost */}
      {modelLoaded ? (
        <ContactShadows
          key={`shadows-${theme}`}
          frames={1}
          position={[0, 0.002, 0.34]}
          opacity={isLight ? 0.44 : 0.78}
          scale={5.4}
          blur={2.0}
          far={0.55}
          resolution={256}
          color={isLight ? "#1b1e26" : "#000000"}
        />
      ) : null}

      {/* Architectural Honed Stone Platform & Companion Gallery Plinths */}
      <group>
        <RoundedBox args={[10.8, 5.6, 8.0]} radius={0.055} smoothness={4} position={[0, -2.8, 0.35]} receiveShadow>
          <meshStandardMaterial
            color={stoneColor}
            map={stoneMaps.map}
            bumpMap={stoneMaps.bumpMap}
            bumpScale={0.006}
            roughness={stoneRoughness}
            metalness={stoneMetalness}
            envMapIntensity={isLight ? 0.75 : 0.9}
          />
        </RoundedBox>
        <RoundedBox args={[8.4, 8.4, 7.2]} radius={0.06} smoothness={4} position={[8.8, -1.6, -7.2]} receiveShadow>
          <meshStandardMaterial
            color={companionStoneColor}
            map={stoneMaps.map}
            bumpMap={stoneMaps.bumpMap}
            bumpScale={0.005}
            roughness={isLight ? 0.86 : 0.64}
            metalness={stoneMetalness}
            envMapIntensity={isLight ? 0.65 : 0.75}
          />
        </RoundedBox>
        <RoundedBox args={[7.8, 5.2, 6.8]} radius={0.06} smoothness={4} position={[-9.6, -4.1, 3.8]} receiveShadow>
          <meshStandardMaterial
            color={companionStoneColor}
            map={stoneMaps.map}
            bumpMap={stoneMaps.bumpMap}
            bumpScale={0.005}
            roughness={isLight ? 0.86 : 0.64}
            metalness={stoneMetalness}
            envMapIntensity={isLight ? 0.65 : 0.75}
          />
        </RoundedBox>
      </group>

      {/* Mirror-Luster Sterling Silver Coin rolling & smoothly Euler's-disk toppling directly on the stone apron */}
      <PlatformSilverCoin timeRef={timeRef} theme={theme} />

      {/* Real MacBook Pro M3 16" 3D Model — physically opens lid when the coin's stone ripple reaches it */}
      <MacBookProModel
        theme={theme}
        boxScreen={lights.boxScreen}
        screenUI={screenUI}
        timeRef={timeRef}
        onLoaded={handleModelLoaded}
      />
    </>
  );
}
