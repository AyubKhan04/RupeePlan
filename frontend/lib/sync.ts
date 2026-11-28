// Optional phone sign-in: merge plans saved in this browser with plans kept on the server.
import { MAX_SAVED, type SavedPlan } from "./planfile.ts";

/** Everything from both lists; when the same plan is in both, the more recently saved copy wins. Newest first. */
export function mergePlans(local: SavedPlan[], remote: SavedPlan[]): SavedPlan[] {
  const byId = new Map<string, SavedPlan>();
  for (const p of [...remote, ...local]) {
    const have = byId.get(p.id);
    if (!have || Date.parse(p.savedAt) >= Date.parse(have.savedAt)) byId.set(p.id, p);
  }
  return [...byId.values()].sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt)).slice(0, MAX_SAVED);
}

/** Show a number as the person types it, without a country code: 98765 43210. */
export function tidyPhone(raw: string): string {
  return raw.replace(/[^\d+ ]/g, "").slice(0, 16);
}
