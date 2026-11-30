// The ₹ mark: a deep green tile with a saffron-to-gold rupee stroke and a soft shine that
// sweeps across it now and then (switched off for reduced motion and high contrast in CSS).
export default function Logo() {
  return (
    <svg className="brand-mark" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="rp-tile" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--tile-a)" }} />
          <stop offset="1" style={{ stopColor: "var(--tile-b)" }} />
        </linearGradient>
        <linearGradient id="rp-stroke" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--stroke-a)" }} />
          <stop offset="1" style={{ stopColor: "var(--stroke-b)" }} />
        </linearGradient>
        <linearGradient id="rp-shine" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id="rp-clip">
          <rect width="64" height="64" rx="16" />
        </clipPath>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#rp-tile)" />
      <g clipPath="url(#rp-clip)">
        <rect className="brand-shine" x="-40" y="-10" width="28" height="84" fill="url(#rp-shine)" transform="skewX(-20)" />
      </g>
      <path
        d="M21 19h22M21 28h22M21 19c10 0 14 4 14 9s-4 9-14 9l17 11"
        stroke="url(#rp-stroke)"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
