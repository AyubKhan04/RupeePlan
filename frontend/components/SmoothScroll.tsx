"use client";

import { useEffect } from "react";
import { loadGsap, reducedMotion } from "@/lib/motion";

/** Lenis smooth scrolling for mouse wheels, and an early fetch of GSAP. Touch scrolling stays the phone's own. */
export default function SmoothScroll() {
  useEffect(() => {
    if (reducedMotion()) return;
    let lenis: { destroy: () => void } | undefined;
    let gone = false;
    const start = () => {
      loadGsap();
      if (!window.matchMedia("(pointer: fine)").matches) return;
      import("lenis")
        .then(({ default: Lenis }) => {
          if (!gone) lenis = new Lenis({ autoRaf: true, lerp: 0.14, anchors: true });
        })
        .catch(() => {});
    };
    const id = window.setTimeout(start, 300);
    return () => {
      gone = true;
      window.clearTimeout(id);
      lenis?.destroy();
    };
  }, []);
  return null;
}
