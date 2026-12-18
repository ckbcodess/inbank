"use client";

import React, { createContext, useContext, useRef, useState, useCallback } from "react";
import { motion, useMotionValue, useSpring, useTransform, useMotionTemplate, type MotionValue } from "framer-motion";

interface TiltContextType {
  glareX: MotionValue<string>;
  glareY: MotionValue<string>;
  springX: MotionValue<number>;
  springY: MotionValue<number>;
  isHovered: boolean;
}

const TiltContext = createContext<TiltContextType | null>(null);
export const useTiltContext = () => useContext(TiltContext);

interface TiltCard3DProps {
  children: React.ReactNode;
  className?: string;
  maxRotation?: number; // Maximum tilt angle in degrees, default 12
  /** The moving light across the card and its logo. Off gives a plain tilt. Default on. */
  sheen?: boolean;
}

export function TiltCard3D({
  children,
  className = "",
  maxRotation = 12,
  sheen = true,
}: TiltCard3DProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);

  // Normalized mouse coordinates from -1 to 1
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  // Weighted spring physics for physical mass and smooth inertia
  const springConfig = { stiffness: 130, damping: 24, mass: 1.4 };
  const springX = useSpring(x, springConfig);
  const springY = useSpring(y, springConfig);

  // Rotation transforms: Y movement drives rotateX (inverted), X movement drives rotateY
  const rotateX = useTransform(springY, [-1, 1], [maxRotation, -maxRotation]);
  const rotateY = useTransform(springX, [-1, 1], [-maxRotation, maxRotation]);

  // Dynamic specular glare position tracking mouse
  const glareX = useTransform(springX, [-1, 1], ["0%", "100%"]);
  const glareY = useTransform(springY, [-1, 1], ["0%", "100%"]);

  const overlaySheen = useMotionTemplate`radial-gradient(circle 520px at ${glareX} ${glareY}, rgba(255,255,255,0.7) 0%, rgba(255,255,255,0.25) 30%, rgba(255,255,255,0.06) 60%, transparent 80%)`;
  const colorDodgeSheen = useMotionTemplate`radial-gradient(circle 320px at ${glareX} ${glareY}, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.15) 40%, transparent 75%)`;
  const borderSpecular = useMotionTemplate`radial-gradient(circle 380px at ${glareX} ${glareY}, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.35) 30%, rgba(255,255,255,0.08) 65%, transparent 100%)`;

  const pressed = useRef(false);

  const track = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();

      // Position relative to the card's centre, from -1 to 1 (clamped: a finger can drag past the edge).
      const clamp = (n: number) => Math.max(-1, Math.min(1, n));
      x.set(clamp(((e.clientX - rect.left) / rect.width - 0.5) * 2));
      y.set(clamp(((e.clientY - rect.top) / rect.height - 0.5) * 2));
    },
    [x, y]
  );

  const release = useCallback(() => {
    pressed.current = false;
    setIsHovered(false);
    x.set(0);
    y.set(0);
  }, [x, y]);

  // Mouse tilts on hover. Touch and pen tilt while dragging, then spring back on release.
  const handlePointerEnter = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") setIsHovered(true);
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse") return;
      pressed.current = true;
      setIsHovered(true);
      track(e);
    },
    [track]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse" || pressed.current) track(e);
    },
    [track]
  );

  // A mouse click must not end the hover: only a finger or pen lifting does. (Releasing on mouse-up used to switch the
  // spotlight off until the pointer left the card and came back.)
  const handlePointerEnd = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== "mouse") release();
    },
    [release]
  );

  const handlePointerLeave = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse") release();
    },
    [release]
  );

  return (
    <TiltContext.Provider value={{ glareX, glareY, springX, springY, isHovered: sheen && isHovered }}>
      <div
        ref={cardRef}
        onPointerEnter={handlePointerEnter}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={handlePointerLeave}
        className={`relative select-none cursor-default touch-pan-y [perspective:1000px] ${className}`}
      >
        <motion.div
          style={{
            rotateX,
            rotateY,
            transformStyle: "preserve-3d",
          }}
          className="relative size-full rounded-3xl overflow-hidden"
        >
          {children}

          {sheen && (
            <>
          {/* Dynamic Specular Card Sheen (Overlay reflection) with enhanced blur diffusion */}
          <motion.div
            className="pointer-events-none absolute -inset-1.5 rounded-3xl mix-blend-overlay blur-[20px] transition-opacity duration-fast z-10"
            style={{
              opacity: isHovered ? 0.55 : 0,
              background: overlaySheen,
            }}
          />

          {/* Core Specular Sheen (Color-Dodge) with smooth silky blur */}
          <motion.div
            className="pointer-events-none absolute -inset-1.5 rounded-3xl mix-blend-color-dodge blur-[28px] transition-opacity duration-fast z-10"
            style={{
              opacity: isHovered ? 0.35 : 0,
              background: colorDodgeSheen,
            }}
          />
            </>
          )}

          {/* 1.5px Base Ambient Rim Stroke */}
          <div
            className="pointer-events-none absolute inset-0 rounded-3xl z-20 transition-opacity duration-fast"
            style={{
              boxShadow: "inset 0 0 0 1.5px rgba(255, 255, 255, 0.14)",
            }}
          />

          {/* 1.5px Dynamic Light-Reactive Specular Stroke (Tracks mouse glare position) */}
          {sheen && (
          <motion.div
            className="pointer-events-none absolute inset-0 rounded-3xl p-[1.5px] z-20"
            style={{
              background: borderSpecular,
              WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
              WebkitMaskComposite: "xor",
              maskComposite: "exclude",
              opacity: isHovered ? 1 : 0.45,
              transition: "opacity 0.25s ease-settle",
            }}
          />
          )}
        </motion.div>
      </div>
    </TiltContext.Provider>
  );
}
