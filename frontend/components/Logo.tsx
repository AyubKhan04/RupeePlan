/** The ₹ mark: a marigold coin with the rupee cut in dark green. High contrast swaps both through the tokens. */
export default function Logo() {
  return (
    <svg className="brand-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="32" r="31" fill="#0f4a38" />
      <circle cx="32" cy="32" r="25.5" fill="none" stroke="#f4ae2b" strokeWidth="2" />
      <path d="M22 20h20M22 28.5h20M22 20c10 0 14 3.6 14 8.5S32 37 22 37l15 10" stroke="#f4ae2b" strokeWidth="4.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
