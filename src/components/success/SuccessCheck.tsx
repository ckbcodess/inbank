"use client";

import { motion } from "framer-motion";

/**
 * The success mark: a green disc with a white tick that draws itself on, after the disc springs in. Shared by the
 * payment success screen and the business request submitted screen, so every success reads the same (PATTERNS §18).
 */
export function SuccessCheck({ compact = false }: { compact?: boolean }) {
  const disc = compact ? "size-16" : "size-[88px]";
  const tick = compact ? 30 : 48;
  return (
    <motion.div
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{
        type: "spring",
        stiffness: 280,
        damping: 22,
        mass: 0.85,
      }}
      className={`group relative z-10 flex ${disc} items-center justify-center rounded-full bg-success text-white select-none`}
    >
      <svg
        width={tick}
        height={tick}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible relative z-10"
      >
        <motion.path
          d="M12 24.5L20.5 33L36 15"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{
            pathLength: { duration: 0.34, delay: 0.08, ease: "easeOut" },
            opacity: { duration: 0.08, delay: 0.08 },
          }}
        />
      </svg>
    </motion.div>
  );
}
