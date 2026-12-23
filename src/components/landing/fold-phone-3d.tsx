"use client";

import { ContactShadows, Environment, Lightformer, useTexture } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { loadZFlipScene } from "./zflip-loader";

interface FoldPhone3DProps {
  screen: string;
  theme: "light" | "dark";
  opened: boolean;
  active: boolean;
  reducedMotion: boolean;
  phoneScale: number;
  offsetX: number;
  offsetY: number;
}

// L-shape Flex Mode: bottom half rests flat horizontally (-90 deg),
// top half starts folded shut (+84 deg) and opens slowly upright (-3 deg, ~93 deg L-shape) facing head-on.
const CLOSED_TOP_RAD = (84 * Math.PI) / 180;
const OPEN_TOP_RAD = (-3 * Math.PI) / 180;
const UNFOLD_DURATION = 2.15;

function clamp01(x: number) {
  return Math.max(0, Math.min(1, x));
}

function smooth3(x: number) {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
}

function easeOutQuint(x: number) {
  const t = clamp01(x);
  return 1 - Math.pow(1 - t, 5);
}

function easeOutCubic(x: number) {
  const t = clamp01(x);
  return 1 - Math.pow(1 - t, 3);
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

interface ZFlipModelProps {
  screen: string;
  theme: "light" | "dark";
  opened: boolean;
  active: boolean;
  reducedMotion: boolean;
  phoneScale: number;
  offsetX: number;
  offsetY: number;
  onModelLoaded: () => void;
}

function ZFlip3Model({
  screen,
  theme,
  opened,
  active,
  reducedMotion,
  phoneScale,
  offsetX,
  offsetY,
  onModelLoaded,
}: ZFlipModelProps) {
  const { gl, invalidate } = useThree();
  const [baseScene, setBaseScene] = useState<THREE.Group | null>(null);
  const screenTex = useTexture(screen);
  const isLight = theme === "light";

  useEffect(() => {
    let mounted = true;
    loadZFlipScene()
      .then((loaded) => {
        if (!mounted) return;
        setBaseScene(loaded);
        onModelLoaded();
        invalidate();
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [onModelLoaded, invalidate]);

  const rigRef = useRef<THREE.Group>(null);
  const unfoldClockRef = useRef(reducedMotion ? UNFOLD_DURATION : 0);

  // Configure screen texture at maximum anisotropic sharpness (16x)
  useEffect(() => {
    screenTex.colorSpace = THREE.SRGBColorSpace;
    screenTex.anisotropy = gl.capabilities.getMaxAnisotropy();
    screenTex.generateMipmaps = true;
    screenTex.minFilter = THREE.LinearMipmapLinearFilter;
    screenTex.magFilter = THREE.LinearFilter;
    screenTex.needsUpdate = true;
  }, [screenTex, gl]);

  const built = useMemo(() => {
    if (!baseScene) return null;
    const cloned = baseScene.clone(true);

    // Pure unwashed 4K OLED display material — modulated black -> white as the phone unfolds
    const displayMat = new THREE.MeshBasicMaterial({
      map: screenTex,
      color: new THREE.Color(0, 0, 0),
      toneMapped: false,
    });

    const metalMat = new THREE.MeshStandardMaterial({
      color: "#5c5f68",
      metalness: 0.92,
      roughness: 0.22,
      envMapIntensity: 1.5,
      side: THREE.DoubleSide,
    });
    const hingeMat = new THREE.MeshStandardMaterial({
      color: "#34363c",
      metalness: 0.88,
      roughness: 0.28,
      envMapIntensity: 1.4,
      side: THREE.DoubleSide,
    });
    const backGlassMat = new THREE.MeshPhysicalMaterial({
      color: "#17181c",
      metalness: 0.14,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.45,
      side: THREE.DoubleSide,
    });
    const coverGlassMat = new THREE.MeshPhysicalMaterial({
      color: "#090a0d",
      metalness: 0.08,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.6,
    });
    const bezelPlasticMat = new THREE.MeshStandardMaterial({
      color: "#0b0b0d",
      metalness: 0.08,
      roughness: 0.5,
      envMapIntensity: 0.8,
      side: THREE.DoubleSide,
    });
    const cameraRingMat = new THREE.MeshStandardMaterial({
      color: "#7c808a",
      metalness: 0.95,
      roughness: 0.14,
      envMapIntensity: 1.75,
    });
    const cameraGlassMat = new THREE.MeshPhysicalMaterial({
      color: "#0a0c12",
      metalness: 0.1,
      roughness: 0.04,
      transparent: true,
      opacity: 0.45,
      clearcoat: 1.0,
      envMapIntensity: 1.8,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: "#151a24",
      metalness: 0.7,
      roughness: 0.12,
      envMapIntensity: 1.6,
    });
    const darkMatteMat = new THREE.MeshStandardMaterial({
      color: "#0a0a0c",
      metalness: 0.1,
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    const flashMat = new THREE.MeshStandardMaterial({
      color: "#efe6d4",
      metalness: 0.1,
      roughness: 0.25,
    });

    cloned.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const matName = (obj.material as THREE.Material | undefined)?.name || "";

      if (matName === "Screen") {
        obj.material = displayMat;
        return;
      }
      if (matName === "metal" || matName === "Line") {
        obj.material = metalMat;
      } else if (matName === "HingeSpine") {
        obj.material = hingeMat;
      } else if (matName === "back") {
        obj.material = backGlassMat;
      } else if (matName === "cameraBack") {
        obj.material = coverGlassMat;
      } else if (matName === "Plastic") {
        obj.material = bezelPlasticMat;
      } else if (matName === "CameraMetal" || matName === "CameraMetalGray") {
        obj.material = cameraRingMat;
      } else if (matName === "CameraGlass" || matName === "Glass") {
        obj.material = cameraGlassMat;
      } else if (matName === "CameraLens") {
        obj.material = lensMat;
      } else if (matName === "Flash") {
        obj.material = flashMat;
      } else {
        obj.material = darkMatteMat;
      }
    });

    // Lay the bottom half flat horizontally (-90 deg around X) to form the Flex Mode L-shape base!
    const bottomHalf = cloned.getObjectByName("ZFlip3BottomHalf") as THREE.Group | null;
    if (bottomHalf) {
      bottomHalf.rotation.x = -Math.PI / 2;
      // Hide the extruded cylinder spine so the foldable crease stays flush and seamless
      const oldSpine = bottomHalf.getObjectByName("ZFlip3HingeSpine");
      if (oldSpine) oldSpine.visible = false;
    }

    // Top half starts folded shut (+84 deg) on top of the horizontal base
    const pivot = cloned.getObjectByName("ZFlip3TopPivot") as THREE.Group | null;
    if (pivot) {
      pivot.rotation.x = CLOSED_TOP_RAD;

      // Solid dark backing behind the top earpiece speaker slots so light mode never bleeds through
      const speakerBack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.028, 0.018), darkMatteMat);
      speakerBack.position.set(0, 0.442, -0.016);
      pivot.add(speakerBack);

      // Solid matte-black backing directly behind the front selfie punch-hole camera cutout
      // (CameraGlass center x=0.0033, y=0.4203, z=0.0008; lens z=-0.0021..0.0002) so zero white bleeds through
      const selfieBack = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.006, 24), darkMatteMat);
      selfieBack.rotation.x = Math.PI / 2;
      selfieBack.position.set(0.0033, 0.4203, -0.0055);
      pivot.add(selfieBack);

      // Flush left & right outer bezel hinge-notch seals (strictly outside the screen, behind z = -0.008)
      const leftNotch = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.044, 0.018), bezelPlasticMat);
      leftNotch.position.set(-0.181, 0.018, -0.016);
      pivot.add(leftNotch);

      const rightNotch = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.044, 0.018), bezelPlasticMat);
      rightNotch.position.set(0.181, 0.018, -0.016);
      pivot.add(rightNotch);

      // Thin dark inner backing strictly behind the screen crease (front face at z = -0.012, never crosses OLED)
      const creaseBack = new THREE.Mesh(new THREE.BoxGeometry(0.376, 0.036, 0.014), darkMatteMat);
      creaseBack.position.set(0, 0.014, -0.019);
      pivot.add(creaseBack);
    }

    return {
      model: cloned,
      topPivot: pivot,
      screenMat: displayMat,
      themedMats: { metalMat, hingeMat, backGlassMat },
    };
  }, [baseScene, screenTex]);

  // Trigger demand-driven redraw whenever scene state, theme, or tuner offsets change
  useEffect(() => {
    if (!built) return;
    const { metalMat, hingeMat, backGlassMat } = built.themedMats;
    metalMat.color.set(isLight ? "#6c707a" : "#565962");
    hingeMat.color.set(isLight ? "#5a5d66" : "#484b54");
    backGlassMat.color.set(isLight ? "#202228" : "#15161b");
    invalidate();
    const raf = requestAnimationFrame(() => invalidate());
    return () => cancelAnimationFrame(raf);
  }, [built, isLight, opened, active, reducedMotion, phoneScale, offsetX, offsetY, screenTex, invalidate]);

  useFrame((_, delta) => {
    if (!built) return;
    const dt = Math.min(delta, 0.05);

    if (reducedMotion) {
      unfoldClockRef.current = UNFOLD_DURATION;
    } else if (opened && active && unfoldClockRef.current < UNFOLD_DURATION) {
      unfoldClockRef.current = Math.min(UNFOLD_DURATION, unfoldClockRef.current + dt);
    }

    const rawP = clamp01(unfoldClockRef.current / UNFOLD_DURATION);
    const unfold = easeOutQuint(rawP);
    const poseP = easeOutCubic(rawP);

    // 1. Clamshell opens halfway into a crisp ~93 deg L-shape Flex Mode (84 deg shut -> -3 deg upright)
    if (built.topPivot) {
      built.topPivot.rotation.x = lerp(CLOSED_TOP_RAD, OPEN_TOP_RAD, unfold);
    }

    // 2. OLED wakes cleanly from pitch black once the top half lifts clear
    const wake = reducedMotion ? 1 : smooth3((rawP - 0.14) / 0.45);
    built.screenMat.color.setRGB(wake, wake, wake);

    // 3. Head-on symmetrical Flex Mode presentation framing the entire open phone cleanly below the copy
    if (rigRef.current) {
      rigRef.current.position.x = offsetX * 0.025;
      rigRef.current.position.y = lerp(-0.3, -0.44, poseP) - offsetY * 0.022;
      rigRef.current.position.z = lerp(0.08, -0.02, poseP);
      rigRef.current.rotation.y = 0;
      rigRef.current.rotation.x = lerp(0.1, 0.0, poseP);
    }

    // Demand-driven rendering: animate smoothly at 60/120fps ONLY during the 2.15s unfold,
    // then drop to 0fps / 0% GPU so scrolling past the 4K phone is completely effortless.
    if (active && opened && !reducedMotion && unfoldClockRef.current < UNFOLD_DURATION) {
      invalidate();
    }
  });

  if (!built) return null;

  // Scaled purely inside 3D WebGL (never CSS-scaled) so the UI stays razor-sharp with zero edge clipping
  return (
    <group ref={rigRef}>
      <group scale={2.74 * phoneScale}>
        <primitive object={built.model} />
      </group>
    </group>
  );
}

