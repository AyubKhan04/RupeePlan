"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { I18nProvider, isLang, loadMessages } from "@/lib/i18n";
import { en, type Messages } from "@/messages/en";
import { LANGUAGES, type LangCode } from "@/lib/languages";
import { load, save } from "@/lib/storage";
import { applyTheme, currentTheme, type Theme } from "@/lib/theme";
import Feedback from "./Feedback";
import SmoothScroll from "./SmoothScroll";
import { LangSuggest } from "./LangSuggest";
import { TOUR_DONE_EVENT } from "./Tour";
import TopBar, { TEXT_SIZES } from "./TopBar";

const DEFAULT_SIZE = 2; // 20px

/** Which painted band the page heading gets. */
function sectionOf(path: string) {
  if (path.startsWith("/tools")) return "tools";
  if (path.startsWith("/travel")) return "travel";
  if (path.startsWith("/scam-check")) return "scam";
  return "home";
}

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
  const [theme, setTheme] = useState<Theme>("light");
  const section = sectionOf(usePathname() || "/");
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

  // Follow the computer's light or dark setting until the person picks one here.
  useEffect(() => {
    const sync = () => {
      const now = currentTheme();
      setTheme(now);
      applyTheme(now);
    };
    sync();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!loaded) return; // the script in layout.tsx has already set the saved size
    document.documentElement.style.fontSize = `${TEXT_SIZES[textSize]}px`;
    save("textSize", textSize);
  }, [textSize, loaded]);

  useEffect(() => {
    if (!loaded) return;
    if (contrast) document.documentElement.setAttribute("data-contrast", "high");
    else document.documentElement.removeAttribute("data-contrast");
    save("contrast", contrast);
  }, [contrast, loaded]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = LANGUAGES.find((l) => l.code === lang)?.dir ?? "ltr";
    if (loaded) save("lang", lang);
  }, [lang, loaded]);

  const m = messages;

  return (
    <I18nProvider lang={lang} messages={messages} setLang={setLang}>
      <SmoothScroll />
      <div className="site" data-section={section}>
      <TopBar
        textSize={textSize}
        onTextSize={(i) => setTextSize(Math.max(0, Math.min(TEXT_SIZES.length - 1, i)))}
        contrast={contrast}
        onContrast={setContrast}
        dark={theme === "dark"}
        onDark={(on) => {
          const next = on ? "dark" : "light";
          setTheme(next);
          applyTheme(next, true);
        }}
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
        <p className="privacy">{m.footer.privacy}</p>
        <div className="footer-base">
        <nav className="footer-links" aria-label="Footer">
          <Link href="/tools">{m.menu.tools}</Link>
          <Link href="/glossary">{m.menu5.glossary}</Link>
          <Link href="/how-we-calculate">{m.menu5.how}</Link>
          <Link href="/legal/disclaimer">{m.menu5.disclaimer}</Link>
          <Link href="/legal/privacy">{m.menu5.privacy}</Link>
          <Link href="/legal/terms">{m.menu5.terms}</Link>
        </nav>
        <span>© {new Date().getFullYear()} RupeePlan</span>
        </div>
      </footer>
      </div>
    </I18nProvider>
  );
}
