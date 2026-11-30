import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { PAGES, SITE_URL, pageMeta } from "./site.ts";

test("every page in the sitemap exists", () => {
  for (const path of Object.keys(PAGES)) {
    const file = path === "/" ? "app/page.tsx" : `app${path}/page.tsx`;
    assert.ok(existsSync(file), `${path} has no ${file}`);
  }
});

test("search titles and descriptions fit in a Google result", () => {
  for (const [path, p] of Object.entries(PAGES)) {
    const title = (pageMeta(path).title as { absolute: string }).absolute;
    assert.ok(title.length <= 60, `${path} title is ${title.length} characters`);
    assert.ok(p.description.length >= 50 && p.description.length <= 160, `${path} description is ${p.description.length} characters`);
  }
});

test("the site address has no trailing slash", () => {
  assert.ok(!SITE_URL.endsWith("/"));
});
