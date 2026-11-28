"use client";

import { useEffect, useRef, useState } from "react";
import { formatINR, formatShort, parseAmount } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { Answers } from "@/lib/types";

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

function useQuestions(a: Answers): Question[] {
  const { t, m } = useI18n();
  const yesNo: Option[] = [
    { value: "yes", label: t("answers.yes") },
    { value: "no", label: t("answers.no") },
    { value: "unsure", label: t("answers.unsure") },
  ];
  const presets = a.invest_type === "onetime" ? ONETIME_AMOUNTS : MONTHLY_AMOUNTS;
  const qs: (Question | false)[] = [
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
    {
      field: "invest_type",
      title: t("q.type.title"),
      help: t("q.type.help"),
      options: [
        { value: "monthly", label: t("q.type.monthly"), sub: t("q.type.monthlySub") },
        { value: "onetime", label: t("q.type.onetime"), sub: t("q.type.onetimeSub") },
      ],
    },
    {
      field: "amount",
      kind: "amount",
      title: a.invest_type === "onetime" ? t("q.amount.titleOnetime") : t("q.amount.titleMonthly"),
      help: t("q.amount.help"),
      options: presets.map((v) => ({ value: v, label: v >= 100000 ? formatShort(v, m.money) : formatINR(v) })),
    },
    {
      field: "years",
      title: t("q.years.title"),
      help: t("q.years.help"),
      options: [1, 3, 5, 10].map((y) => ({ value: y, label: t(`q.years.y${y}`) })),
    },
    {
      field: "risk",
      title: t("q.risk.title"),
      help: t("q.risk.help"),
      options: [0, 1, 2].map((r) => ({ value: r, label: t(`q.risk.r${r}`), sub: t(`q.risk.r${r}Sub`) })),
    },
  ];
  return qs.filter(Boolean) as Question[];
}

function answerText(q: Question, value: unknown, m: ReturnType<typeof useI18n>["m"]): string {
  const opt = q.options.find((o) => o.value === value);
  if (opt) return opt.label;
  if (q.kind === "amount" && typeof value === "number") return value >= 100000 ? formatShort(value, m.money) : formatINR(value);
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
  const { t, m } = useI18n();
  const questions = useQuestions(answers);
  const total = questions.length;
  const done = step >= total;
  const q = questions[Math.min(step, total - 1)];
  const titleRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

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
    choose("amount", parsed);
  };

  const pct = Math.round((Math.min(step, total) / total) * 100);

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
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>

      {done ? (
        <div className="fade-in">
          <div className="done-badge" aria-hidden="true">✓</div>
          <h2 id="q-title" ref={titleRef} tabIndex={-1} className="q-title">{t("done.title")}</h2>
          <p className="q-help">{t("done.body")}</p>
          <ul className="summary">
            {questions.map((qq, i) => (
              <li key={qq.field}>
                <span>
                  <span className="s-q">{qq.title}</span>
                  <br />
                  <span className="s-a">{answerText(qq, answers[qq.field], m)}</span>
                </span>
                <button onClick={() => onStep(i)} aria-label={`${t("nav.change")}: ${qq.title}`}>
                  {t("nav.change")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="fade-in" key={q.field}>
          <h2 id="q-title" ref={titleRef} tabIndex={-1} className="q-title">{q.title}</h2>
          <p className="q-help" id={`help-${q.field}`}>{q.help}</p>
          <div className={`options${q.kind === "amount" ? " amounts" : ""}`} role="group" aria-labelledby="q-title" aria-describedby={`help-${q.field}`}>
            {q.options.map((o) => {
              const selected = answers[q.field] === o.value;
              return (
                <button key={String(o.value)} className="option" aria-pressed={selected} onClick={() => choose(q.field, o.value as Answers[Field])}>
                  <span className="option-text">
                    <span className="option-label">{o.label}</span>
                    {o.sub && <span className="option-sub">{o.sub}</span>}
                  </span>
                  <span className="option-check" aria-hidden="true">✓</span>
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
                ← {t("nav.back")}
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
