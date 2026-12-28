"use client";

import { useEffect, useRef } from "react";

export type FluidQuality = "high" | "medium" | "low" | "very low";

export type FluidConfig = {
  quality: FluidQuality;
  simResolution: 32 | 64 | 128 | 256;
  densityDiffusion: number;
  velocityDiffusion: number;
  pressure: number;
  vorticity: number;
  splatRadius: number;
  splatForce: number;
  shading: boolean;
  colorful: boolean;
  paused: boolean;
  bloomEnabled: boolean;
  bloomIntensity: number;
  bloomThreshold: number;
};

export const DEFAULT_FLUID_CONFIG: FluidConfig = {
  quality: "high",
  simResolution: 128,
  densityDiffusion: 1.0,
  velocityDiffusion: 0.2,
  pressure: 0.8,
  vorticity: 30,
  splatRadius: 0.25,
  splatForce: 6000,
  shading: true,
  colorful: true,
  paused: false,
  bloomEnabled: true,
  bloomIntensity: 0.8,
  bloomThreshold: 0.6,
};

const QUALITY_RES: Record<FluidQuality, number> = {
  high: 1024,
  medium: 512,
  low: 256,
  "very low": 128,
};

type CtaVortexProps = {
  /** Ref to the interactive parent section that receives pointer events. */
  containerRef: React.RefObject<HTMLElement | null>;
  /** Live simulation parameters from the tuner. */
  config: FluidConfig;
  /** Increment to trigger a burst of random splats. */
  splatSignal?: number;
};

const BASE_VERT = `
precision highp float;
attribute vec2 aPosition;
varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
uniform vec2 texelSize;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  vL = vUv - vec2(texelSize.x, 0.0);
  vR = vUv + vec2(texelSize.x, 0.0);
  vT = vUv + vec2(0.0, texelSize.y);
  vB = vUv - vec2(0.0, texelSize.y);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const SPLAT_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
precision highp sampler2D;
#else
precision mediump float;
precision mediump sampler2D;
#endif
varying vec2 vUv;
uniform sampler2D uTarget;
uniform float aspectRatio;
uniform vec3 color;
uniform vec2 point;
uniform float radius;
void main() {
  vec2 p = vUv - point;
  p.x *= aspectRatio;
  vec3 splat = exp(-dot(p, p) / radius) * color;
  vec3 base = texture2D(uTarget, vUv).xyz;
  gl_FragColor = vec4(base + splat, 1.0);
}
`;

const CURL_FRAG = `
precision mediump float;
precision mediump sampler2D;
varying highp vec2 vUv;
varying highp vec2 vL;
varying highp vec2 vR;
varying highp vec2 vT;
varying highp vec2 vB;
uniform sampler2D uVelocity;
void main() {
  float L = texture2D(uVelocity, vL).y;
  float R = texture2D(uVelocity, vR).y;
  float T = texture2D(uVelocity, vT).x;
  float B = texture2D(uVelocity, vB).x;
  float vorticity = R - L - T + B;
  gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
}
`;

