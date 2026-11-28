import { test } from "node:test";
import assert from "node:assert/strict";
import { applyAnswer, visibleFields } from "./questions.ts";
import type { Answers } from "./types.ts";

const full: Answers = {
  mode: "invest", stage: "student", emergency_fund: "yes", health_insurance: "yes",
  invest_type: "monthly", amount: 1000, years: 5, risk: 1, tax: "upto12",
};

test("term insurance only for working people", () => {
  assert.ok(!visibleFields({ stage: "student" }).includes("term_insurance"));
  assert.ok(visibleFields({ stage: "early" }).includes("term_insurance"));
  assert.equal(visibleFields({ stage: "retired" }).length, 9);
});

test("goal mode asks for the goal and target instead of type and amount", () => {
  const f = visibleFields({ mode: "goal", stage: "student" });
  assert.ok(f.includes("target") && f.includes("goal"));
  assert.ok(!f.includes("amount") && !f.includes("invest_type"));
});

test("moves to the next unanswered question", () => {
  assert.equal(applyAnswer({}, "mode", "invest", 0).step, 1);
});

test("changing an answer from the summary returns to the summary", () => {
  const r = applyAnswer(full, "years", 10, 6);
  assert.equal(r.step, 9);
  assert.equal(r.answers.years, 10);
});

test("switching monthly to one-time asks the amount again", () => {
  const r = applyAnswer(full, "invest_type", "onetime", 4);
  assert.equal(r.answers.amount, undefined);
  assert.equal(r.step, 5);
});
