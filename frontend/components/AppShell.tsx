"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { I18nProvider, isLang, loadMessages } from "@/lib/i18n";
import { en, type Messages } from "@/messages/en";
import { LANGUAGES, type LangCode } from "@/lib/languages";
import { load, save } from "@/lib/storage";
import Feedback from "./Feedback";
import { LangSuggest } from "./LangSuggest";
import { TOUR_DONE_EVENT } from "./Tour";
import TopBar, { TEXT_SIZES } from "./TopBar";

const DEFAULT_SIZE = 2; // 20px

/** Everything shared by every page: preferences, language, top bar and footer. */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<LangCode>("en");
  const [messages, setMessages] = useState<Messages>(en);
  // Switch only once the language file has arrived, so the page never shows a mix.
  const setLang = useCallback((l: LangCode) => {
    loadMessages(l)
      .then((msgs) => {
        setMessages(msgs);
        setLangState(l);
      })
      .catch(() => {});
  }, []);
  const [textSize, setTextSize] = useState(DEFAULT_SIZE);
  const [contrast, setContrast] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const savedLang = load<string>("lang", "en");
    if (isLang(savedLang) && savedLang !== "en") setLang(savedLang);
    const size = load<number>("textSize", DEFAULT_SIZE);
    if (size >= 0 && size < TEXT_SIZES.length) setTextSize(size);
    setContrast(load<boolean>("contrast", false));
    // The language hint waits until the first-visit tour is closed, so the two don't stack up.
    const hint = () => setShowHint(!load<boolean>("hintSeen", false) && (load<boolean>("tourDone", false) || window.location.pathname !== "/"));
    hint();
    window.addEventListener(TOUR_DONE_EVENT, hint);
    setLoaded(true);
    return () => window.removeEventListener(TOUR_DONE_EVENT, hint);
  }, []);

  useEffect(() => {
    document.documentElement.style.fontSize = `${TEXT_SIZES[textSize]}px`;
    if (loaded) save("textSize", textSize);
  }, [textSize, loaded]);

  useEffect(() => {
    if (contrast) document.documentElement.setAttribute("data-contrast", "high");
    else document.documentElement.removeAttribute("data-contrast");
    if (loaded) save("contrast", contrast);
  }, [contrast, loaded]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = LANGUAGES.find((l) => l.code === lang)?.dir ?? "ltr";
    if (loaded) save("lang", lang);
  }, [lang, loaded]);

  const m = messages;

  return (
    <I18nProvider lang={lang} messages={messages} setLang={setLang}>
      <TopBar
        textSize={textSize}
        onTextSize={(i) => setTextSize(Math.max(0, Math.min(TEXT_SIZES.length - 1, i)))}
        contrast={contrast}
        onContrast={setContrast}
        onLang={setLang}
        showHint={loaded && showHint}
        onHintSeen={() => {
          setShowHint(false);
          save("hintSeen", true);
        }}
      />
      {children}
      <LangSuggest />
      <Feedback />
      <footer className="footer no-print">
        <span>🔒 {m.footer.privacy}</span>
        <nav className="footer-links" aria-label="Footer">
          <Link href="/tools">{m.menu.tools}</Link>
          <Link href="/glossary">{m.menu5.glossary}</Link>
          <Link href="/how-we-calculate">{m.menu5.how}</Link>
          <Link href="/legal/disclaimer">{m.menu5.disclaimer}</Link>
          <Link href="/legal/privacy">{m.menu5.privacy}</Link>
          <Link href="/legal/terms">{m.menu5.terms}</Link>
        </nav>
        <span>© {new Date().getFullYear()} RupeeRoute</span>
      </footer>
    </I18nProvider>
  );
}
