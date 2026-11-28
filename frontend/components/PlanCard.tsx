"use client";

import Link from "next/link";
import { useState } from "react";
import { PRODUCT_TERM } from "@/lib/glossary";
import { formatINR, formatShort } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { Plan, PlanLine } from "@/lib/types";

const DOT: Record<string, string> = { safe: "🟢", balanced: "🟡", growth: "🔴" };
const SEGMENTS = ["var(--seg-1)", "var(--seg-2)", "var(--seg-3)", "var(--seg-4)", "var(--seg-5)"];

function pctFmt(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
}

function Line({ line, color, monthly }: { line: PlanLine; color: string; monthly: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const id = `explain-${line.product}-${color.replace(/\W/g, "")}`;
  const amt = formatINR(line.amount);
  const rate =
    typeof line.rate === "number"
      ? t("plans.yearly", { rate: pctFmt(line.rate) })
      : t("plans.yearlyRange", { bad: pctFmt(line.rate.bad), good: pctFmt(line.rate.good) });
  return (
    <li>
      <div className="line-top">
        <span className="swatch" style={{ background: color }} aria-hidden="true" />
        <div className="line-main">
          <div className="line-name">{t(`products.${line.product}.name`)}</div>
          <div className="line-meta">
            <span className="line-amt">{monthly ? t("plans.perMonth", { amount: amt }) : amt}</span>
            {" · "}
            {rate}
            {line.payout_quarterly ? ` · ${t("plans.quarterlyPayout", { amount: formatINR(line.payout_quarterly) })}` : ""}
          </div>
        </div>
        <button
          className="info-btn"
          aria-expanded={open}
          aria-controls={id}
          aria-label={`${t("plans.explain")} ${t(`products.${line.product}.name`)}`}
          title={t("plans.explain")}
          onClick={() => setOpen((v) => !v)}
        >
          ?
        </button>
      </div>
      {open && (
        <p className="explain" id={id}>
          {t(`products.${line.product}.explain`)}{" "}
          {PRODUCT_TERM[line.product] && (
            <Link className="term-link" href={`/glossary#${PRODUCT_TERM[line.product]}`}>📖 {t("glossary.more")}</Link>
          )}
        </p>
      )}
    </li>
  );
}

function RangeBar({ invested, bad, normal, good }: { invested: number; bad: number; normal: number; good: number }) {
  const lo = Math.min(bad, invested) * 0.97;
  const hi = good * 1.01;
  const pos = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  return (
    <div aria-hidden="true">
      <div className="range-bar">
        <div className="range-fill" style={{ left: pos(bad), right: `calc(100% - ${pos(good)})` }} />
        <div className="range-mark" style={{ left: pos(invested) }} />
        <div className="range-dot" style={{ left: pos(normal) }} />
      </div>
    </div>
  );
}

interface Props {
  plan: Plan;
  years: number;
  monthly: boolean;
  target?: number;
  recommended: boolean;
  reasons: string[];
  updating: boolean;
}

export default function PlanCard({ plan, years, monthly, target, recommended, reasons, updating }: Props) {
  const { t, m } = useI18n();
  const short = (n: number) => (Math.abs(n) >= 1_00_000 ? formatShort(n, m.money) : formatINR(n));
  const yearsText = years === 1 ? t("plans.years1") : t("plans.yearsN", { n: years });
  const afterTax = plan.after_tax;
  const today = plan.in_todays_money;
  const name = t(`plans.${plan.id}`);
  const totals = plan.totals as Record<string, number>;

  const gainLine = (value: number) => {
    const diff = value - plan.total_invested;
    return diff >= 0 ? (
      <span className="fig-gain">+ {t("plans.gain", { amount: short(diff) })}</span>
    ) : (
      <span className="fig-gain neg">− {t("plans.loss", { amount: short(-diff) })}</span>
    );
  };

  return (
    <article
      className={`card plan ${plan.id}${recommended ? " recommended" : ""}${updating ? " updating" : ""}`}
      aria-labelledby={`plan-${plan.id}`}
    >
      {recommended && <span className="rec-badge">★ {t("plans.recommended")}</span>}
      <h2 className="plan-name" id={`plan-${plan.id}`}>
        <span className="plan-dot" aria-hidden="true">{DOT[plan.id]}</span>
        {name}
        {recommended && <span className="sr-only">, {t("plans.recommended")}</span>}
      </h2>
      <p className="plan-risk">{t(`plans.${plan.risk_line}`)}</p>
      {recommended && reasons.length > 0 && <p className="rec-reason">{reasons.map((r) => t(`rec.${r}`)).join(" ")}</p>}
      {plan.needed !== undefined && target !== undefined && (
        <div className="need">
          <div className="need-amt">{monthly ? t("plans.needMonthly", { amount: formatINR(plan.needed) }) : t("plans.needOnetime", { amount: formatINR(plan.needed) })}</div>
          <div className="need-sub">{t("plans.toReach", { target: short(target), years: yearsText })}</div>
        </div>
      )}

      <div className="figures">
        <div className="fig-label">{t("plans.youPutIn")}</div>
        <div className="fig-invested">{formatINR(plan.total_invested)}</div>
        <div className="fig-label">{t("plans.expected", { years: yearsText })}</div>
        {plan.has_market ? (
          <>
            <RangeBar invested={plan.total_invested} bad={totals.bad} normal={totals.normal} good={totals.good} />
            <div className="range">
              <div className="range-row bad">
                <span className="k">▼ {t("plans.badYears")}</span>
                <span className="v">{formatINR(totals.bad)}</span>
              </div>
              <div className="range-row normal">
                <span className="k">● {t("plans.normalYears")}</span>
                <span className="v">{formatINR(totals.normal)}</span>
              </div>
              <div className="range-row good">
                <span className="k">▲ {t("plans.goodYears")}</span>
                <span className="v">{formatINR(totals.good)}</span>
              </div>
              {gainLine(totals.normal)}
              {afterTax && (
                <div className="after-tax">
                  <span>{t("plans.afterTax")} ({t("plans.normalYears")})</span>
                  <span className="v">{formatINR(afterTax.normal)}</span>
                </div>
              )}
              <div className="today">{t("plans.todayMoney", { amount: short(today.normal) })}</div>
            </div>
          </>
        ) : (
          <>
            <div className="fig-big">{formatINR(totals.fixed)}</div>
            {gainLine(totals.fixed)}
            <div>
              <span className="fixed-pill">✓ {t("plans.fixedNote")}</span>
            </div>
            {afterTax && (
              <div className="after-tax">
                <span>{t("plans.afterTax")}</span>
                <span className="v">{formatINR(afterTax.fixed)}</span>
              </div>
            )}
            <div className="today">{t("plans.todayMoney", { amount: short(today.fixed) })}</div>
          </>
        )}
      </div>

      <h3 className="split-title">{t("plans.split")}</h3>
      <div className="stack" aria-hidden="true">
        {plan.lines.map((l, i) => (
          <span key={l.product} style={{ width: `${(l.amount / plan.lines.reduce((s, x) => s + x.amount, 0)) * 100}%`, background: SEGMENTS[i % SEGMENTS.length] }} />
        ))}
      </div>
      <ul className="lines">
        {plan.lines.map((l, i) => (
          <Line key={l.product} line={l} color={SEGMENTS[i % SEGMENTS.length]} monthly={monthly} />
        ))}
      </ul>

      {(plan.notes.length > 0 || plan.lines.some((l) => l.notes.length)) && (
        <div className="plan-notes">
          {[...new Set([...plan.lines.flatMap((l) => l.notes), ...plan.notes])].map((n) => (
            <p key={n} className={n === "bad_year_loss" || n === "short_horizon_market" ? "warn" : undefined}>
              {t(`notes.${n}`)}
            </p>
          ))}
        </div>
      )}
    </article>
  );
}
