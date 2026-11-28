import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { en } from "../messages/en.ts";

// Every translation must keep the same {placeholders} as English, or the page shows "{amount}".
function walk(obj: unknown, path: string, out: Map<string, string>) {
  if (typeof obj === "string") out.set(path, obj);
  else if (Array.isArray(obj)) obj.forEach((v, i) => walk(v, `${path}[${i}]`, out));
  else if (obj && typeof obj === "object") for (const [k, v] of Object.entries(obj)) walk(v, path ? `${path}.${k}` : k, out);
}
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

const base = new Map<string, string>();
walk(en, "", base);
const langs = readdirSync(new URL("../messages/", import.meta.url)).filter((f) => /^[a-z]{2,3}\.ts$/.test(f) && f !== "en.ts");

for (const file of langs) {
  const code = file.replace(".ts", "");
  test(`${code}: same keys and placeholders as English`, async () => {
    const mod = await import(`../messages/${file}`);
    const msgs = mod[code];
    const got = new Map<string, string>();
    walk(msgs, "", got);
    for (const [k, v] of base) {
      assert.ok(got.has(k), `${code} is missing ${k}`);
      assert.equal(holes(got.get(k)!), holes(v), `${code} ${k} placeholders differ`);
    }
    for (const k of got.keys()) assert.ok(base.has(k), `${code} has extra key ${k}`);
  });
}
