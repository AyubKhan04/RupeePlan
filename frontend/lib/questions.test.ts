import { test } from "node:test";
import assert from "node:assert/strict";
import { applyAnswer, visibleFields } from "./questions.ts";

test("term insurance only for working people", () => {
  assert.ok(!visibleFields({ stage: "student" }).includes("term_insurance"));
  assert.ok(visibleFields({ stage: "early" }).includes("term_insurance"));
  assert.equal(visibleFields({ stage: "retired" }).length, 7);
});

test("moves to the next unanswered question", () => {
  const r = applyAnswer({}, "stage", "student", 0);
  assert.equal(r.step, 1);
});

test("changing an answer from the summary returns to the summary", () => {
  const full = { stage: "student", emergency_fund: "yes", health_insurance: "yes", invest_type: "monthly", amount: 1000, years: 5, risk: 1 } as const;
  const r = applyAnswer(full, "years", 10, 5);
  assert.equal(r.step, 7);
  assert.equal(r.answers.years, 10);
});

test("switching monthly to one-time asks the amount again", () => {
  const a = { stage: "student", emergency_fund: "yes", health_insurance: "yes", invest_type: "monthly", amount: 1000, years: 5, risk: 1 } as const;
  const r = applyAnswer(a, "invest_type", "onetime", 3);
  assert.equal(r.answers.amount, undefined);
  assert.equal(r.step, 4);
});
