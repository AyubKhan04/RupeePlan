"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatINR, formatShort, parseAmount } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { Answers } from "@/lib/types";
import { gsapNow } from "@/lib/motion";
import Icon from "./Icon";
import { MicButton } from "./MicButton";

type Field = keyof Answers;

interface Option {
  value: string | number;
  label: string;
  sub?: string;
}

interface Question {
  field: Field;
  title: string;
  help: string;
  options: Option[];
  kind?: "amount";
}

const MONTHLY_AMOUNTS = [1000, 5000, 10000, 100000];
const ONETIME_AMOUNTS = [10000, 50000, 100000, 500000];
const TARGET_AMOUNTS = [50000, 100000, 300000, 1000000];
const GOALS = ["bike", "laptop", "education", "home", "trip", "wedding", "other"] as const;
const TAX_BANDS = [
  ["upto12", "upto12"],
  ["12to16", "b12to16"],
  ["16to20", "b16to20"],
  ["20to24", "b20to24"],
  ["above24", "above24"],
  ["unsure", "unsure"],
] as const;

const money = (v: number, words: { lakh: string; crore: string }) => (v >= 100000 ? formatShort(v, words) : formatINR(v));

function useQuestions(a: Answers): Question[] {
  const { t, m } = useI18n();
  const yesNo: Option[] = [
    { value: "yes", label: t("answers.yes") },
    { value: "no", label: t("answers.no") },
    { value: "unsure", label: t("answers.unsure") },
  ];
  const presets = a.invest_type === "onetime" ? ONETIME_AMOUNTS : MONTHLY_AMOUNTS;
  const goalMode = a.mode === "goal";
  const qs: (Question | false)[] = [
    {
      field: "mode",
      title: t("q.mode.title"),
      help: t("q.mode.help"),
      options: [
        { value: "invest", label: t("q.mode.invest"), sub: t("q.mode.investSub") },
        { value: "goal", label: t("q.mode.goal"), sub: t("q.mode.goalSub") },
      ],
    },
    {
      field: "stage",
      title: t("q.stage.title"),
      help: t("q.stage.help"),
      options: (["student", "early", "mid", "retired"] as const).map((s) => ({
        value: s,
        label: t(`q.stage.${s}`),
        sub: t(`q.stage.${s}Sub`),
      })),
    },
    { field: "emergency_fund", title: t("q.emergency.title"), help: t("q.emergency.help"), options: yesNo },
    { field: "health_insurance", title: t("q.health.title"), help: t("q.health.help"), options: yesNo },
    (a.stage === "early" || a.stage === "mid") && {
      field: "term_insurance",
      title: t("q.term.title"),
      help: t("q.term.help"),
      options: yesNo,
    },
    goalMode && {
      field: "goal",
      title: t("q.goal.title"),
      help: t("q.goal.help"),
      options: GOALS.map((g) => ({ value: g, label: t(`q.goal.${g}`) })),
    },
    goalMode && {
      field: "target",
      kind: "amount",
      title: t("q.target.title"),
      help: t("q.target.help"),
      options: TARGET_AMOUNTS.map((v) => ({ value: v, label: money(v, m.money) })),
    },
    !goalMode && {
      field: "invest_type",
      title: t("q.type.title"),
      help: t("q.type.help"),
      options: [
        { value: "monthly", label: t("q.type.monthly"), sub: t("q.type.monthlySub") },
        { value: "onetime", label: t("q.type.onetime"), sub: t("q.type.onetimeSub") },
      ],
    },
    !goalMode && {
      field: "amount",
      kind: "amount",
      title: a.invest_type === "onetime" ? t("q.amount.titleOnetime") : t("q.amount.titleMonthly"),
      help: t("q.amount.help"),
      options: presets.map((v) => ({ value: v, label: money(v, m.money) })),
    },
    {
      field: "years",
      title: goalMode ? t("q.years.goalTitle") : t("q.years.title"),
      help: t("q.years.help"),
      options: [1, 3, 5, 10].map((y) => ({ value: y, label: t(`q.years.y${y}`) })),
    },
    {
      field: "risk",
      title: t("q.risk.title"),
      help: t("q.risk.help"),
      options: [0, 1, 2].map((r) => ({ value: r, label: t(`q.risk.r${r}`), sub: t(`q.risk.r${r}Sub`) })),
    },
    {
      field: "tax",
      title: t("q.tax.title"),
      help: t("q.tax.help"),
      options: TAX_BANDS.map(([value, key]) => ({
        value,
        label: t(`q.tax.${key}`),
        sub: value === "upto12" ? t("q.tax.upto12Sub") : undefined,
      })),
    },
  ];
  return qs.filter(Boolean) as Question[];
}

function answerText(q: Question, value: unknown, i18n: ReturnType<typeof useI18n>): string {
  const opt = q.options.find((o) => o.value === value);
  if (opt) return opt.label;
  if (q.kind === "amount" && typeof value === "number") return money(value, i18n.m.money);
  if (q.field === "years" && typeof value === "number") return i18n.t("plans.yearsN", { n: value });
  return "";
}

interface Props {
  answers: Answers;
  step: number;
  onAnswer: (field: Field, value: Answers[Field]) => void;
  onStep: (step: number) => void;
  onReset: () => void;
  welcome: React.ReactNode;
}

