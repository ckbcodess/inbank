"use client";

import type * as THREE from "three";

const ZFLIP_GZ_URL = "/models/galaxy-z-flip-3.glb.gz";
const ZFLIP_RAW_URL = "/models/galaxy-z-flip-3.glb";

let bufferPromise: Promise<ArrayBuffer> | null = null;
let scenePromise: Promise<THREE.Group> | null = null;

/**
 * Fetches the pre-gzipped Samsung Galaxy Z Flip 3 GLB and decompresses it in ~2ms using the
 * browser's native C++ DecompressionStream("gzip") (falling back to the raw .glb if unsupported).
 * Cached as a singleton promise so prefetching and parsing share a single network request.
 */
export function prefetchZFlipBuffer(): Promise<ArrayBuffer> {
  if (bufferPromise) return bufferPromise;

  bufferPromise = (async () => {
    if (typeof DecompressionStream !== "undefined") {
      try {
        const res = await fetch(ZFLIP_GZ_URL);
        if (res.ok && res.body) {
          const ds = new DecompressionStream("gzip");
          const decompressed = new Response(res.body.pipeThrough(ds));
          return await decompressed.arrayBuffer();
        }
      } catch {
        // Fall through to raw .glb
      }
    }
    const rawRes = await fetch(ZFLIP_RAW_URL);
    if (!rawRes.ok) throw new Error(`Failed to fetch ${ZFLIP_RAW_URL}: ${rawRes.status}`);
    return rawRes.arrayBuffer();
  })();

  return bufferPromise;
}

/**
 * Parses the pre-fetched Galaxy Z Flip 3 GLB once via Three.js GLTFLoader and caches
 * the root Group so theme switches and remounts are instantaneous.
 */
export function loadZFlipScene(): Promise<THREE.Group> {
  if (scenePromise) return scenePromise;

  scenePromise = (async () => {
    const [ab, { GLTFLoader }] = await Promise.all([
      prefetchZFlipBuffer(),
      import("three/examples/jsm/loaders/GLTFLoader.js"),
    ]);
    const loader = new GLTFLoader();
    return new Promise<THREE.Group>((resolve, reject) => {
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
