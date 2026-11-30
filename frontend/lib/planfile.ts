// Saving plans in this browser, plan files, and checking anything loaded from outside.
import type { Answers } from "./types";

const ONE_OF: Partial<Record<keyof Answers, readonly (string | number)[]>> = {
  mode: ["invest", "goal"],
  stage: ["student", "early", "mid", "retired"],
  emergency_fund: ["yes", "no", "unsure"],
  health_insurance: ["yes", "no", "unsure"],
  term_insurance: ["yes", "no", "unsure"],
  invest_type: ["monthly", "onetime"],
  risk: [0, 1, 2],
  tax: ["upto12", "12to16", "16to20", "20to24", "above24", "unsure"],
  goal: ["bike", "laptop", "education", "home", "trip", "wedding", "other"],
};
const RANGE: Partial<Record<keyof Answers, [number, number]>> = {
  amount: [100, 10_00_00_000],
  years: [1, 30],
  target: [1000, 100_00_00_000],
};

/** Keep only known answers with allowed values. Returns null if nothing usable is left. */
export function sanitizeAnswers(input: unknown): Answers | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const src = input as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, allowed] of Object.entries(ONE_OF)) {
    if (allowed!.includes(src[k] as never)) out[k] = src[k];
  }
  for (const [k, [lo, hi]] of Object.entries(RANGE) as [string, [number, number]][]) {
    const v = src[k];
    if (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi) out[k] = v;
  }
  return Object.keys(out).length ? (out as Answers) : null;
}

export interface SavedPlan {
  id: string;
  name: string;
  savedAt: string; // ISO date-time
  answers: Answers;
}

export const MAX_SAVED = 20;
export const FILE_APP = "rupeeplan";
// Files saved before the rename carry the old tag; they must still open.
const OLD_FILE_APPS = ["rupeeroute"];

export function planFile(name: string, answers: Answers): string {
  return JSON.stringify({ app: FILE_APP, version: 1, kind: "plan", name, saved_at: new Date().toISOString(), answers }, null, 2);
}

/** Read a plan file. Returns null if it isn't a RupeePlan plan. */
export function readPlanFile(text: string): { name: string; answers: Answers } | null {
  if (text.length > 20_000) return null;
  try {
    const obj = JSON.parse(text) as Record<string, unknown>;
    if ((obj.app !== FILE_APP && !OLD_FILE_APPS.includes(obj.app as string)) || obj.kind !== "plan") return null;
    const answers = sanitizeAnswers(obj.answers);
    if (!answers) return null;
    const name = typeof obj.name === "string" ? obj.name.slice(0, 60) : "";
    return { name, answers };
  } catch {
    return null;
  }
}

export function cleanName(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, 60);
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

/** wa.me link with the message filled in. */
export function whatsappLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
