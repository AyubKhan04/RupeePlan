/** How bumpy each plan is, as a small line: flat, gentle, steep. Replaces traffic-light dots, so it also works without colour. */
const LINES = {
  safe: "M2 15 L38 11",
  balanced: "M2 18 C8 10 12 10 17 14 S27 14 38 6",
  growth: "M2 20 L9 11 L15 17 L22 7 L28 14 L38 2",
} as const;

export default function PlanMark({ id }: { id: keyof typeof LINES }) {
  return (
    <svg className="plan-mark" viewBox="0 0 40 24" aria-hidden="true" focusable="false">
      <path d={LINES[id]} fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
