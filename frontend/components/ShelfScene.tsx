"use client";

import { useEffect, useRef } from "react";
import { loadGsap } from "@/lib/motion";

// Three gullaks (clay money pots) on a shelf, one for each plan. A coin drops into every pot each
// time a question is answered. At night a diya is lit beside them.

const BODY = "M-46 0C-66-6-116-52-116-110C-116-168-66-203-22-210L22-210C66-203 116-168 116-110C116-52 66-6 46 0Z";
const KNOB = "M-24-206C-24-219-13-222-13-231C-13-247 13-247 13-231C13-222 24-219 24-206Z";

/** A painted band that follows the pot's curve: y is its height at the sides, `sag` how far it dips in front. */
const band = (y: number, sag = 22) => `M-122 ${y}Q0 ${y + sag * 2} 122 ${y}`;
const along = (y: number, n: number, sag = 22) =>
  Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n;
    return { x: -122 + 244 * t, y: (1 - t) ** 2 * y + 2 * (1 - t) * t * (y + sag * 2) + t * t * y };
  });

function Pot({ id, x, w, h, children }: { id: string; x: number; w: number; h: number; children: React.ReactNode }) {
  return (
    <g transform={`translate(${x} 330)`}>
      <ellipse cx={14 * w} cy="3" rx={92 * w} ry="9" fill="#000" opacity="0.28" />
      <g className="coin" opacity="0">
        <circle r="17" cy={-300 * h} fill="#f4ae2b" stroke="#a8690c" strokeWidth="2.5" />
        <circle r="11.5" cy={-300 * h} fill="none" stroke="#a8690c" strokeWidth="1.8" />
      </g>
      <g className="pot">
        <g transform={`scale(${w} ${h})`}>
          <clipPath id={`pot-${id}`}><path d={BODY} /></clipPath>
          <path d={KNOB} fill="var(--clay)" />
          <path d="M2-242C13-242 13-236 13-231C13-222 24-219 24-206L6-206C8-219 4-224 2-242Z" fill="var(--clay-dark)" opacity="0.75" />
          <path d={BODY} fill="var(--clay)" />
          <g clipPath={`url(#pot-${id})`}>
            {children}
            {/* Shade side, then a soft edge of light on the window side */}
            <path d="M58-216C104-150 92-56 14 6L130 6L130-216Z" fill="#3a0f06" opacity="0.27" />
            <path d="M-100-122C-98-154-78-178-52-189" fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="7" strokeLinecap="round" />
          </g>
          <path d="M-30-184Q0-177 30-184L30-175Q0-168-30-175Z" fill="#2b0c05" />
        </g>
      </g>
    </g>
  );
}

const Dots = ({ y, n, r, fill, sag }: { y: number; n: number; r: number; fill: string; sag?: number }) => (
  <>{along(y, n, sag).map((p) => <circle key={p.x} cx={p.x} cy={p.y} r={r} fill={fill} />)}</>
);

