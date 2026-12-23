"use client";

import { useMemo, type ReactNode } from "react";
import { ShaderEffect, type Shader } from "@figma/expressive-components";
import {
  manifest,
  render,
  setup,
} from "@/lib/custom-effects/CodeComponentId_8b149d5270f8d80ad8281db6fa72c4f467bb4ab2_417";

/**
 * Parameters of the "Pattern refraction" shader, as set in the frame except
 * iorDispersion: the frame's 20 split the colour channels and, under the
 * colour-dodge blend, left a green fringe. 0 keeps the refraction without it.
 */
const params = {
  iorDispersion: 0,
  frost: 0,
  centerHandle: { x: 50, y: 50, radius: 0, angle: 0 },
  amount: 58,
  patternType: 4,
  seamlessness: 16,
  pixelWrapMode: 1,
};

export function CtaShader({ children }: { children: ReactNode }) {
  const shaders = useMemo<Shader[]>(() => [{ setup, render, params, manifest }], []);
  return (
    <ShaderEffect shaders={shaders} width={1513} height={368} className="size-full">
      {children}
    </ShaderEffect>
  );
}
