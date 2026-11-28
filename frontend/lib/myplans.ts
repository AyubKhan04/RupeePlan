// Saved plans in this browser.
import { load, save } from "./storage";
import { MAX_SAVED, newId, sanitizeAnswers, type SavedPlan } from "./planfile";
import type { Answers, Plan } from "./types";

export function loadSaved(): SavedPlan[] {
  const raw = load<unknown>("myPlans", []);
  if (!Array.isArray(raw)) return [];
  const out: SavedPlan[] = [];
  for (const p of raw) {
    if (!p || typeof p !== "object") continue;
    const r = p as Record<string, unknown>;
    const answers = sanitizeAnswers(r.answers);
    if (!answers || typeof r.id !== "string" || typeof r.name !== "string" || typeof r.savedAt !== "string") continue;
    out.push({ id: r.id, name: r.name.slice(0, 60), savedAt: r.savedAt, answers });
  }
  return out.slice(0, MAX_SAVED);
}

export function storeSaved(list: SavedPlan[]): void {
  save("myPlans", list.slice(0, MAX_SAVED));
}

/** Add a plan. Returns false when the list is full. */
export function addSaved(name: string, answers: Answers): boolean {
  const list = loadSaved();
  if (list.length >= MAX_SAVED) return false;
  list.unshift({ id: newId(), name, savedAt: new Date().toISOString(), answers });
  storeSaved(list);
  return true;
}

/** Ask the planner page to open these answers next time it loads. */
export function queueOpen(answers: Answers): void {
  save("openPlan", answers);
}

/** The headline number of a plan: normal case for market plans, the fixed amount otherwise. */
export function headline(p: Plan): number {
  const t = p.totals as Record<string, number>;
  return p.has_market ? t.normal : t.fixed;
}