export default function ShelfScene({ step }: { step: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const seen = useRef(-1);

  useEffect(() => {
    if (step <= seen.current) {
      seen.current = step;
      return;
    }
    seen.current = step;
    const svg = ref.current;
    let stop: (() => void) | undefined;
    let gone = false;
    loadGsap().then((gsap) => {
      if (!gsap || !svg || gone) return;
      const coins = svg.querySelectorAll(".coin");
      const pots = svg.querySelectorAll(".pot");
      const tl = gsap.timeline();
      coins.forEach((coin, i) => {
        const at = i * 0.14;
        const fall = 118 * [0.86, 1, 1.12][i];
        tl.set(coin, { y: -70, scaleX: 1, opacity: 1, transformOrigin: "50% 50%" }, at)
          .to(coin, { y: fall, duration: 0.5, ease: "power2.in" }, at)
          .to(coin, { scaleX: 0.25, duration: 0.42 }, at + 0.06)
          .set(coin, { opacity: 0 }, at + 0.5)
          .fromTo(pots[i], { scaleY: 0.955, scaleX: 1.02, transformOrigin: "50% 100%" }, { scaleY: 1, scaleX: 1, duration: 0.7, ease: "elastic.out(1.1, 0.4)" }, at + 0.5);
      });
      stop = () => tl.progress(1).kill();
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, [step]);

  return (
    <svg ref={ref} className="shelf-scene" viewBox="0 40 960 318" aria-hidden="true" focusable="false">
      {/* Diya glow, night only */}
      <radialGradient id="glow">
        <stop offset="0" stopColor="#f4ae2b" stopOpacity="0.42" />
        <stop offset="0.45" stopColor="#f4ae2b" stopOpacity="0.13" />
        <stop offset="1" stopColor="#f4ae2b" stopOpacity="0" />
      </radialGradient>
      <clipPath id="wall"><path d="M0-60H960V330H0Z" /></clipPath>
      <circle className="night-only" cx="342" cy="284" r="250" fill="url(#glow)" clipPath="url(#wall)" />

      <Pot id="safe" x={160} w={0.95} h={0.86}>
        <path d={band(-120)} fill="none" stroke="#f6efdc" strokeWidth="40" />
        <path d={band(-120)} fill="none" stroke="#0f6b4c" strokeWidth="29" />
        <Dots y={-120} n={11} r={5.5} fill="#f6efdc" />
        <path d={band(-62, 18)} fill="none" stroke="#f6efdc" strokeWidth="5" />
      </Pot>

      <Pot id="balanced" x={480} w={1.02} h={1}>
        <path d={band(-128)} fill="none" stroke="#f4ae2b" strokeWidth="36" />
        {along(-128, 9).map((p) => (
          <path key={p.x} d={`M${p.x - 13} ${p.y + 15}L${p.x} ${p.y - 13}L${p.x + 13} ${p.y + 15}Z`} fill="#8c2f17" />
        ))}
        <path d={band(-84, 20)} fill="none" stroke="#f6efdc" strokeWidth="5" />
        <Dots y={-66} n={13} r={4} fill="#f6efdc" sag={19} />
      </Pot>

      <Pot id="growth" x={800} w={1.08} h={1.12}>
        <path d={band(-142)} fill="none" stroke="#f6efdc" strokeWidth="6" />
        <path d={band(-112)} fill="none" stroke="#b8175c" strokeWidth="38" />
        {along(-112, 7).map((p) => (
          <g key={p.x} transform={`translate(${p.x} ${p.y})`} fill="#f6efdc">
            {[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} cx="0" cy="-8" rx="3.6" ry="6.4" transform={`rotate(${a})`} />)}
            <circle r="3.6" fill="#f4ae2b" />
          </g>
        ))}
        <path d={band(-82, 20)} fill="none" stroke="#f6efdc" strokeWidth="6" />
        <Dots y={-60} n={13} r={4} fill="#f4ae2b" sag={18} />
      </Pot>

      {/* Between the pots: a few coins by day, a lit diya at night */}
      <g className="day-only">
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(${318 + (i % 2) * 4} ${324 - i * 11})`}>
            <path d="M-25-4V4C-25 11 25 11 25 4V-4Z" fill="#b8740e" />
            <ellipse cy="-4" rx="25" ry="7.5" fill="#f4ae2b" />
            <ellipse cy="-4" rx="17" ry="4.6" fill="none" stroke="#b8740e" strokeWidth="1.8" />
          </g>
        ))}
      </g>
      <g className="night-only">
        <g transform="translate(306 330) scale(0.86)">
          <path d="M-42-26C-34 4 22 4 32-14C40-17 50-22 56-32C30-22-16-20-42-26Z" fill="#b8532f" />
          <path d="M-42-26C-16-20 30-22 56-32C36-34-22-34-42-26Z" fill="#6b2914" />
          <path className="flame" d="M46-32C32-40 38-56 52-82C54-64 68-46 58-34C55-30 50-30 46-32Z" fill="#ffc64d" />
          <path d="M49-35C43-40 47-49 52-58C54-50 58-42 54-36C53-34 51-34 49-35Z" fill="#fff3cf" />
        </g>
      </g>

      {/* The shelf */}
      <rect x="0" y="330" width="960" height="9" fill="#d9a566" />
      <rect x="0" y="339" width="960" height="15" fill="#a87038" />
    </svg>
  );
}
