"use client";

import { useSyncExternalStore } from "react";

export type StudioTheme = "light" | "dark";

export interface DirectionalLightConfig {
  x: number;
  y: number;
  z: number;
  intensity: number;
  color: string;
}

export interface BackGlowConfig {
  x: number;
  y: number;
  z: number;
  pointIntensity: number;
  distance: number;
  haloOpacity: number;
  haloScale: number;
  color: string;
}

export interface BoxLightConfig {
  x: number;
  y: number;
  z: number;
  halfW: number;
  halfH: number;
  strength: number;
}

export interface StudioLightsConfig {
  key: DirectionalLightConfig;
  fill: DirectionalLightConfig;
  rim: DirectionalLightConfig;
  backGlow: BackGlowConfig;
  boxScreen: BoxLightConfig;
  showMarkers: boolean;
  holdCoin: boolean;
}

export const DEFAULT_STUDIO_LIGHTS: Record<StudioTheme, StudioLightsConfig> = {
  light: {
    key: { x: -8.6, y: -2, z: -5.5, intensity: 3.7, color: "#fffcf7" },
    fill: { x: 6.2, y: 3.3, z: -1.9, intensity: 0.9, color: "#f4f4f5" },
    rim: { x: -0.4, y: 1.5, z: -7.2, intensity: 1.4, color: "#ffffff" },
    backGlow: {
      x: 0.75,
      y: 0.95,
      z: -4.25,
      pointIntensity: 5.75,
      distance: 5.2,
      haloOpacity: 0.72,
      haloScale: 0.45,
      color: "#cdd9e4",
    },
    boxScreen: { x: -4.1, y: 6.5, z: 2.9, halfW: 2.6, halfH: 1.05, strength: 0 },
    showMarkers: false,
    holdCoin: false,
  },
  dark: {
    key: { x: -5.2, y: 6.8, z: 5.8, intensity: 2.55, color: "#fffcf7" },
    fill: { x: 6.2, y: 2.7, z: 5.4, intensity: 0.62, color: "#f4f4f5" },
    rim: { x: -0.4, y: 1.35, z: -7.2, intensity: 2.6, color: "#ffbe64" },
    backGlow: {
      x: -0.45,
      y: 0.95,
      z: -4.25,
      pointIntensity: 8.5,
      distance: 4.8,
      haloOpacity: 0.92,
      haloScale: 1.0,
      color: "#ffb142",
    },
    boxScreen: { x: -2.95, y: 5.45, z: 4.75, halfW: 2.35, halfH: 1.35, strength: 0.135 },
    showMarkers: false,
    holdCoin: false,
  },
};

const STORAGE_KEY = "nibs-studio-lights-v2";

function cloneDefaults(): Record<StudioTheme, StudioLightsConfig> {
  return {
    light: structuredClone(DEFAULT_STUDIO_LIGHTS.light),
    dark: structuredClone(DEFAULT_STUDIO_LIGHTS.dark),
  };
}

let state: Record<StudioTheme, StudioLightsConfig> = cloneDefaults();
let hydrated = false;
const listeners = new Set<() => void>();

function mergeThemeConfig(base: StudioLightsConfig, saved?: Partial<StudioLightsConfig>): StudioLightsConfig {
  if (!saved) return structuredClone(base);
  return {
    key: { ...base.key, ...(saved.key ?? {}) },
    fill: { ...base.fill, ...(saved.fill ?? {}) },
    rim: { ...base.rim, ...(saved.rim ?? {}) },
    backGlow: { ...base.backGlow, ...(saved.backGlow ?? {}) },
    boxScreen: { ...base.boxScreen, ...(saved.boxScreen ?? {}) },
    showMarkers: saved.showMarkers ?? base.showMarkers,
    holdCoin: false,
  };
}

function hydrateOnce() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<Record<StudioTheme, Partial<StudioLightsConfig>>>;
    state = {
      light: mergeThemeConfig(DEFAULT_STUDIO_LIGHTS.light, parsed.light),
      dark: mergeThemeConfig(DEFAULT_STUDIO_LIGHTS.dark, parsed.dark),
    };
  } catch {
    state = cloneDefaults();
  }
}

function emit() {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }
  listeners.forEach((l) => l());
}

export function subscribeStudioLights(listener: () => void) {
  hydrateOnce();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getStudioLightsSnapshot(theme: StudioTheme): StudioLightsConfig {
  hydrateOnce();
  return state[theme];
}

export function updateStudioLightSection<K extends keyof StudioLightsConfig>(
  theme: StudioTheme,
  section: K,
  patch: StudioLightsConfig[K] extends object ? Partial<StudioLightsConfig[K]> : StudioLightsConfig[K],
) {
  hydrateOnce();
  const prev = state[theme];
  const nextVal =
    typeof prev[section] === "object" && prev[section] !== null
      ? { ...(prev[section] as object), ...(patch as object) }
      : patch;
  state = {
    ...state,
    [theme]: {
      ...prev,
      [section]: nextVal,
    },
  };
  emit();
}

export function resetStudioLights(theme: StudioTheme) {
  hydrateOnce();
  state = {
    ...state,
    [theme]: structuredClone(DEFAULT_STUDIO_LIGHTS[theme]),
  };
  emit();
}

export function useStudioLights(theme: StudioTheme): StudioLightsConfig {
  return useSyncExternalStore(
    subscribeStudioLights,
    () => getStudioLightsSnapshot(theme),
    () => DEFAULT_STUDIO_LIGHTS[theme],
  );
}
