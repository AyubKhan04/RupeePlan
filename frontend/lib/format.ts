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

/** Read a typed amount like "25,000", "₹ 1,00,000" or "2.5 lakh" into rupees. */
export function parseAmount(input: string): number | null {
  const s = input.toLowerCase().replace(/[₹,\s]/g, "").replace(/rs\.?/g, "");
  const m = s.match(/^(\d+(?:\.\d+)?)(lakh|lac|l|crore|cr|k|thousand|லட்சம்|கோடி|लाख|करोड़)?$/);
  if (!m) return null;
  const num = parseFloat(m[1]);
  const unit = m[2];
  const mult =
    unit === undefined ? 1
    : ["lakh", "lac", "l", "லட்சம்", "लाख"].includes(unit) ? 1_00_000
    : ["crore", "cr", "கோடி", "करोड़"].includes(unit) ? 1_00_00_000
    : 1000;
  const value = Math.round(num * mult);
  return Number.isFinite(value) ? value : null;
}

export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}
