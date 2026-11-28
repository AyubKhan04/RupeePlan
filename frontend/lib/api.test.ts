import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchWaking } from "./api.ts";

function fakeFetch(statuses: (number | "fail")[]) {
  let i = 0;
  globalThis.fetch = (async () => {
    const s = statuses[Math.min(i++, statuses.length - 1)];
    if (s === "fail") throw new TypeError("network");
    return new Response("{}", { status: s });
  }) as typeof fetch;
  return () => i;
}

test("waits for a sleeping API to wake, then returns the answer", async () => {
  const calls = fakeFetch([503, "fail", 502, 200]);
  const res = await fetchWaking("/api/x", {}, [1, 1, 1, 1]);
  assert.equal(res.status, 200);
  assert.equal(calls(), 4);
});

test("gives up after the last wait and returns the error", async () => {
  const calls = fakeFetch([504]);
  const res = await fetchWaking("/api/x", {}, [1, 1]);
  assert.equal(res.status, 504);
  assert.equal(calls(), 3);
});

test("does not retry ordinary errors", async () => {
  const calls = fakeFetch([400, 200]);
  const res = await fetchWaking("/api/x", {}, [1, 1]);
  assert.equal(res.status, 400);
  assert.equal(calls(), 1);
});
