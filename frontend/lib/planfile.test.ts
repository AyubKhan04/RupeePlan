import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanName, planFile, readPlanFile, sanitizeAnswers, whatsappLink } from "./planfile.ts";

test("sanitizeAnswers keeps only allowed values", () => {
  const out = sanitizeAnswers({ stage: "early", amount: 5000, years: 5, risk: 1, name: "Ravi", tax: "lots", target: 5 });
  assert.deepEqual(out, { stage: "early", amount: 5000, years: 5, risk: 1 });
  assert.equal(sanitizeAnswers({ name: "x" }), null);
  assert.equal(sanitizeAnswers([1, 2]), null);
  assert.equal(sanitizeAnswers("nope"), null);
  assert.deepEqual(sanitizeAnswers({ years: 2.5, amount: "5000", mode: "goal" }), { mode: "goal" });
});

test("plan file round trip", () => {
  const answers = { mode: "invest" as const, stage: "mid" as const, invest_type: "onetime" as const, amount: 100000, years: 10 };
  const back = readPlanFile(planFile("House fund", answers));
  assert.deepEqual(back, { name: "House fund", answers });
  assert.equal(readPlanFile("{}"), null);
  assert.equal(readPlanFile("not json"), null);
  assert.equal(readPlanFile(JSON.stringify({ app: "other", kind: "plan", answers })), null);
  // Files saved before the rename to RupeePlan still open.
  assert.deepEqual(readPlanFile(JSON.stringify({ app: "rupeeroute", version: 1, kind: "plan", name: "Old", answers })), { name: "Old", answers });
});

test("cleanName and WhatsApp link", () => {
  assert.equal(cleanName("  my   plan \n"), "my plan");
  assert.equal(cleanName("x".repeat(100)).length, 60);
  assert.equal(whatsappLink("a & b"), "https://wa.me/?text=a%20%26%20b");
});
