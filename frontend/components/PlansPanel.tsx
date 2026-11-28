"use client";

import { useI18n } from "@/lib/i18n";
import type { Answers, PlanResponse } from "@/lib/types";
import Link from "next/link";
import { TOOLS } from "@/lib/tools";
import AskBank from "./AskBank";
import InflationCheck from "./InflationCheck";
import PlanActions from "./PlanActions";
import PlanCard from "./PlanCard";
import WhatIf from "./WhatIf";
import { ReadAloud } from "./ReadAloud";
import { formatShort } from "@/lib/format";
import { headline } from "@/lib/myplans";

interface Props {
  answers: Answers;
  data: PlanResponse | null;
  status: "idle" | "loading" | "ready" | "error" | "limited";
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

export default function PlansPanel({ answers, data, status, onRetry, onChange }: Props) {
  const { t, lang, m } = useI18n();
  const years = answers.years ?? 1;
  const summary = () =>
    [
      t("plans.heading"),
      ...(data?.plans ?? []).map((p) =>
        t("voice.planLine", { plan: t(`plans.${p.id}`), amount: formatShort(headline(p), m.money), years, invested: formatShort(p.total_invested, m.money) }),
      ),
    ].join(". ");

  return (
    <section className="plans-area" id="plans" aria-labelledby="plans-heading" tabIndex={-1}>
      <div className="plans-head">
        <h1 id="plans-heading">{t("plans.heading")}</h1>
        {data && <ReadAloud text={summary} />}
        {data && <p className="rates-date">{t("plans.ratesUpdated", { date: formatDate(data.rates_updated_on, lang) })}</p>}
      </div>

      {status === "error" || status === "limited" ? (
        <div className="card status-box" role="alert">
          <p>{status === "limited" ? t("plans.tooMany") : t("plans.error")}</p>
          <button className="btn secondary" onClick={onRetry}>{t("plans.retry")}</button>
        </div>
      ) : !data ? (
        status === "loading" ? (
          <div className="card status-box" role="status">{t("plans.loading")}</div>
        ) : (
          <div className="card placeholder">
            <div className="placeholder-intro">
              <h2>{t("plans.placeholderTitle")}</h2>
              <p>{t("plans.placeholderBody")}</p>
            </div>
            {(["safe", "balanced", "growth"] as const).map((id) => (
              <div className="ghost-card" key={id} aria-hidden="true">
                <strong>
                  {id === "safe" ? "🟢" : id === "balanced" ? "🟡" : "🔴"} {t(`plans.${id}`)}
                </strong>
                <div className="ghost-line" style={{ width: "85%" }} />
                <div className="ghost-line" style={{ width: "60%" }} />
                <div className="ghost-line" style={{ width: "72%", marginTop: "1rem" }} />
                <div className="ghost-line" style={{ width: "45%" }} />
              </div>
            ))}
          </div>
        )
      ) : (
        <>
          {data.readiness_steps.length > 0 ? (
            <div className="card readiness">
              <span className="readiness-icon" aria-hidden="true">🛡️</span>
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
                <span className="readiness-icon" aria-hidden="true">✅</span>
                <div>
                  <h2>{t("readiness.ready")}</h2>
                </div>
              </div>
            )
          )}

          <WhatIf answers={answers} onChange={onChange} />

          <div className="plan-grid">
            {data.plans.map((p) => (
              <PlanCard
                key={p.id}
                plan={p}
                years={answers.years ?? 1}
                monthly={answers.mode === "goal" || answers.invest_type === "monthly"}
                target={data.target}
                recommended={answers.risk !== undefined && data.recommended === p.id}
                reasons={data.recommended_reasons}
                updating={status === "loading"}
              />
            ))}
          </div>

          <InflationCheck data={data} years={answers.years ?? 1} />

          <PlanActions answers={answers} data={data} />
          <AskBank data={data} />

          {answers.stage && (
            <nav className="card tools-for-you" aria-labelledby="tfy">
              <h2 id="tfy">🧰 {t("tools.forYou")}</h2>
              {TOOLS.filter((x) => x.stages.includes(answers.stage!) && x.id !== "gold").map((x) => (
                <Link key={x.id} href={x.href}>
                  {x.icon} {t(`tools.${x.key}.name`)}
                </Link>
              ))}
            </nav>
          )}

          {data.notes.length > 0 && (
            <div className="page-notes">
              {data.notes.map((n) => (
                <p key={n}>• {t(`notes.${n}`)}</p>
              ))}
            </div>
          )}
        </>
      )}

      <p className="card disclaimer" role="note">
        <span aria-hidden="true">ⓘ</span>
        <span>
          <strong>{t("disclaimer")}</strong>
        </span>
      </p>
    </section>
  );
}
