import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { en } from "../messages/en.ts";

// Stage 4 files may leave sections in English, but the main screens must be complete,
// keys must exist in English, and {placeholders} must match.
const REQUIRED = ["top", "welcome", "nav", "answers", "q", "done", "plans", "menu", "menu5", "whatif", "inflation", "products", "notes", "rec", "readiness", "disclaimer", "footer", "money", "switchLang", "tour", "feedback"];

function walk(obj: unknown, path: string, out: Map<string, string>) {
  if (typeof obj === "string") out.set(path, obj);
  else if (Array.isArray(obj)) obj.forEach((v, i) => walk(v, `${path}[${i}]`, out));
  else if (obj && typeof obj === "object") for (const [k, v] of Object.entries(obj)) walk(v, path ? `${path}.${k}` : k, out);
}
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const base = new Map<string, string>();
walk(en, "", base);

const files = readdirSync(new URL("../messages/stage4/", import.meta.url)).filter((f) => /^[a-z]{2,3}\.ts$/.test(f));
test("all ten stage 4 languages exist", () => assert.equal(files.length, 10));

for (const file of files) {
  const code = file.replace(".ts", "");
  test(`stage 4 ${code}: main screens complete, keys and placeholders match English`, async () => {
    const msgs = (await import(`../messages/stage4/${file}`))[code];
    const got = new Map<string, string>();
    walk(msgs, "", got);
    for (const [k, v] of got) {
      assert.ok(base.has(k), `${code} has extra key ${k}`);
      assert.equal(holes(v), holes(base.get(k)!), `${code} ${k} placeholders differ`);
    }
    for (const k of base.keys()) {
      if (REQUIRED.includes(k.split(/[.[]/)[0])) assert.ok(got.has(k), `${code} is missing ${k}`);
    }
  });
}
