// Movement is an extra. GSAP is fetched after the page is usable, and never for people who ask for
// less motion, so nothing on the site may depend on an animation having run.
type Gsap = typeof import("gsap").gsap;

let loaded: Gsap | null = null;
let loading: Promise<Gsap | null> | null = null;

export const reducedMotion = () => typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function loadGsap(): Promise<Gsap | null> {
  if (reducedMotion()) return Promise.resolve(null);
  loading ??= import("gsap").then((x) => (loaded = x.gsap)).catch(() => null);
  return loading;
}

/** GSAP if it has already arrived, else null. Use this where waiting for it would cause a visible jump. */
export const gsapNow = (): Gsap | null => (reducedMotion() ? null : loaded);