export default function QuestionPanel({ answers, step, onAnswer, onStep, onReset, welcome }: Props) {
  const i18n = useI18n();
  const { t, m } = i18n;
  const questions = useQuestions(answers);
  const total = questions.length;
  const done = step >= total;
  const q = questions[Math.min(step, total - 1)];
  const titleRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const bodyRef = useRef<HTMLDivElement>(null);
  const lastStep = useRef(step);

  // The next question comes in from the reading direction, the previous one from the other side
  // (the idea behind the React Bits Stepper).
  useLayoutEffect(() => {
    const back = step < lastStep.current;
    const same = step === lastStep.current;
    lastStep.current = step;
    const gsap = gsapNow();
    if (same || !gsap || !bodyRef.current) return;
    const side = (back ? -1 : 1) * (document.documentElement.dir === "rtl" ? -1 : 1);
    const tween = gsap.from(bodyRef.current, { x: 28 * side, opacity: 0, duration: 0.32, ease: "power3.out", clearProps: "all" });
    return () => {
      tween.progress(1).kill();
    };
  }, [step]);

  const [custom, setCustom] = useState("");
  const [customError, setCustomError] = useState(false);

  // Move keyboard / screen-reader focus to each new question (not on first load).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    titleRef.current?.focus();
    setCustom("");
    setCustomError(false);
  }, [step, done]);

  const choose = (field: Field, value: Answers[Field]) => onAnswer(field, value);

  const parsed = parseAmount(custom);
  const submitCustom = () => {
    if (parsed === null || parsed < 100 || parsed > 1_00_00_00_000) {
      setCustomError(true);
      return;
    }
    choose(q.field, parsed);
  };

  return (
    <section className="card questions" aria-labelledby="q-title">
      {welcome}
      <div className="progress-row">
        <span>{done ? t("nav.yourAnswers") : t("nav.progress", { n: step + 1, total })}</span>
        {step > 0 && (
          <button className="btn quiet" onClick={onReset}>
            {t("nav.startOver")}
          </button>
        )}
      </div>
      <div className="progress-track" aria-hidden="true">
        {questions.map((qq, i) => <span key={qq.field} className={i < step ? "on" : i === step ? "now" : undefined} />)}
      </div>

      {done ? (
        <div ref={bodyRef}>
          <h2 id="q-title" ref={titleRef} tabIndex={-1} className="q-title">{t("done.title")}</h2>
          <p className="q-help">{t("done.body")}</p>
          <ul className="summary">
            {questions.map((qq, i) => (
              <li key={qq.field}>
                <span>
                  <span className="s-q">{qq.title}</span>
                  <br />
                  <span className="s-a">{answerText(qq, answers[qq.field], i18n)}</span>
                </span>
                <button onClick={() => onStep(i)} aria-label={`${t("nav.change")}: ${qq.title}`}>
                  {t("nav.change")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div ref={bodyRef} key={q.field}>
          <h2 id="q-title" ref={titleRef} tabIndex={-1} className="q-title">{q.title}</h2>
          <p className="q-help" id={`help-${q.field}`}>{q.help}</p>
          <div className={`options${q.kind === "amount" || q.field === "goal" ? " amounts" : ""}`} role="group" aria-labelledby="q-title" aria-describedby={`help-${q.field}`}>
            {q.options.map((o) => {
              const selected = answers[q.field] === o.value;
              return (
                <button key={String(o.value)} className="option" aria-pressed={selected} onClick={() => choose(q.field, o.value as Answers[Field])}>
                  <span className="option-text">
                    <span className="option-label">{o.label}</span>
                    {o.sub && <span className="option-sub">{o.sub}</span>}
                  </span>
                  <Icon name={selected ? "check" : "arrow"} className="option-check" />
                </button>
              );
            })}
          </div>

          {q.kind === "amount" && (
            <form
              className="custom-amount"
              onSubmit={(e) => {
                e.preventDefault();
                submitCustom();
              }}
            >
              <label htmlFor="custom-amount">{t("q.amount.customLabel")}</label>
              <div className="custom-row">
                <input
                  id="custom-amount"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="₹ 25,000"
                  value={custom}
                  aria-invalid={customError}
                  aria-describedby="custom-preview"
                  onChange={(e) => {
                    setCustom(e.target.value);
                    setCustomError(false);
                  }}
                />
                <button className="btn" type="submit">{t("q.amount.use")}</button>
              </div>
              <MicButton
                label={t("voice.sayAmount")}
                onText={(said) => {
                  setCustom(said);
                  setCustomError(parseAmount(said) === null);
                }}
              />
              <p className="custom-preview" id="custom-preview" aria-live="polite">
                {customError ? (
                  <span className="field-error" role="alert">{t("q.amount.invalid")}</span>
                ) : parsed && parsed >= 100 ? (
                  `= ${formatINR(parsed)}${parsed >= 100000 ? ` (${formatShort(parsed, m.money)})` : ""}`
                ) : null}
              </p>
            </form>
          )}

          <div className="q-nav">
            {step > 0 ? (
              <button className="btn quiet" onClick={() => onStep(step - 1)}>
                <Icon name="arrow" className="back-icon" /> {t("nav.back")}
              </button>
            ) : (
              <span />
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export { useQuestions };
