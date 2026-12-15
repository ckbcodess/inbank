/**
 * A film page holds every animation while its <html> has this class
 * (see the styles in public/hero-film).
 */
const HOLD = "hold";

const isPlaying = (film: Document | null | undefined): film is Document =>
  Boolean(film?.defaultView) && !film!.documentElement.classList.contains(HOLD);

/**
 * Starts `next`. If `previous` is already playing, `next` takes over from the
 * exact moment it has reached and `previous` is held. The light and dark films
 * have the same animated elements in the same order, so their animations pair
 * up by position. If they ever stop matching, `next` plays from the beginning.
 */
export function handOverFilm(next: Document, previous?: Document | null) {
  const from = isPlaying(previous) ? previous.getAnimations() : [];
  next.documentElement.classList.remove(HOLD);
  if (from.length === 0) return;

  const to = next.getAnimations();
  const nameOf = (animation: Animation) => (animation as CSSAnimation).animationName;
  const matches = to.length === from.length && to.every((animation, i) => nameOf(animation) === nameOf(from[i]));
  if (matches) {
    const times = from.map((animation) => animation.currentTime);
    to.forEach((animation, i) => {
      animation.currentTime = times[i];
    });
  }
  previous!.documentElement.classList.add(HOLD);
}
