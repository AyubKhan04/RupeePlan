/** Small drawings that sit on the painted band at the top of each section. Decoration only. */
const LIGHT = "#f6efdc";
const GOLD = "#f4ae2b";
const CLAY = "#c65a35";

function Train() {
  return (
    <svg className="head-art" viewBox="0 0 420 190" aria-hidden="true" focusable="false">
      <circle cx="318" cy="62" r="30" fill={GOLD} />
      <path d="M20 160C70 90 104 74 140 104C176 44 224 40 268 110C300 82 350 92 420 150V190H20Z" fill="#2c6aa6" />
      <path d="M150 190C200 118 262 104 300 140C340 120 390 132 420 158V190Z" fill="#3f86c4" />
      <rect y="176" width="420" height="5" fill="#0c2949" />
      <g className="slide">
        <path d="M44 108H186V168H44Z" fill={LIGHT} /><path d="M44 142H186V168H44Z" fill={CLAY} />
        <path d="M196 108H330C352 108 366 128 372 150V168H196Z" fill={LIGHT} /><path d="M196 142H369L372 150V168H196Z" fill={CLAY} />
        <g fill="#17324d">
          <path d="M58 118h22v16H58zM90 118h22v16H90zM122 118h22v16h-22zM154 118h22v16h-22zM210 118h22v16h-22zM242 118h22v16h-22zM274 118h22v16h-22zM312 118h18c9 0 15 8 19 16h-37z" />
          <circle cx="72" cy="170" r="8" /><circle cx="158" cy="170" r="8" /><circle cx="224" cy="170" r="8" /><circle cx="332" cy="170" r="8" />
        </g>
        <path d="M186 150h10v10h-10z" fill="#17324d" />
      </g>
    </svg>
  );
}

function Hook() {
  return (
    <svg className="head-art" viewBox="0 0 330 190" aria-hidden="true" focusable="false">
      <path d="M196 20H300C308 20 314 26 314 34V190H182V34C182 26 188 20 196 20Z" fill="#17120f" />
      <path d="M192 38H304V190H192Z" fill={LIGHT} />
      <path d="M204 54H270V80H214L204 88Z" fill="#d8d2bd" />
      <path d="M212 63h46M212 71h30" stroke="#8b8570" strokeWidth="4" />
      <path d="M204 104H292V150H214L204 160Z" fill="#cfe8c4" />
      <path d="M214 116h60M214 127h66M214 138h40" stroke="#5c8152" strokeWidth="4" />
      <g className="slide">
        <path d="M96-10V104" stroke={LIGHT} strokeWidth="3" />
        <path d="M96 100C96 100 96 126 96 136C96 166 50 166 50 134L50 126L64 140" fill="none" stroke={LIGHT} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="96" cy="98" r="7" fill="none" stroke={LIGHT} strokeWidth="5" />
        <circle cx="50" cy="150" r="24" fill={GOLD} stroke="#a8690c" strokeWidth="3" />
        <path d="M41 140h19M41 147h19M41 140c9 0 13 3 13 7s-4 7-13 7l14 9" fill="none" stroke="#7a4a05" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

function Abacus() {
  const rows = [[4, 3], [2, 5], [6, 1]];
  const colours = ["#0f5a41", CLAY, "#b8175c"];
  return (
    <svg className="head-art" viewBox="0 0 330 190" aria-hidden="true" focusable="false">
      <path d="M24 14H42V190H24zM288 14H306V190H288z" fill="#6e3d16" />
      <path d="M14 14H316V32H14z" fill="#8a5022" />
      {rows.map(([left, right], r) => (
        <g key={r} transform={`translate(0 ${66 + r * 46})`}>
          <path d="M42 0H288" stroke="#4d2a0f" strokeWidth="4" />
          <g className="slide">{Array.from({ length: left }, (_, i) => <ellipse key={i} cx={54 + i * 21} rx="10" ry="17" fill={colours[r]} />)}</g>
          {Array.from({ length: right }, (_, i) => <ellipse key={i} cx={276 - i * 21} rx="10" ry="17" fill={colours[r]} />)}
        </g>
      ))}
    </svg>
  );
}

function Passbook() {
  return (
    <svg className="head-art" viewBox="0 0 330 190" aria-hidden="true" focusable="false">
      <path d="M36 74L188 40L236 190H72Z" fill="#b8175c" />
      <path d="M92 44H300V190H92Z" fill="#0a2e22" />
      <path d="M84 36H292V190H84Z" fill={LIGHT} />
      <path d="M84 36H292V66H84Z" fill={CLAY} />
      <path d="M104 51h86" stroke={LIGHT} strokeWidth="6" />
      <path d="M84 92H292M84 118H292M84 144H292M84 170H292" stroke="#b9c3b0" strokeWidth="2" />
      <path d="M142 66V190M222 66V190" stroke="#d99a86" strokeWidth="2" />
      <path d="M98 80h30M98 106h30M98 132h30M156 80h48M156 106h36M156 132h52M240 80h36M240 106h40M240 132h38" stroke="#3a4a41" strokeWidth="5" />
      <g transform="rotate(-12 236 150)"><circle cx="236" cy="150" r="30" fill="none" stroke="#b8175c" strokeWidth="5" /><path d="M222 150l10 11 20-22" fill="none" stroke="#b8175c" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /></g>
    </svg>
  );
}

const ART = { train: Train, hook: Hook, abacus: Abacus, passbook: Passbook } as const;

export default function HeadArt({ name }: { name: keyof typeof ART }) {
  const Art = ART[name];
  return <Art />;
}
