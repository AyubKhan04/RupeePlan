"use client";

import { createContext, useCallback, useContext, useMemo } from "react";
import { en, type Messages } from "@/messages/en";
import { fill } from "./format";
import { withFallback } from "./merge";
import type { LangCode } from "./languages";

// English ships with every page. Other languages load only when someone picks them,
// so adding a language doesn't make the site slower for everyone else.
const LOADERS: Record<LangCode, () => Promise<Messages>> = {
  en: async () => en,
  ta: () => import("@/messages/ta").then((x) => x.ta),
  hi: () => import("@/messages/hi").then((x) => x.hi),
  te: () => import("@/messages/te").then((x) => x.te),
  kn: () => import("@/messages/kn").then((x) => x.kn),
  ml: () => import("@/messages/ml").then((x) => x.ml),
  mr: () => import("@/messages/mr").then((x) => x.mr),
  bn: () => import("@/messages/bn").then((x) => x.bn),
  gu: () => import("@/messages/gu").then((x) => x.gu),
  or: () => import("@/messages/or").then((x) => x.or),
  pa: () => import("@/messages/pa").then((x) => x.pa),
  as: () => import("@/messages/as").then((x) => x.as),
  ur: () => import("@/messages/ur").then((x) => x.ur),
  // Stage 4: main screens translated; the rest shows in English until reviewed.
  brx: () => import("@/messages/stage4/brx").then((x) => withFallback(en, x.brx)),
  doi: () => import("@/messages/stage4/doi").then((x) => withFallback(en, x.doi)),
  ks: () => import("@/messages/stage4/ks").then((x) => withFallback(en, x.ks)),
  kok: () => import("@/messages/stage4/kok").then((x) => withFallback(en, x.kok)),
  mai: () => import("@/messages/stage4/mai").then((x) => withFallback(en, x.mai)),
  mni: () => import("@/messages/stage4/mni").then((x) => withFallback(en, x.mni)),
  ne: () => import("@/messages/stage4/ne").then((x) => withFallback(en, x.ne)),
  sa: () => import("@/messages/stage4/sa").then((x) => withFallback(en, x.sa)),
  sat: () => import("@/messages/stage4/sat").then((x) => withFallback(en, x.sat)),
  sd: () => import("@/messages/stage4/sd").then((x) => withFallback(en, x.sd)),
};
const cache: Partial<Record<LangCode, Messages>> = { en };

export const isLang = (x: string): x is LangCode => Object.prototype.hasOwnProperty.call(LOADERS, x);

export async function loadMessages(lang: LangCode): Promise<Messages> {
  if (!cache[lang]) cache[lang] = await LOADERS[lang]();
  return cache[lang]!;
}

export const cachedMessages = (lang: LangCode): Messages | undefined => cache[lang];

type Ctx = {
  lang: LangCode;
  m: Messages;
  t: (path: string, vars?: Record<string, string | number>) => string;
  setLang: (l: LangCode) => void;
};

const I18nContext = createContext<Ctx>({ lang: "en", m: en, t: (p) => p, setLang: () => {} });

function lookup(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
}

export function I18nProvider({
  lang,
  messages,
  setLang = () => {},
  children,
}: {
  lang: LangCode;
  messages?: Messages;
  setLang?: (l: LangCode) => void;
  children: React.ReactNode;
}) {
  const m = messages ?? cache[lang] ?? en;
  const t = useCallback(
    (path: string, vars?: Record<string, string | number>) => {
      const v = lookup(m, path) ?? lookup(en, path); // fall back to English if a key is missing
      return typeof v === "string" ? (vars ? fill(v, vars) : v) : path;
    },
    [m],
  );
  const value = useMemo(() => ({ lang, m, t, setLang }), [lang, m, t, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
