import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeTrip } from "./travel.ts";

test("sanitizeTrip keeps a good trip and fixes ranges", () => {
  const t = sanitizeTrip({ origin: "chennai", stops: [{ city: "goa", days: 40 }], people: 99, level: "mid", month: 12 });
  assert.deepEqual(t, { origin: "chennai", stops: [{ city: "goa", days: 15 }], people: 20, level: "mid", month: 12 });
});

test("sanitizeTrip rejects junk", () => {
  assert.equal(sanitizeTrip(null), null);
  assert.equal(sanitizeTrip({ origin: "<b>", stops: [{ city: "goa", days: 2 }] }), null);
  assert.equal(sanitizeTrip({ origin: "chennai", stops: [] }), null);
  assert.equal(sanitizeTrip({ origin: "chennai", stops: [{ city: "goa", days: 2 }] }, new Set(["chennai"])), null);
  const t = sanitizeTrip({ origin: "chennai", stops: [{ city: "goa", days: 2 }], level: "luxury", month: 14 });
  assert.equal(t?.level, "mid");
  assert.ok(t!.month >= 1 && t!.month <= 12);
});
