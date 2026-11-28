"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, fetchPlans, readyForPlans } from "@/lib/api";
import { I18nProvider, MESSAGES } from "@/lib/i18n";
import type { LangCode } from "@/lib/languages";
import { applyAnswer, visibleFields } from "@/lib/questions";
import { load, remove, save } from "@/lib/storage";
import type { Answers, PlanResponse } from "@/lib/types";
import PlansPanel from "./PlansPanel";
import QuestionPanel from "./QuestionPanel";
import TopBar, { TEXT_SIZES } from "./TopBar";

const DEFAULT_SIZE = 2; // 20px
type Saved = { answers: Answers; step: number };

export default function Planner() {
  // Preferences (remembered in this browser).
  const [lang, setLang] = useState<LangCode>("en");
  const [textSize, setTextSize] = useState(DEFAULT_SIZE);
  const [contrast, setContrast] = useState(false);
  const [showHint, setShowHint] = useState(false);

  // The plan being built.
  const [answers, setAnswers] = useState<Answers>({});
  const [step, setStep] = useState(0);
  const [pending, setPending] = useState<Saved | null>(null); // "Welcome back" offer
  const [loaded, setLoaded] = useState(false);

  const [data, setData] = useState<PlanResponse | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error" | "limited">("idle");
  const [announce, setAnnounce] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  // Load saved preferences and answers once, in the browser.
  useEffect(() => {
    const savedLang = load<string>("lang", "en");
    if (savedLang in MESSAGES) setLang(savedLang as LangCode);
    const size = load<number>("textSize", DEFAULT_SIZE);
    if (size >= 0 && size < TEXT_SIZES.length) setTextSize(size);
    setContrast(load<boolean>("contrast", false));
    setShowHint(!load<boolean>("hintSeen", false));
    const saved = load<Saved | null>("plan", null);
    if (saved && saved.answers && Object.keys(saved.answers).length > 0) setPending(saved);
    setLoaded(true);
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
    if (loaded) save("lang", lang);
  }, [lang, loaded]);

  // Auto-save answers as the person goes.
  useEffect(() => {
    if (!loaded || pending) return;
    if (Object.keys(answers).length) save("plan", { answers, step });
  }, [answers, step, loaded, pending]);

  const runPlans = useCallback(async (a: Answers) => {
    if (!readyForPlans(a)) {
      setData(null);
      setStatus("idle");
      return;
    }
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setStatus("loading");
    try {
      const res = await fetchPlans(a, ctrl.signal);
      setData(res);
      setStatus("ready");
      setAnnounce(String(Date.now()));
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setStatus(e instanceof ApiError && e.status === 429 ? "limited" : "error");
    }
  }, []);

  // Live update: recalculate shortly after any answer changes.
  useEffect(() => {
    const id = window.setTimeout(() => runPlans(answers), 150);
    return () => window.clearTimeout(id);
  }, [answers, runPlans]);

  const onAnswer = (field: keyof Answers, value: Answers[keyof Answers]) => {
    const r = applyAnswer(answers, field, value, step);
    setAnswers(r.answers);
    setStep(r.step);
  };

  const reset = () => {
    setAnswers({});
    setStep(0);
    setData(null);
    remove("plan");
  };

  const m = MESSAGES[lang];
  const total = visibleFields(answers).length;

  const welcome = pending && (
    <div className="welcome" role="region" aria-label={m.welcome.title}>
      <h2>{m.welcome.title}</h2>
      <p>{m.welcome.body}</p>
      <div className="row">
        <button
          className="btn"
          onClick={() => {
            setAnswers(pending.answers);
            setStep(Math.min(pending.step, visibleFields(pending.answers).length));
            setPending(null);
          }}
        >
          {m.welcome.continue}
        </button>
        <button
          className="btn secondary"
          onClick={() => {
            setPending(null);
            reset();
          }}
        >
          {m.welcome.startOver}
        </button>
      </div>
    </div>
  );

  return (
    <I18nProvider lang={lang}>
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
      <main className="layout">
        <QuestionPanel
          answers={answers}
          step={Math.min(step, total)}
          onAnswer={onAnswer}
          onStep={setStep}
          onReset={reset}
          welcome={welcome}
        />
        <PlansPanel
          answers={answers}
          data={data}
          status={status}
          onRetry={() => runPlans(answers)}
          onChange={(patch) => setAnswers((a) => ({ ...a, ...patch }))}
        />
      </main>
      <footer className="footer">
        <span>🔒 {m.footer.privacy}</span>
        <span>© {new Date().getFullYear()} RupeeRoute</span>
      </footer>
      <div className="sr-only" aria-live="polite">
        {announce && <span key={announce}>{m.plans.updated}</span>}
      </div>
    </I18nProvider>
  );
}
