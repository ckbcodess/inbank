import * as THREE from "three";

/** Seeded PRNG so procedural surface micro-grain is deterministic across renders. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type StoneMaps = { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
type MetalMaps = { roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };

const stoneCache: Partial<Record<"light" | "dark", StoneMaps>> = {};
let aluCache: MetalMaps | null = null;
let silverFaceCache: MetalMaps | null = null;

/**
 * Matte honed architectural limestone (light) / honed dark basalt (dark) stone maps.
 * Lazily cached at module scope so React StrictMode double-effects never dispose live GPU textures
 * and theme switches are instant.
 */
export function getHonedStoneMaps(theme: "light" | "dark"): StoneMaps {
  const cached = stoneCache[theme];
  if (cached) return cached;

  const size = 256;
  const colCanvas = document.createElement("canvas");
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  const isLight = theme === "light";
  cCtx.fillStyle = isLight ? "#ededef" : "#1a1a1c";
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  const rand = mulberry32(isLight ? 9012 : 9013);
  for (let i = 0; i < 36; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 24 + rand() * 64;
    const g = cCtx.createRadialGradient(x, y, 0, x, y, r);
    const bright = rand() > 0.5;
    const alpha = isLight ? 0.045 : 0.065;
    const shade = bright ? (isLight ? "255,255,255" : "76,76,78") : isLight ? "162,162,166" : "6,6,7";
    g.addColorStop(0, `rgba(${shade},${alpha})`);
    g.addColorStop(1, `rgba(${shade},0)`);
    cCtx.fillStyle = g;
    cCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const img = cCtx.getImageData(0, 0, size, size);
  const bImg = bCtx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rand() - 0.5) * (isLight ? 6.5 : 5.5);
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n));

    const bn = 128 + (rand() - 0.5) * 28;
    bImg.data[i] = bn;
    bImg.data[i + 1] = bn;
    bImg.data[i + 2] = bn;
  }
  cCtx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3.5, 3.5);

  const maps = { map, bumpMap };
  stoneCache[theme] = maps;
  return maps;
}

/**
 * Fine glass-bead-blasted CNC anodized aluminum roughness + micro-grain bump maps
 * for the MacBook Pro unibody shell and lid (cached at module scope).
 */
export function getBeadBlastedAluminumMaps(): MetalMaps {
  if (aluCache) return aluCache;

  const size = 128;
  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  const rImg = rCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rand = mulberry32(4419);

  for (let i = 0; i < rImg.data.length; i += 4) {
    const rv = Math.max(44, Math.min(80, Math.round(62 + (rand() - 0.5) * 16)));
    rImg.data[i] = rv;
    rImg.data[i + 1] = rv;
    rImg.data[i + 2] = rv;
    rImg.data[i + 3] = 255;

    const bv = Math.max(96, Math.min(160, Math.round(128 + (rand() - 0.5) * 34)));
    bImg.data[i] = bv;
    bImg.data[i + 1] = bv;
    bImg.data[i + 2] = bv;
    bImg.data[i + 3] = 255;
  }

  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(12, 12);
  roughnessMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(12, 12);
  bumpMap.anisotropy = 4;

  aluCache = { roughnessMap, bumpMap };
  return aluCache;
}

/**
 * High-reflectivity proof-polished sterling silver roughness & subtle turned-luster maps
 * (cached at module scope for instant startup & StrictMode safety).
 */
export function getBrushedSilverFaceMaps(): MetalMaps {
  if (silverFaceCache) return silverFaceCache;

  const size = 256;
  const half = size / 2;

  const rCanvas = document.createElement("canvas");
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext("2d")!;

  const bCanvas = document.createElement("canvas");
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext("2d")!;

  // Satin-brushed sterling silver base roughness (~0.24 -> rgb 61) so direct Key/Fill/Rim lights sculpt the coin visibly
  rCtx.fillStyle = "#3d3d3d";
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  const rand = mulberry32(8842);

  for (let r = 4; r < half; r += 1.5) {
    const rv = 58 + Math.floor((rand() - 0.5) * 16);
    rCtx.strokeStyle = `rgba(${rv},${rv},${rv},0.42)`;
    rCtx.lineWidth = 1.1;
    rCtx.beginPath();
    rCtx.arc(half, half, r, 0, Math.PI * 2);
    rCtx.stroke();

    const bv = 128 + Math.floor((rand() - 0.5) * 16);
    bCtx.strokeStyle = `rgba(${bv},${bv},${bv},0.32)`;
    bCtx.lineWidth = 1.0;
    bCtx.beginPath();
    bCtx.arc(half, half, r, 0, Math.PI * 2);
    bCtx.stroke();
  }

  const conic = rCtx.createConicGradient(0.55, half, half);
  conic.addColorStop(0.0, "rgba(44,44,44,0.42)");
  conic.addColorStop(0.25, "rgba(78,78,78,0.42)");
  conic.addColorStop(0.5, "rgba(42,42,42,0.42)");
  conic.addColorStop(0.75, "rgba(80,80,80,0.42)");
  conic.addColorStop(1.0, "rgba(44,44,44,0.42)");
  rCtx.fillStyle = conic;
  rCtx.fillRect(0, 0, size, size);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.anisotropy = 4;

  silverFaceCache = { roughnessMap, bumpMap };
  return silverFaceCache;
}
