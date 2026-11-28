import assert from "node:assert/strict";
import { test } from "node:test";
import { mergePlans } from "./sync.ts";

const plan = (id: string, savedAt: string, name = id) => ({ id, name, savedAt, answers: { mode: "invest" as const } });

test("mergePlans keeps both sides, newest copy wins, newest first", () => {
  const local = [plan("a", "2026-11-02T00:00:00Z", "local a"), plan("b", "2026-11-01T00:00:00Z")];
  const remote = [plan("a", "2026-11-01T00:00:00Z", "remote a"), plan("c", "2026-11-03T00:00:00Z")];
  const out = mergePlans(local, remote);
  assert.deepEqual(out.map((p) => p.id), ["c", "a", "b"]);
  assert.equal(out.find((p) => p.id === "a")!.name, "local a");
});

test("mergePlans caps the list", () => {
  const many = Array.from({ length: 30 }, (_, i) => plan(`p${i}`, new Date(2026, 0, i + 1).toISOString()));
  assert.equal(mergePlans(many, []).length, 20);
});
