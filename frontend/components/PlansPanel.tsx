"use client";

import { useI18n } from "@/lib/i18n";
import { useLayoutEffect, useRef } from "react";
import { gsapNow } from "@/lib/motion";
import type { Answers, PlanResponse } from "@/lib/types";
import Link from "next/link";
import { TOOLS } from "@/lib/tools";
import AskBank from "./AskBank";
import InflationCheck from "./InflationCheck";
import PlanActions from "./PlanActions";
import Icon from "./Icon";
import PlanCard, { sharedScale } from "./PlanCard";
import PlanMark from "./PlanMark";
import ShelfScene from "./ShelfScene";
import WhatIf from "./WhatIf";
import { ReadAloud } from "./ReadAloud";
import { formatShort } from "@/lib/format";
import { headline } from "@/lib/myplans";

interface Props {
  answers: Answers;
  data: PlanResponse | null;
  status: "idle" | "loading" | "ready" | "error" | "limited";
  step: number;
  onRetry: () => void;
  onChange: (patch: Partial<Answers>) => void;
}

function formatDate(iso: string, lang: string) {
  try {
    return new Date(iso + "T00:00:00").toLocaleDateString(lang === "en" ? "en-IN" : `${lang}-IN`, {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

export default function PlansPanel({ answers, data, status, step, onRetry, onChange }: Props) {
  const { t, lang, m } = useI18n();
  const years = answers.years ?? 1;
  const summary = () =>
    [
      t("plans.heading"),
      ...(data?.plans ?? []).map((p) =>
        t("voice.planLine", { plan: t(`plans.${p.id}`), amount: formatShort(headline(p), m.money), years, invested: formatShort(p.total_invested, m.money) }),
      ),
    ].join(". ");

  const waiting = !data && status !== "error" && status !== "limited";
  const gridRef = useRef<HTMLDivElement>(null);

  // The first time plans appear, the ranges grow up from the "you put in" line, left to right.
  const shown = data !== null;
  useLayoutEffect(() => {
    const gsap = gsapNow();
    const grid = gridRef.current;
    if (!shown || !gsap || !grid) return;
    const ctx = gsap.context(() => {
      gsap.from(".plan > *", { opacity: 0, y: 10, duration: 0.45, ease: "power2.out", stagger: { each: 0.03, grid: [3, 6], from: "start" }, clearProps: "all" });
      gsap.from(".outcome-bar", { scaleY: 0, transformOrigin: "50% 100%", duration: 0.8, ease: "power3.out", stagger: 0.12, delay: 0.3, clearProps: "transform" });
      gsap.from(".stack span", { scaleX: 0, transformOrigin: "0% 50%", duration: 0.6, ease: "power2.out", stagger: 0.05, delay: 0.4, clearProps: "transform" });
    }, grid);
    return () => ctx.revert();
  }, [shown]);

  return (
    <section className="plans-area" id="plans" aria-labelledby="plans-heading" tabIndex={-1}>
      {waiting ? (
        <h2 id="plans-heading" className="sr-only">{t("plans.placeholderTitle")}</h2>
      ) : (
        <div className="plans-head">
          <h1 id="plans-heading">{t("plans.heading")}</h1>
          {data && <ReadAloud text={summary} />}
          {data && <p className="rates-date">{t("plans.ratesUpdated", { date: formatDate(data.rates_updated_on, lang) })}</p>}
        </div>
      )}

      {status === "error" || status === "limited" ? (
        <div className="card status-box" role="alert">
          <p>{status === "limited" ? t("plans.tooMany") : t("plans.error")}</p>
          <button className="btn secondary" onClick={onRetry}>{t("plans.retry")}</button>
        </div>
      ) : !data ? (
        <div>
          <ShelfScene step={step} />
          <div className="shelf-labels">
            {(["safe", "balanced", "growth"] as const).map((id) => (
              <div key={id}>
                <h2><PlanMark id={id} /> {t(`plans.${id}`)}</h2>
                <p>{t(`plans.risk_${id}`)}</p>
              </div>
            ))}
          </div>
          {status === "loading" && <p className="sr-only" role="status">{t("plans.loading")}</p>}
        </div>
      ) : (
        <>
          {data.readiness_steps.length > 0 ? (
            <div className="card readiness">
              <Icon name="shield" className="readiness-icon" />
              <div>
                <h2>{t("readiness.title")}</h2>
                <p>{t("readiness.body")}</p>
                <ol>
                  {data.readiness_steps.map((s) => (
                    <li key={s}>{t(`readiness.${s}`)}</li>
                  ))}
                </ol>
              </div>
            </div>
          ) : (
            answers.emergency_fund === "yes" &&
            answers.health_insurance === "yes" && (
              <div className="card readiness ok">
                <Icon name="check" className="readiness-icon" />
                <div>
                  <h2>{t("readiness.ready")}</h2>
                </div>
              </div>
            )
          )}

          <WhatIf answers={answers} onChange={onChange} />

          <div className="plan-grid" ref={gridRef}>
            {data.plans.map((p) => (
              <PlanCard
                key={p.id}
                plan={p}
                years={answers.years ?? 1}
                monthly={answers.mode === "goal" || answers.invest_type === "monthly"}
                target={data.target}
                recommended={answers.risk !== undefined && data.recommended === p.id}
                reasons={data.recommended_reasons}
                scale={sharedScale(data.plans)}
                updating={status === "loading"}
              />
            ))}
          </div>

          <InflationCheck data={data} years={answers.years ?? 1} />

          <PlanActions answers={answers} data={data} />
          <AskBank data={data} />

          {answers.stage && (
            <nav className="card tools-for-you" aria-labelledby="tfy">
              <h2 id="tfy">{t("tools.forYou")}</h2>
              {TOOLS.filter((x) => x.stages.includes(answers.stage!) && x.id !== "gold").map((x) => (
                <Link key={x.id} href={x.href}>
                  {t(`tools.${x.key}.name`)}
                </Link>
              ))}
            </nav>
          )}

          {data.notes.length > 0 && (
            <div className="page-notes">
              {data.notes.map((n) => (
                <p key={n}>{t(`notes.${n}`)}</p>
              ))}
            </div>
          )}
        </>
      )}

      <p className="card disclaimer" role="note">
        <Icon name="info" />
        <span>
          <strong>{t("disclaimer")}</strong>
        </span>
      </p>
    </section>
  );
}
