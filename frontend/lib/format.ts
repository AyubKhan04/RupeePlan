// Indian-style money formatting: ₹1,00,000 and lakh / crore.

export function formatINR(amount: number): string {
  const n = Math.round(amount);
  const sign = n < 0 ? "-" : "";
  const digits = String(Math.abs(n));
  if (digits.length <= 3) return `${sign}₹${digits}`;
  let head = digits.slice(0, -3);
  const tail = digits.slice(-3);
  const parts: string[] = [];
  while (head.length > 2) {
    parts.unshift(head.slice(-2));
    head = head.slice(0, -2);
  }
  if (head) parts.unshift(head);
  return `${sign}₹${parts.join(",")},${tail}`;
}

/** "₹2.5 lakh", "₹1.2 crore", or the full number below one lakh. */
export function formatShort(amount: number, words: { lakh: string; crore: string }): string {
  const n = Math.round(amount);
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  let value: number;
  let unit: string;
  if (a >= 1_00_00_000) {
    value = a / 1_00_00_000;
    unit = words.crore;
  } else if (a >= 1_00_000) {
    value = a / 1_00_000;
    unit = words.lakh;
  } else {
    return formatINR(n);
  }
  const text = value.toFixed(2).replace(/\.?0+$/, "");
  return `${sign}₹${text} ${unit}`;
}

// Spoken or typed unit words in each supported language. Speech-to-text often gives these back.
const LAKH = ["lakhs", "lakh", "lacs", "lac", "l", "லட்சம்", "लाख", "లక్షలు", "లక్ష", "ಲಕ್ಷ", "ലക്ഷം", "লাখ", "লক্ষ", "લાખ", "ଲକ୍ଷ", "ਲੱਖ", "لاکھ"];
const CRORE = ["crores", "crore", "cr", "கோடி", "करोड़", "करोड", "కోట్లు", "కోటి", "ಕೋಟಿ", "കോടി", "কোটি", "કરોડ", "କୋଟି", "ਕਰੋੜ", "کروڑ"];
const THOUSAND = ["thousand", "k", "ஆயிரம்", "हज़ार", "हजार", "వేలు", "వేల", "ಸಾವಿರ", "ആയിരം", "হাজার", "હજાર", "ହଜାର", "ਹਜ਼ਾਰ", "ਹਜਾਰ", "হাজাৰ", "ہزار"];
const RUPEE_WORDS = /rupees?|rs\.?|inr|ரூபாய்|ரூ\.?|रुपये|रुपए|रुपया|रु\.?|రూపాయలు|రూపాయి|ರೂಪಾಯಿ|രൂപ|টাকা|রুপি|રૂપિયા|રૂ\.?|ଟଙ୍କା|ਰੁਪਏ|ਰੁਪਈਏ|টকা|روپے|روپیہ|روپئے/g;
const UNIT_RE = new RegExp(`^(\\d+(?:\\.\\d+)?)(${[...CRORE, ...LAKH, ...THOUSAND].sort((a, b) => b.length - a.length).join("|")})?$`);

/** Urdu keyboards and speech can give Arabic-Indic digits (٠١٢ or ۰۱۲); turn them into 0-9. */
function toAsciiDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String((d.codePointAt(0)! & 0xf) % 10));
}

/** Read a typed amount like "25,000", "₹ 1,00,000" or "2.5 lakh" into rupees. */
export function parseAmount(input: string): number | null {
  // Also takes what speech-to-text gives back, such as "25 thousand rupees" or "2 லட்சம் ரூபாய்".
  const s = toAsciiDigits(input).toLowerCase().replace(RUPEE_WORDS, "").replace(/[₹,٬\s]/g, "");
  const m = s.match(UNIT_RE);
  if (!m) return null;
  const num = parseFloat(m[1]);
  const unit = m[2];
  const mult =
    unit === undefined ? 1
    : LAKH.includes(unit) ? 1_00_000
    : CRORE.includes(unit) ? 1_00_00_000
    : 1000;
  const value = Math.round(num * mult);
  return Number.isFinite(value) ? value : null;
}

/**
 * Put values into a sentence. An amount like "₹5,400" gets an invisible left-to-right mark
 * first, so inside right-to-left text (Urdu) the ₹ stays in front of the number.
 */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => {
    if (!(k in vars)) return `{${k}}`;
    const v = String(vars[k]);
    return /^-?₹/.test(v) ? `\u200E${v}` : v;
  });
}

/** "15 Jan" in the reader's language, from "2027-01-15". */
export function shortDate(iso: string, lang: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleDateString(lang === "en" ? "en-IN" : `${lang}-IN`, { day: "numeric", month: "short" });
  } catch {
    return iso;
  }
}