export function FoldPhone3D({ screen, theme, opened, active, reducedMotion, phoneScale, offsetX, offsetY }: FoldPhone3DProps) {
  const isLight = theme === "light";
  const [modelLoaded, setModelLoaded] = useState(false);
  const handleModelLoaded = useCallback(() => setModelLoaded(true), []);

  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 2]}
      resize={{ scroll: false, offsetSize: true }}
      camera={{ fov: 28, near: 0.1, far: 40, position: [0, 1.04, 5.1] }}
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: isLight ? 1.06 : 1.12,
      }}
      onCreated={({ camera }) => {
        camera.lookAt(0, 0.16, 0.18);
      }}
      className="size-full"
    >
      {/* Crisp lightweight studio softbox reflections */}
      <Environment key={`zflip-env-${theme}`} resolution={128} frames={1}>
        <Lightformer form="rect" intensity={isLight ? 4.2 : 4.6} color="#fffdf8" position={[-5.5, 4.8, 5.2]} rotation={[0.35, Math.PI / 4, 0]} scale={[6, 5, 1]} />
        <Lightformer form="rect" intensity={isLight ? 2.4 : 2.2} color="#f3f4f6" position={[6.0, 2.0, 4.8]} rotation={[0.1, -Math.PI / 3, 0]} scale={[5, 6, 1]} />
        <Lightformer form="rect" intensity={isLight ? 3.2 : 4.8} color="#ffffff" position={[2.2, 4.2, -6.5]} rotation={[0.3, 0, 0]} scale={[8, 2.5, 1]} />
        <Lightformer form="rect" intensity={isLight ? 1.8 : 2.2} color="#ffdfb0" position={[-3.2, -1.8, -5.5]} rotation={[-0.2, 0.3, 0]} scale={[7, 3, 1]} />
      </Environment>

      <hemisphereLight args={[isLight ? "#f8f8fa" : "#a0a2a8", isLight ? "#d8d8dc" : "#0a0a0c", isLight ? 0.65 : 0.28]} />
      <directionalLight position={[-4.5, 5.5, 5.5]} intensity={isLight ? 2.1 : 2.4} color="#fffcf7" />
      <directionalLight position={[5.2, 2.4, 4.2]} intensity={isLight ? 0.9 : 0.7} color="#f2f3f5" />
      <directionalLight position={[1.5, 4.0, -5.8]} intensity={isLight ? 1.4 : 2.2} color="#fff5e4" />

      {/* Grounding contact shadow baked once (frames={1}) directly beneath the full horizontal L-shape base */}
      {modelLoaded ? (
        <ContactShadows
          key={`zflip-shadow-${theme}`}
          frames={1}
          position={[0, -0.54, 0.62]}
          opacity={isLight ? 0.32 : 0.6}
          scale={3.8}
          blur={2.2}
          far={1.6}
          resolution={256}
          color="#000000"
        />
      ) : null}

      <Suspense fallback={null}>
        <ZFlip3Model
          screen={screen}
          theme={theme}
          opened={opened}
          active={active}
          reducedMotion={reducedMotion}
          phoneScale={phoneScale}
          offsetX={offsetX}
          offsetY={offsetY}
          onModelLoaded={handleModelLoaded}
        />
      </Suspense>
    </Canvas>
  );
}
