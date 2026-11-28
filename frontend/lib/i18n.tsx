"use client";

import { createContext, useCallback, useContext, useMemo } from "react";
import { en, type Messages } from "@/messages/en";
import { hi } from "@/messages/hi";
import { ta } from "@/messages/ta";
import { fill } from "./format";
import type { LangCode } from "./languages";

export const MESSAGES: Record<LangCode, Messages> = { en, ta, hi };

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
  setLang = () => {},
  children,
}: {
  lang: LangCode;
  setLang?: (l: LangCode) => void;
  children: React.ReactNode;
}) {
  const m = MESSAGES[lang];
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
