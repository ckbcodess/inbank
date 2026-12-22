"use client";

import type * as THREE from "three";

const GLB_GZ_URL = "/models/macbook-pro-16.glb.gz";
const GLB_RAW_URL = "/models/macbook-pro-16.glb";

let bufferPromise: Promise<ArrayBuffer> | null = null;
let scenePromise: Promise<THREE.Group> | null = null;

/**
 * Fetches the 510 KB pre-gzipped MacBook Pro GLB and decompresses it in ~4ms using the
 * browser's native C++ DecompressionStream("gzip") (falling back to the raw .glb if unsupported).
 * Cached as a singleton promise so prefetching from HeroFilm and parsing in LaptopStudioScene
 * share the exact same single network request with zero duplicate downloads.
 */
export function prefetchMacBookBuffer(): Promise<ArrayBuffer> {
  if (bufferPromise) return bufferPromise;

  bufferPromise = (async () => {
    if (typeof DecompressionStream !== "undefined") {
      try {
        const res = await fetch(GLB_GZ_URL);
        if (res.ok && res.body) {
          const ds = new DecompressionStream("gzip");
          const decompressed = new Response(res.body.pipeThrough(ds));
          return await decompressed.arrayBuffer();
        }
      } catch {
        // Fall through to raw .glb
      }
    }
    const rawRes = await fetch(GLB_RAW_URL);
    if (!rawRes.ok) throw new Error(`Failed to fetch ${GLB_RAW_URL}: ${rawRes.status}`);
    return rawRes.arrayBuffer();
  })();

  return bufferPromise;
}

/**
 * Parses the pre-fetched MacBook Pro GLB buffer once via Three.js GLTFLoader and caches
 * the root Group so remounts and theme switches are instantaneous.
 */
export function loadMacBookScene(): Promise<THREE.Group> {
  if (scenePromise) return scenePromise;

  scenePromise = (async () => {
    const [ab, { GLTFLoader }] = await Promise.all([
      prefetchMacBookBuffer(),
      import("three/examples/jsm/loaders/GLTFLoader.js"),
    ]);
    const loader = new GLTFLoader();
    return new Promise<THREE.Group>((resolve, reject) => {
      // Slice so the cached buffer stays reusable if ever needed
      loader.parse(
        ab.slice(0),
        "",
        (gltf) => resolve(gltf.scene),
        (err) => reject(err),
      );
    });
  })();

  return scenePromise;
}
