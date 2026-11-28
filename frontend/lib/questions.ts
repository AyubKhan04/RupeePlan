import type { Answers } from "./types";

/** The questions shown, in order. Depends on earlier answers. */
export function visibleFields(a: Answers): (keyof Answers)[] {
  const fields: (keyof Answers)[] = ["mode", "stage", "emergency_fund", "health_insurance"];
  if (a.stage === "early" || a.stage === "mid") fields.push("term_insurance");
  if (a.mode === "goal") fields.push("goal", "target", "years", "risk", "tax");
  else fields.push("invest_type", "amount", "years", "risk", "tax");
  return fields;
}

/** Apply one answer and work out which question to show next. */
export function applyAnswer(a: Answers, field: keyof Answers, value: Answers[keyof Answers], fromStep: number) {
  const next: Answers = { ...a, [field]: value };
  // Switching between monthly and one-time changes what the amount means.
  if (field === "invest_type" && a.invest_type && a.invest_type !== value) delete next.amount;
  if (field === "mode" && value === "goal") next.invest_type = "monthly";
  const fields = visibleFields(next);
  const after = fields.findIndex((f, i) => i > fromStep && next[f] === undefined);
  const anyMissing = fields.findIndex((f) => next[f] === undefined);
  const step = after !== -1 ? after : anyMissing !== -1 ? anyMissing : fields.length;
  return { answers: next, step };
}
