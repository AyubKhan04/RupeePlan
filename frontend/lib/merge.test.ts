import assert from "node:assert/strict";
import { test } from "node:test";
import { withFallback } from "./merge.ts";

test("withFallback fills gaps from English and ignores unknown keys", () => {
  const en = { a: "A", b: { c: "C", d: "D" }, list: ["x", "y"] };
  const out = withFallback(en, { b: { c: "सी" }, list: ["एक्स"], zzz: "no" } as never);
  assert.deepEqual(out, { a: "A", b: { c: "सी", d: "D" }, list: ["एक्स"] });
  assert.deepEqual(en.b, { c: "C", d: "D" }); // English untouched
});
