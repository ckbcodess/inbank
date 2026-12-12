"use client";

import { useId } from "react";
import { motion } from "framer-motion";

/**
 * The GCB soaring golden eagle with its letters, drawn once for every place the brand moment appears (payment sent,
 * cash-out code, card request). A specular sheen crosses the eagle on mount; `still` leaves it out, for a picture that must
 * not change (the payment success splash the wave carries away). Size it with `className`; each instance gets its own
 * mask ids, so two on one page never collide.
 */
export function GcbEagleEmblem({ className, idPrefix, still = false }: { className?: string; idPrefix?: string; still?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const prefix = idPrefix ?? `gcb-eagle-${uid}`;
  const maskId = `${prefix}-mask`;
  const sheenGradId = `${prefix}-sheen-grad`;

  const pathG =
    "M16.1982 23.3605L15.8649 24.9513C15.8649 24.9513 15.845 25.1151 15.6172 25.0229C15.6172 25.0229 14.4792 24.6241 14.1458 24.5733C14.1458 24.5733 13.4876 24.4112 12.8343 24.4112C12.8343 24.4112 11.639 24.3402 10.8084 24.7998C10.8084 24.7998 9.98927 25.1654 9.59387 26.1433C9.59387 26.1433 8.98147 27.7128 9.87475 29.129C9.87475 29.129 10.6131 30.4246 12.6468 30.3642C12.6468 30.3642 13.3737 30.3938 14.2242 30.1276C14.2242 30.1276 14.4406 30.0702 14.4123 29.7413V28.5084C14.4123 28.5084 14.4303 28.2742 14.132 28.2742H12.428C12.428 28.2742 12.2412 28.2949 12.2219 28.0807L11.9398 26.7751H16.8618V31.0659C16.8618 31.0659 15.2435 31.9952 12.4696 31.9952C12.4696 31.9952 8.6602 32.2183 7.12258 29.6094C7.12258 29.6094 5.84535 27.6217 7.07014 25.2471C7.07014 25.2471 7.8266 23.6498 10.1454 23.0251C10.1454 23.0251 11.2731 22.7115 12.5534 22.7104C12.5534 22.7104 14.4635 22.6577 16.1982 23.3605Z";
  const pathC =
    "M17.5487 27.4664C17.4748 24.8272 19.646 23.6454 19.646 23.6454C20.3366 23.2173 21.6506 22.7095 23.4673 22.7095C25.2829 22.7095 26.6296 23.2599 26.6296 23.2599L26.3061 24.868C26.3061 24.868 26.2431 25.0726 26.0753 24.9703C26.0753 24.9703 24.9697 24.3998 23.7375 24.4205C23.7375 24.4205 22.1316 24.3182 21.1296 25.3581C21.1296 25.3581 20.3826 26.0919 20.3984 27.4558C20.3984 27.4558 20.419 29.1154 21.7548 29.8189C21.7548 29.8189 22.5265 30.2872 23.7175 30.2872C23.7175 30.2872 25.0018 30.3079 26.2843 29.6149C26.2843 29.6149 26.4521 29.5138 26.4933 29.6758L26.8374 31.346C26.8374 31.346 25.4707 31.9993 23.4037 31.9993C23.4037 31.9993 21.2756 32.0602 19.5436 31.0002C19.5436 31.0002 18.541 30.3682 18.06 29.4009C18.06 29.4009 17.5808 28.5768 17.5487 27.4664Z";
  const pathB =
    "M36.5749 27.7337C35.9083 27.1215 34.6991 26.9378 34.6991 26.9378C35.2521 26.7943 35.8249 26.4672 35.8249 26.4672C36.7417 25.9007 36.6994 25.0194 36.6994 25.0194C36.7193 24.0588 36.0951 23.5888 36.0951 23.5888C35.0563 22.6549 32.7641 22.7106 32.7641 22.7106H28.05C27.8928 22.6952 27.8711 22.8486 27.8711 22.8486V31.511C27.8711 31.6758 28.0167 31.6551 28.0167 31.6551H32.7853C34.5752 31.6551 35.5446 31.2052 35.5446 31.2052C37.3031 30.5 37.1586 29.1642 37.1586 29.1642C37.21 28.2451 36.5749 27.7337 36.5749 27.7337ZM33.67 26.1211C33.67 26.1211 33.2651 26.4127 32.4312 26.3955H30.5572V24.1601V24.1512H32.5563C32.5563 24.1512 33.2845 24.1459 33.6603 24.3853C33.6603 24.3853 34.1903 24.6307 34.1903 25.2221C34.1903 25.2221 34.2423 25.743 33.67 26.1211ZM33.9305 29.9193C33.9305 29.9193 33.4929 30.2102 32.5774 30.2114H30.5572V27.6987V27.6868H32.7122C32.7122 27.6868 33.4718 27.6779 33.9045 27.9517C33.9045 27.9517 34.4767 28.2261 34.4767 28.8916C34.4767 28.8916 34.5752 29.5506 33.9305 29.9193Z";
  const pathEagle =
    "M33.377 4.70443C33.377 4.70443 30.0345 6.93938 24.271 8.92316C20.6754 10.1624 16.3994 10.7276 16.4024 10.7312C15.7226 11.7982 14.6956 12.2619 13.9085 12.4626C14.7122 12.4798 15.2657 12.538 15.2657 12.538C16.5387 12.7061 16.2637 13.2351 16.2637 13.2351C16.7983 13.3919 17.1752 13.5843 17.1752 13.5843C17.9948 13.947 17.0075 14.887 17.0075 14.887C17.017 14.4826 16.6744 14.3918 16.6744 14.3918C16.3917 14.298 16.0012 14.3579 16.0012 14.3579C15.2906 14.4399 14.4876 14.8793 14.4876 14.8793C13.5115 15.3774 12.8412 15.8495 12.8412 15.8495C12.1164 16.2912 11.4064 16.8031 11.4064 16.8031C10.358 14.7949 11.4336 12.7506 11.5717 12.5042C7.63773 11.7733 7.63121 7.65131 7.63121 7.65131C7.62707 3.78528 10.2217 0 10.2312 0C9.2367 0.0552205 7.86116 0.297478 7.28689 0.513017L5.96706 4.49127L6.01981 0.898373C5.35841 1.12044 4.87599 1.38408 4.58619 1.56221L3.59588 5.16282L3.51231 2.15716C2.93033 2.55914 2.77506 2.72599 2.522 3.05138L1.84342 6.06179L1.24899 5.02032C-1.71543 10.23 1.52754 17.8439 1.52754 17.8439L4.76576 17.8392L1.18143 20.0266C0.907626 20.7267 0.707311 21.4143 0.655751 22.0532L2.28553 21.7385L0.700792 23.2389C0.768947 23.6955 0.889847 24.1248 1.04631 24.5203L2.63164 23.1386L1.38471 25.237C2.02536 26.4417 2.8687 27.1833 2.8687 27.1833C4.18793 20.9488 9.31848 18.4716 9.31848 18.4716L9.31907 20.9595C22.1114 19.6009 26.8763 16.2912 29.3168 13.9221L27.5495 13.3669L30.4683 12.6497C30.7984 12.3171 31.1309 11.8308 31.3508 11.4324L28.4812 11.2139L31.8462 10.4379C32.0767 10.1166 32.3843 9.36433 32.507 9.05557L28.8119 9.27942L32.8371 7.56224C33.2099 6.27495 33.377 4.70443 33.377 4.70443Z";

  return (
    <svg
      viewBox="0 0 38 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        {/* Precise SVG Mask matching silhouette of the GCB emblem */}
        <mask id={maskId}>
          <path fill="#FFFFFF" fillRule="evenodd" clipRule="evenodd" d={pathG} />
          <path fill="#FFFFFF" fillRule="evenodd" clipRule="evenodd" d={pathC} />
          <path fill="#FFFFFF" fillRule="evenodd" clipRule="evenodd" d={pathB} />
          <path fill="#FFFFFF" fillRule="evenodd" clipRule="evenodd" d={pathEagle} />
        </mask>
        {/* Specular White Sheen Beam Gradient */}
        <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="30%" stopColor="#FFFFFF" stopOpacity="0.4" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="70%" stopColor="#FFFFFF" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Letters G, C, B — crisp charcoal in light mode, clean white in dark mode */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d={pathG}
        className="fill-foreground transition-colors"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d={pathC}
        className="fill-foreground transition-colors"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d={pathB}
        className="fill-foreground transition-colors"
      />

      {/* Soaring Golden Eagle */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d={pathEagle}
        className="fill-primary"
      />

      {/* Specular White Sheen Passing Across the Eagle */}
      {!still && (
      <g mask={`url(#${maskId})`}>
        <g transform="rotate(22 19 16)">
          <motion.rect
            y="-18"
            width="20"
            height="65"
            fill={`url(#${sheenGradId})`}
            initial={{ x: -45 }}
            animate={{ x: 55 }}
            transition={{
              delay: 0.15,
              duration: 0.8,
              ease: [0.22, 1, 0.36, 1],
            }}
          />
        </g>
      </g>
      )}
    </svg>
  );
}
