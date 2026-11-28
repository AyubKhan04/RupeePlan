"use client";

import { useEffect, useState } from "react";
import { isLang, loadMessages, useI18n } from "@/lib/i18n";
import type { Messages } from "@/messages/en";
import { LANGUAGES, type LangCode } from "@/lib/languages";
import { load, save } from "@/lib/storage";
import { detectScript } from "@/lib/translit";
import { track } from "@/lib/track";

/** If someone types in Tamil (or another ready language's script) while the site is in another language, offer to switch. Asked once. */
export function LangSuggest() {
  const { t, lang, setLang } = useI18n();
  const [offer, setOffer] = useState<LangCode | null>(null);
  const [theirs, setTheirs] = useState<Messages["switchLang"] | null>(null);

  useEffect(() => {
    if (load<boolean>("switchAsked", false)) return;
    const onInput = (e: Event) => {
      const el = e.target as HTMLInputElement | HTMLTextAreaElement | null;
      if (!el || !("value" in el) || typeof el.value !== "string") return;
      const found = detectScript(el.value);
      // Marathi shares Devanagari with Hindi: don't offer Hindi to someone already in Marathi.
      if (!found || found === lang || (found === "hi" && lang === "mr") || !isLang(found)) return;
      setOffer(found);
      loadMessages(found).then((msgs) => setTheirs(msgs.switchLang)).catch(() => {});
    };
    document.addEventListener("input", onInput, true);
    return () => document.removeEventListener("input", onInput, true);
  }, [lang]);

  if (!offer) return null;
  const native = LANGUAGES.find((l) => l.code === offer)?.native ?? offer;
  const close = (yes: boolean) => {
    save("switchAsked", true);
    setOffer(null);
    if (yes) {
      setLang(offer);
      track("language_changed");
    }
  };

  return (
    <div className="lang-suggest no-print" role="dialog" aria-live="polite" aria-label={t("switchLang.ask", { lang: native })}>
      <span lang={offer}>{(theirs?.ask ?? t("switchLang.ask")).split("{lang}").join(native)}</span>
      <div className="row">
        <button className="btn small" onClick={() => close(true)} lang={offer}>{theirs?.yes ?? t("switchLang.yes")}</button>
        <button className="btn quiet small" onClick={() => close(false)}>{t("switchLang.no")}</button>
      </div>
    </div>
  );
}
