"use client";

import { useLayoutEffect, useRef } from "react";
import { gsapNow } from "@/lib/motion";

/**
 * A number that rolls to its new value when a slider or answer changes it, after the CountUp idea in
 * React Bits, on GSAP. The real figure is always what React renders; only changes are animated.
 */
export default function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(value);

  useLayoutEffect(() => {
    const el = ref.current;
    const from = last.current;
    last.current = value;
    const gsap = gsapNow();
    if (!el || !gsap || from === value) return;
    const n = { v: from };
    const tween = gsap.to(n, {
      v: value,
      duration: 0.6,
      ease: "power2.out",
      onUpdate: () => {
        el.textContent = format(Math.round(n.v));
      },
      onComplete: () => {
        el.textContent = format(value);
      },
    });
    return () => {
      tween.kill();
      el.textContent = format(value);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return <span ref={ref}>{format(value)}</span>;
}
