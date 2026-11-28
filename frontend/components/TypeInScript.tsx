"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { load, save } from "@/lib/storage";
import { SCRIPTS, convertLastWord } from "@/lib/translit";

const KEY = "typeInScript";
const EVENT = "rr:typeInScript";

/** Whether "type in English letters, get your script" is on. Shared by every box on the page. */
export function useTypeInScript() {
  const { lang } = useI18n();
  const supported = lang in SCRIPTS;
  const [on, setOn] = useState(false);

  useEffect(() => {
    setOn(load<boolean>(KEY, true));
    const sync = () => setOn(load<boolean>(KEY, true));
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);

  const set = (v: boolean) => {
    save(KEY, v);
    setOn(v);
    window.dispatchEvent(new Event(EVENT));
  };

  const active = supported && on;

  /** Attach to an input or textarea's onChange: converts the word just finished with a space or punctuation. */
  const convert = (el: HTMLInputElement | HTMLTextAreaElement): string => {
    const value = el.value;
    if (!active) return value;
    const cursor = el.selectionStart ?? value.length;
    const r = convertLastWord(value, cursor, lang);
    if (!r) return value;
    requestAnimationFrame(() => {
      try {
        el.setSelectionRange(r.cursor, r.cursor);
      } catch {
        /* type=search in some browsers */
      }
    });
    return r.value;
  };

  return { supported, on, active, set, convert };
}

export function TypeInScriptToggle() {
  const { t } = useI18n();
  const { supported, on, set } = useTypeInScript();
  if (!supported) return null;
  return (
    <label className="translit-toggle">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
      <span>{t("typing.toggle", { example: t("typing.example") })}</span>
    </label>
  );
}