const VORTICITY_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
precision highp sampler2D;
#else
precision mediump float;
precision mediump sampler2D;
#endif
varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform float curl;
uniform float dt;
void main() {
  float L = texture2D(uCurl, vL).x;
  float R = texture2D(uCurl, vR).x;
  float T = texture2D(uCurl, vT).x;
  float B = texture2D(uCurl, vB).x;
  float C = texture2D(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= curl * C;
  force.y *= -1.0;
  vec2 velocity = texture2D(uVelocity, vUv).xy;
  velocity += force * dt;
  velocity = min(max(velocity, -1000.0), 1000.0);
  gl_FragColor = vec4(velocity, 0.0, 1.0);
}
`;

const DIVERGENCE_FRAG = `
precision mediump float;
precision mediump sampler2D;
varying highp vec2 vUv;
varying highp vec2 vL;
varying highp vec2 vR;
varying highp vec2 vT;
varying highp vec2 vB;
uniform sampler2D uVelocity;
void main() {
  float L = texture2D(uVelocity, vL).x;
  float R = texture2D(uVelocity, vR).x;
  float T = texture2D(uVelocity, vT).y;
  float B = texture2D(uVelocity, vB).y;
  vec2 C = texture2D(uVelocity, vUv).xy;
  if (vL.x < 0.0) { L = -C.x; }
  if (vR.x > 1.0) { R = -C.x; }
  if (vT.y > 1.0) { T = -C.y; }
  if (vB.y < 0.0) { B = -C.y; }
  float div = 0.5 * (R - L + T - B);
  gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
}
`;

const CLEAR_FRAG = `
precision mediump float;
precision mediump sampler2D;
varying highp vec2 vUv;
uniform sampler2D uTexture;
uniform float value;
void main() {
  gl_FragColor = value * texture2D(uTexture, vUv);
}
`;

const PRESSURE_FRAG = `
precision mediump float;
precision mediump sampler2D;
varying highp vec2 vUv;
varying highp vec2 vL;
varying highp vec2 vR;
varying highp vec2 vT;
varying highp vec2 vB;
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
void main() {
  float L = texture2D(uPressure, vL).x;
  float R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x;
  float B = texture2D(uPressure, vB).x;
  float divergence = texture2D(uDivergence, vUv).x;
  float pressure = (L + R + B + T - divergence) * 0.25;
  gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
}
`;

const GRAD_SUB_FRAG = `
precision mediump float;
precision mediump sampler2D;
varying highp vec2 vUv;
varying highp vec2 vL;
varying highp vec2 vR;
varying highp vec2 vT;
varying highp vec2 vB;
uniform sampler2D uPressure;
uniform sampler2D uVelocity;
void main() {
  float L = texture2D(uPressure, vL).x;
  float R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x;
  float B = texture2D(uPressure, vB).x;
  vec2 velocity = texture2D(uVelocity, vUv).xy;
  velocity.xy -= vec2(R - L, T - B);
  gl_FragColor = vec4(velocity, 0.0, 1.0);
}
`;

const ADVECT_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
precision highp sampler2D;
#else
precision mediump float;
precision mediump sampler2D;
#endif
varying vec2 vUv;
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 texelSize;
uniform float dt;
uniform float dissipation;
void main() {
  vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
  vec4 result = texture2D(uSource, coord);
  float decay = 1.0 + dissipation * dt;
  gl_FragColor = result / decay;
}
`;

const DISPLAY_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
precision highp sampler2D;
#else
precision mediump float;
precision mediump sampler2D;
#endif
varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
uniform sampler2D uTexture;
uniform vec2 texelSize;
uniform float uShading;
uniform float uBloomEnabled;
uniform float uBloomIntensity;
uniform float uBloomThreshold;

vec3 linearToSrgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

// ±0.5 LSB rounding strictly at 8-bit framebuffer output — not a visible grain overlay.
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec3 c = max(texture2D(uTexture, vUv).rgb, vec3(0.0));

  if (uShading > 0.5) {
    vec3 lc = max(texture2D(uTexture, vL).rgb, vec3(0.0));
    vec3 rc = max(texture2D(uTexture, vR).rgb, vec3(0.0));
    vec3 tc = max(texture2D(uTexture, vT).rgb, vec3(0.0));
    vec3 bc = max(texture2D(uTexture, vB).rgb, vec3(0.0));
    float dx = length(rc) - length(lc);
    float dy = length(tc) - length(bc);
    vec3 n = normalize(vec3(dx, dy, length(texelSize) * 1.4));
    vec3 l = vec3(0.0, 0.0, 1.0);
    float diffuse = clamp(dot(n, l) + 0.7, 0.7, 1.0);
    c *= diffuse;
  }

  if (uBloomEnabled > 0.5 && uBloomIntensity > 0.001) {
    vec2 o = texelSize * 6.0;
    vec3 bloom = (
      max(texture2D(uTexture, vUv + vec2(o.x, 0.0)).rgb, vec3(0.0)) +
      max(texture2D(uTexture, vUv - vec2(o.x, 0.0)).rgb, vec3(0.0)) +
      max(texture2D(uTexture, vUv + vec2(0.0, o.y)).rgb, vec3(0.0)) +
      max(texture2D(uTexture, vUv - vec2(0.0, o.y)).rgb, vec3(0.0)) +
      max(texture2D(uTexture, vUv + o * 0.7).rgb, vec3(0.0)) +
      max(texture2D(uTexture, vUv - o * 0.7).rgb, vec3(0.0)) +
      max(texture2D(uTexture, vUv + vec2(o.x, -o.y) * 0.7).rgb, vec3(0.0)) +
      max(texture2D(uTexture, vUv + vec2(-o.x, o.y) * 0.7).rgb, vec3(0.0))
    ) * 0.125;
    float bl = max(bloom.r, max(bloom.g, bloom.b));
    float soft = smoothstep(uBloomThreshold * 0.5, uBloomThreshold + 0.35, bl);
    c += bloom * soft * uBloomIntensity * 0.85;
  }

  float lum = max(c.r, max(c.g, c.b));
  float alpha = clamp(1.0 - exp(-lum * 2.1), 0.0, 1.0);
  // Filmic shoulder so overlapping fluid streams glow warm gold instead of clipping white.
  vec3 mapped = c / (vec3(1.0) + c * 0.42);
  vec3 srgb = linearToSrgb(mapped);
  float dither = (ign(gl_FragCoord.xy) - 0.5) / 255.0;
  vec3 outColor = clamp(srgb + dither, vec3(0.0), vec3(1.0));
  gl_FragColor = vec4(outColor * alpha, alpha);
}
`;

type GLContext = WebGL2RenderingContext | WebGLRenderingContext;

type FBO = {
  texture: WebGLTexture;
  fbo: WebGLFramebuffer;
  width: number;
  height: number;
  texelSizeX: number;
  texelSizeY: number;
  attach: (id: number) => number;
};

type DoubleFBO = {
  width: number;
  height: number;
  texelSizeX: number;
  texelSizeY: number;
  read: FBO;
  write: FBO;
  swap: () => void;
};

type ProgramInfo = {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
};

const PRESSURE_ITERATIONS = 18;
const IDLE_TIMEOUT_MS = 9000;

// Warm GCB ember -> orange -> amber -> gold palette (linear RGB).
const PALETTE: Array<[number, number, number]> = [
  [1.0, 0.28, 0.02],
  [1.0, 0.54, 0.04],
  [0.92, 0.16, 0.015],
  [1.0, 0.74, 0.12],
  [0.98, 0.38, 0.025],
];

function compileShader(gl: GLContext, type: number, source: string, label: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn(`[CtaVortex] Shader compile error (${label}):`, gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: GLContext, vertShader: WebGLShader, fragSource: string, label: string): ProgramInfo | null {
  const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSource, label);
  if (!frag) return null;
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(frag);
    return null;
  }
  gl.attachShader(program, vertShader);
  gl.attachShader(program, frag);
  gl.bindAttribLocation(program, 0, "aPosition");
  gl.linkProgram(program);
  gl.deleteShader(frag);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn(`[CtaVortex] Program link error (${label}):`, gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  const uniforms: Record<string, WebGLUniformLocation | null> = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms };
}

function supportRenderTextureFormat(gl: GLContext, internalFormat: number, format: number, type: number): boolean {
  const texture = gl.createTexture();
  if (!texture) return false;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);

  const fbo = gl.createFramebuffer();
  if (!fbo) {
    gl.deleteTexture(texture);
    return false;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
  gl.deleteTexture(texture);
  return status === gl.FRAMEBUFFER_COMPLETE;
}

function getSupportedFormat(
  gl: GLContext,
  isWebGL2: boolean,
): { internalFormat: number; format: number; type: number; filtering: number } | null {
  if (isWebGL2) {
    const gl2 = gl as WebGL2RenderingContext;
    gl2.getExtension("EXT_color_buffer_float");
    gl2.getExtension("EXT_color_buffer_half_float");
    const linear = Boolean(gl2.getExtension("OES_texture_half_float_linear") || gl2.getExtension("OES_texture_float_linear"));
    const filtering = linear ? gl2.LINEAR : gl2.NEAREST;
    if (supportRenderTextureFormat(gl2, gl2.RGBA16F, gl2.RGBA, gl2.HALF_FLOAT)) {
      return { internalFormat: gl2.RGBA16F, format: gl2.RGBA, type: gl2.HALF_FLOAT, filtering };
    }
    if (supportRenderTextureFormat(gl2, gl2.RGBA32F, gl2.RGBA, gl2.FLOAT)) {
      return { internalFormat: gl2.RGBA32F, format: gl2.RGBA, type: gl2.FLOAT, filtering };
    }
    return null;
  }

  const halfFloat = gl.getExtension("OES_texture_half_float");
  const linearHalf = Boolean(gl.getExtension("OES_texture_half_float_linear"));
  if (halfFloat && supportRenderTextureFormat(gl, gl.RGBA, gl.RGBA, halfFloat.HALF_FLOAT_OES)) {
    return {
      internalFormat: gl.RGBA,
      format: gl.RGBA,
      type: halfFloat.HALF_FLOAT_OES,
      filtering: linearHalf ? gl.LINEAR : gl.NEAREST,
    };
  }

  const fullFloat = gl.getExtension("OES_texture_float");
  const linearFull = Boolean(gl.getExtension("OES_texture_float_linear"));
  if (fullFloat && supportRenderTextureFormat(gl, gl.RGBA, gl.RGBA, gl.FLOAT)) {
    return {
      internalFormat: gl.RGBA,
      format: gl.RGBA,
      type: gl.FLOAT,
      filtering: linearFull ? gl.LINEAR : gl.NEAREST,
    };
  }

  return null;
}

export function CtaVortex({ containerRef, config, splatSignal = 0 }: CtaVortexProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const configRef = useRef<FluidConfig>(config);
  const randomSplatsRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    if (splatSignal > 0) randomSplatsRef.current?.();
  }, [splatSignal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const params: WebGLContextAttributes = {
      alpha: true,
      depth: false,
      stencil: false,
      antialias: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
    };

    const gl2 = canvas.getContext("webgl2", params) as WebGL2RenderingContext | null;
    const isWebGL2 = Boolean(gl2);
    const gl: GLContext | null = gl2 ?? canvas.getContext("webgl", params);
    if (!gl) {
      console.warn("[CtaVortex] WebGL context unavailable.");
      return;
    }

    const fmt = getSupportedFormat(gl, isWebGL2);
    if (!fmt) {
      console.warn("[CtaVortex] No supported float/half-float render texture format.");
      return;
    }

    const vert = compileShader(gl, gl.VERTEX_SHADER, BASE_VERT, "base.vert");
    if (!vert) return;

    const splatProgram = createProgram(gl, vert, SPLAT_FRAG, "splat");
    const curlProgram = createProgram(gl, vert, CURL_FRAG, "curl");
    const vorticityProgram = createProgram(gl, vert, VORTICITY_FRAG, "vorticity");
    const divergenceProgram = createProgram(gl, vert, DIVERGENCE_FRAG, "divergence");
    const clearProgram = createProgram(gl, vert, CLEAR_FRAG, "clear");
    const pressureProgram = createProgram(gl, vert, PRESSURE_FRAG, "pressure");
    const gradSubProgram = createProgram(gl, vert, GRAD_SUB_FRAG, "gradSub");
    const advectProgram = createProgram(gl, vert, ADVECT_FRAG, "advect");
    const displayProgram = createProgram(gl, vert, DISPLAY_FRAG, "display");
    gl.deleteShader(vert);

    if (
      !splatProgram ||
      !curlProgram ||
      !vorticityProgram ||
      !divergenceProgram ||
      !clearProgram ||
      !pressureProgram ||
      !gradSubProgram ||
      !advectProgram ||
      !displayProgram
    ) {
      return;
    }

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);

    const idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);

    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);

    const blit = (target: FBO | null) => {
      if (target === null) {
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      } else {
        gl.viewport(0, 0, target.width, target.height);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      }
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    };

    const allFbos: FBO[] = [];

    const createFBO = (w: number, h: number, filter: number): FBO => {
      gl.activeTexture(gl.TEXTURE0);
      const texture = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt.internalFormat, w, h, 0, fmt.format, fmt.type, null);

      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      const obj: FBO = {
        texture,
        fbo,
        width: w,
        height: h,
        texelSizeX: 1 / w,
        texelSizeY: 1 / h,
        attach: (id: number) => {
          gl.activeTexture(gl.TEXTURE0 + id);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          return id;
        },
      };
      allFbos.push(obj);
      return obj;
    };

    const createDoubleFBO = (w: number, h: number, filter: number): DoubleFBO => {
      let fbo1 = createFBO(w, h, filter);
      let fbo2 = createFBO(w, h, filter);
      return {
        width: w,
        height: h,
        texelSizeX: fbo1.texelSizeX,
        texelSizeY: fbo1.texelSizeY,
        get read() {
          return fbo1;
        },
        set read(v: FBO) {
          fbo1 = v;
        },
        get write() {
          return fbo2;
        },
        set write(v: FBO) {
          fbo2 = v;
        },
        swap() {
          const temp = fbo1;
          fbo1 = fbo2;
          fbo2 = temp;
        },
      };
    };

    let rect = container.getBoundingClientRect();

    const getResolution = (resolution: number) => {
      const rw = Math.max(rect.width, 400);
      const rh = Math.max(rect.height, 200);
      let aspect = rw / rh;
      if (aspect < 1) aspect = 1 / aspect;
      const min = Math.round(resolution);
      const max = Math.round(resolution * aspect);
      return rw > rh ? { width: max, height: min } : { width: min, height: max };
    };

    const resizeCanvas = () => {
      rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resizeCanvas();
    const simRes = getResolution(configRef.current.simResolution);
    const dyeRes = getResolution(QUALITY_RES[configRef.current.quality]);

    const velocity = createDoubleFBO(simRes.width, simRes.height, fmt.filtering);
    const dye = createDoubleFBO(dyeRes.width, dyeRes.height, fmt.filtering);
    const divergence = createFBO(simRes.width, simRes.height, gl.NEAREST);
    const curl = createFBO(simRes.width, simRes.height, gl.NEAREST);
    const pressure = createDoubleFBO(simRes.width, simRes.height, gl.NEAREST);

    const resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(container);

    const bindProgram = (p: ProgramInfo) => {
      gl.useProgram(p.program);
    };

    let paletteIndex = 0;
    let colorMix = 0;
    const nextColor = (): [number, number, number] => {
      if (!configRef.current.colorful) return [1.0, 0.54, 0.04];
      const a = PALETTE[paletteIndex % PALETTE.length];
      const b = PALETTE[(paletteIndex + 1) % PALETTE.length];
      colorMix += 0.24;
      if (colorMix >= 1) {
        colorMix -= 1;
        paletteIndex = (paletteIndex + 1) % PALETTE.length;
      }
      return [a[0] + (b[0] - a[0]) * colorMix, a[1] + (b[1] - a[1]) * colorMix, a[2] + (b[2] - a[2]) * colorMix];
    };

    const splat = (x: number, y: number, dx: number, dy: number, color: [number, number, number]) => {
      const aspectRatio = canvas.width / Math.max(canvas.height, 1);
      // Map tuner's friendly 0.05..1.0 scale to shader Gaussian radius.
      let radius = (configRef.current.splatRadius / 100) * 1.45;
      if (aspectRatio > 1) radius *= aspectRatio;

      gl.disable(gl.BLEND);
      bindProgram(splatProgram);
      gl.uniform1i(splatProgram.uniforms.uTarget, velocity.read.attach(0));
      gl.uniform1f(splatProgram.uniforms.aspectRatio, aspectRatio);
      gl.uniform2f(splatProgram.uniforms.point, x, y);
      gl.uniform3f(splatProgram.uniforms.color, dx, dy, 0);
      gl.uniform1f(splatProgram.uniforms.radius, radius);
      blit(velocity.write);
      velocity.swap();

      gl.uniform1i(splatProgram.uniforms.uTarget, dye.read.attach(0));
      gl.uniform3f(splatProgram.uniforms.color, color[0], color[1], color[2]);
      gl.uniform1f(splatProgram.uniforms.radius, radius * 1.15);
      blit(dye.write);
      dye.swap();
    };

    const clearAll = () => {
      for (const f of allFbos) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f.fbo);
        gl.viewport(0, 0, f.width, f.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    };

    const step = (dt: number) => {
      const cfg = configRef.current;
      gl.disable(gl.BLEND);

      bindProgram(curlProgram);
      gl.uniform2f(curlProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
      gl.uniform1i(curlProgram.uniforms.uVelocity, velocity.read.attach(0));
      blit(curl);

      bindProgram(vorticityProgram);
      gl.uniform2f(vorticityProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
      gl.uniform1i(vorticityProgram.uniforms.uVelocity, velocity.read.attach(0));
      gl.uniform1i(vorticityProgram.uniforms.uCurl, curl.attach(1));
      gl.uniform1f(vorticityProgram.uniforms.curl, cfg.vorticity);
      gl.uniform1f(vorticityProgram.uniforms.dt, dt);
      blit(velocity.write);
      velocity.swap();

      bindProgram(divergenceProgram);
      gl.uniform2f(divergenceProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
      gl.uniform1i(divergenceProgram.uniforms.uVelocity, velocity.read.attach(0));
      blit(divergence);

      bindProgram(clearProgram);
      gl.uniform1i(clearProgram.uniforms.uTexture, pressure.read.attach(0));
      gl.uniform1f(clearProgram.uniforms.value, cfg.pressure);
      blit(pressure.write);
      pressure.swap();

      bindProgram(pressureProgram);
      gl.uniform2f(pressureProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
      gl.uniform1i(pressureProgram.uniforms.uDivergence, divergence.attach(0));
      for (let i = 0; i < PRESSURE_ITERATIONS; i++) {
        gl.uniform1i(pressureProgram.uniforms.uPressure, pressure.read.attach(1));
        blit(pressure.write);
        pressure.swap();
      }

      bindProgram(gradSubProgram);
      gl.uniform2f(gradSubProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
      gl.uniform1i(gradSubProgram.uniforms.uPressure, pressure.read.attach(0));
      gl.uniform1i(gradSubProgram.uniforms.uVelocity, velocity.read.attach(1));
      blit(velocity.write);
      velocity.swap();

      bindProgram(advectProgram);
      gl.uniform2f(advectProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
      const velocityId = velocity.read.attach(0);
      gl.uniform1i(advectProgram.uniforms.uVelocity, velocityId);
      gl.uniform1i(advectProgram.uniforms.uSource, velocityId);
      gl.uniform1f(advectProgram.uniforms.dt, dt);
      gl.uniform1f(advectProgram.uniforms.dissipation, cfg.velocityDiffusion);
      blit(velocity.write);
      velocity.swap();

      gl.uniform1i(advectProgram.uniforms.uVelocity, velocity.read.attach(0));
      gl.uniform1i(advectProgram.uniforms.uSource, dye.read.attach(1));
      gl.uniform1f(advectProgram.uniforms.dissipation, cfg.densityDiffusion);
      blit(dye.write);
      dye.swap();
    };

    const render = () => {
      const cfg = configRef.current;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      bindProgram(displayProgram);
      gl.uniform1i(displayProgram.uniforms.uTexture, dye.read.attach(0));
      gl.uniform2f(displayProgram.uniforms.texelSize, 1 / dye.width, 1 / dye.height);
      gl.uniform1f(displayProgram.uniforms.uShading, cfg.shading ? 1 : 0);
      gl.uniform1f(displayProgram.uniforms.uBloomEnabled, cfg.bloomEnabled ? 1 : 0);
      gl.uniform1f(displayProgram.uniforms.uBloomIntensity, cfg.bloomIntensity);
      gl.uniform1f(displayProgram.uniforms.uBloomThreshold, cfg.bloomThreshold);
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    };

    let lastTime = 0;
    let lastActive = 0;
    let frame = 0;
    let pointerActive = false;
    let prevX = 0;
    let prevY = 0;

    const tick = (now: number) => {
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.016666) : 0.016666;
      lastTime = now;

      if (!configRef.current.paused) {
        step(dt);
      }
      render();

      if (configRef.current.paused || now - lastActive < IDLE_TIMEOUT_MS) {
        frame = requestAnimationFrame(tick);
      } else {
        frame = 0;
        lastTime = 0;
        clearAll();
      }
    };

    const wake = (now: number) => {
      lastActive = now;
      if (!frame) frame = requestAnimationFrame(tick);
    };

    randomSplatsRef.current = () => {
      const count = 6 + Math.floor(Math.random() * 5);
      for (let i = 0; i < count; i++) {
        const color = nextColor();
        const x = 0.08 + Math.random() * 0.84;
        const y = 0.12 + Math.random() * 0.76;
        const dx = 900 * (Math.random() - 0.5);
        const dy = 900 * (Math.random() - 0.5);
        splat(x, y, dx, dy, [color[0] * 1.15, color[1] * 1.15, color[2] * 1.15]);
      }
      wake(performance.now());
    };

    const onMove = (event: PointerEvent) => {
      rect = container.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      const x = (event.clientX - rect.left) / rect.width;
      const y = 1 - (event.clientY - rect.top) / rect.height;

      let rawDx = 0;
      let rawDy = 0;
      if (!pointerActive) {
        pointerActive = true;
        prevX = x;
        prevY = y;
        rawDx = 0.01;
        rawDy = 0.004;
      } else {
        rawDx = x - prevX;
        rawDy = y - prevY;
        prevX = x;
        prevY = y;
      }

      if (Math.abs(rawDx) < 0.0002 && Math.abs(rawDy) < 0.0002) return;

      const aspectRatio = canvas.width / Math.max(canvas.height, 1);
      const dx = aspectRatio < 1 ? rawDx * aspectRatio : rawDx;
      const dy = aspectRatio > 1 ? rawDy / aspectRatio : rawDy;

      const color = nextColor();
      const speedScale = Math.min(Math.hypot(dx, dy) * 28 + 0.55, 1.35);
      const force = configRef.current.splatForce;
      splat(x, y, dx * force, dy * force, [
        color[0] * speedScale,
        color[1] * speedScale,
        color[2] * speedScale,
      ]);

      wake(performance.now());
    };

    const onDown = (event: PointerEvent) => {
      rect = container.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      const x = (event.clientX - rect.left) / rect.width;
      const y = 1 - (event.clientY - rect.top) / rect.height;
      pointerActive = true;
      prevX = x;
      prevY = y;

      const angle = Math.random() * Math.PI * 2;
      const mag = 640;
      const color = nextColor();
      splat(x, y, Math.cos(angle) * mag, Math.sin(angle) * mag, [color[0] * 1.25, color[1] * 1.25, color[2] * 1.25]);
      wake(performance.now());
    };

    const onLeave = () => {
      pointerActive = false;
    };

    const onScroll = () => {
      rect = container.getBoundingClientRect();
    };

    container.addEventListener("pointermove", onMove);
    container.addEventListener("pointerdown", onDown);
    container.addEventListener("pointerleave", onLeave);
    container.addEventListener("pointercancel", onLeave);
    window.addEventListener("blur", onLeave);
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      randomSplatsRef.current = null;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      container.removeEventListener("pointermove", onMove);
      container.removeEventListener("pointerdown", onDown);
      container.removeEventListener("pointerleave", onLeave);
      container.removeEventListener("pointercancel", onLeave);
      window.removeEventListener("blur", onLeave);
      window.removeEventListener("scroll", onScroll);

      for (const f of allFbos) {
        gl.deleteFramebuffer(f.fbo);
        gl.deleteTexture(f.texture);
      }
      gl.deleteBuffer(quadBuf);
      gl.deleteBuffer(idxBuf);
      [
        splatProgram,
        curlProgram,
        vorticityProgram,
        divergenceProgram,
        clearProgram,
        pressureProgram,
        gradSubProgram,
        advectProgram,
        displayProgram,
      ].forEach((p) => gl.deleteProgram(p.program));
    };
  }, [containerRef, config.quality, config.simResolution]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-0 size-full"
    />
  );
}
