import Image from "next/image";
import type { ThemedIcon } from "@/content/landing";

type IconProps = {
  /** One file for both themes, or a light/dark pair. */
  src: string | ThemedIcon;
  /** The SVG's own width, from its root attributes. */
  width: number;
  /** The SVG's own height. Defaults to the width for square icons. */
  height?: number;
  className?: string;
  alt?: string;
};

/**
 * Renders a Figma-exported SVG at its native size. A light/dark pair renders
 * both files and lets CSS show the one that matches the theme, so the icon is
 * right on first paint with no client-side theme check.
 */
export function Icon({ src, width, height = width, className = "", alt = "" }: IconProps) {
  const common = { width, height, unoptimized: true } as const;
  if (typeof src === "string") {
    return <Image src={src} alt={alt} {...common} className={`shrink-0 ${className}`} />;
  }
  return (
    <>
      <Image src={src.light} alt={alt} {...common} className={`shrink-0 dark:hidden ${className}`} />
      <Image src={src.dark} alt={alt} {...common} className={`hidden shrink-0 dark:block ${className}`} />
    </>
  );
}
