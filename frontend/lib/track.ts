// Anonymous usage counts: only an action name is sent (no ids, no IP stored).
// Skipped when the browser asks not to be tracked.

export type EventName =
  | "plan_shown" | "goal_shown" | "plan_saved" | "plan_code_made" | "plan_code_opened" | "plan_file_saved"
  | "plan_printed" | "plan_shared" | "scam_checked" | "glossary_opened" | "language_changed" | "trip_planned";

const sent = new Set<string>();

export function track(name: EventName, oncePerPage = false): void {
  try {
    if (typeof navigator !== "undefined" && (navigator.doNotTrack === "1" || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl)) return;
    if (oncePerPage) {
      if (sent.has(name)) return;
      sent.add(name);
    }
    void fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* never break the page for analytics */
  }
}
