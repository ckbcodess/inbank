import { snapshot, type CaptureFunction } from "distortion-waves";

/**
 * The distortion-waves picture, as the package takes it, plus every element's border widths written out.
 *
 * The package's own capture writes only the computed styles that differ from a blank element's. Tailwind's base
 * style gives every element `border: 0 solid`, so `border-style: solid` differs and is written, while
 * `border-width: 0px` matches and is left out. The picture then draws each element with the default 3px border in
 * `--border` grey: boxes around every block while the wave passes. Writing the real widths keeps them at 0.
 *
 * A custom capture replaces the package's whole capture, so this also does the two things the package's does (see
 * `capture()` in its source): the root is drawn at the picture's corner whatever its own position (a `position: fixed`
 * root otherwise carries the sidebar and header offset into the picture), and the view being pictured is drawn visible
 * (the view not showing sits at opacity 0, and without this its picture is blank).
 *
 * `::before` / `::after` with content are out of reach here: a pseudo-element inside a wave view needs
 * `border-style: none` (`after:border-none`) so it matches the blank element and nothing is written.
 */
export const captureWithBorders: CaptureFunction = async ({ element, slot, width, height, scale, background, ignore }) => {
  const view = element.querySelector(`:scope > [data-dw-layer="${slot}"]`);
  const root = rootAtOrigin(element);
  const force = (el: Element): Record<string, string> | undefined => {
    if (el === element) return { ...borderWidths(el), ...root };
    if (el === view) return { ...borderWidths(el), opacity: "1", visibility: "visible" };
    return borderWidths(el);
  };
  const picture = await snapshot(element, { width, height, scale, background, skip: ignore, force });
  return picture.canvas;
};

/** The package's own root override: its border box at the picture's corner, nothing moving or clipping it. */
function rootAtOrigin(root: HTMLElement): Record<string, string> {
  const cs = getComputedStyle(root);
  return {
    "border-radius": "0",
    position: "absolute",
    left: `${-(parseFloat(cs.borderLeftWidth) || 0)}px`,
    top: `${-(parseFloat(cs.borderTopWidth) || 0)}px`,
    right: "auto",
    bottom: "auto",
    margin: "0",
    transform: "none",
    translate: "none",
    rotate: "none",
    scale: "none",
    opacity: "1",
    visibility: "visible",
    width: `${root.offsetWidth}px`,
    height: `${root.offsetHeight}px`,
    "box-sizing": "border-box",
    "min-width": "0",
    "min-height": "0",
    "max-width": "none",
    "max-height": "none",
  };
}

function borderWidths(el: Element): Record<string, string> | undefined {
  const cs = getComputedStyle(el);
  if (
    cs.borderTopStyle === "none" &&
    cs.borderRightStyle === "none" &&
    cs.borderBottomStyle === "none" &&
    cs.borderLeftStyle === "none"
  ) {
    return undefined;
  }
  return {
    "border-top-width": cs.borderTopWidth,
    "border-right-width": cs.borderRightWidth,
    "border-bottom-width": cs.borderBottomWidth,
    "border-left-width": cs.borderLeftWidth,
  };
}
