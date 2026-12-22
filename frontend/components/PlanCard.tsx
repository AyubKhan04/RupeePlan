"use client";

import Link from "next/link";
import { useState } from "react";
import { PRODUCT_TERM } from "@/lib/glossary";
import { formatINR, formatShort } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { Plan, PlanLine } from "@/lib/types";
import CountUp from "./CountUp";
import PlanMark from "./PlanMark";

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
            <Link className="term-link" href={`/glossary#${PRODUCT_TERM[line.product]}`}>{t("glossary.more")}</Link>
          )}
        </p>
      )}
    </li>
  );
}

export interface Scale {
  lo: number;
  hi: number;
}

/** One scale for all the plans on the sheet, so their charts can be compared by eye. */
export function sharedScale(plans: Plan[]): Scale {
  const all = plans.flatMap((p) => [p.total_invested, ...Object.values(p.totals as Record<string, number>)]);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const room = (hi - lo || hi || 1) * 0.06;
  // Extra room at the bottom keeps the "you put in" label inside the chart.
  return { lo: lo - room * 3.4, hi: hi + room };
}

/** Bad-to-good range as a column against the money put in. The same figures are written out beside it. */
function OutcomeChart({ scale, invested, bad, mid, good, label }: { scale: Scale; invested: number; bad: number; mid: number; good: number; label?: string }) {
  const at = (v: number) => `${((v - scale.lo) / (scale.hi - scale.lo)) * 100}%`;
  return (
    <div className="outcome" aria-hidden="true">
      {good > bad && <div className="outcome-bar" style={{ bottom: at(bad), top: `calc(100% - ${at(good)})` }} />}
      <div className="outcome-in" style={{ bottom: at(invested) }}>{label && <span>{label}</span>}</div>
      <div className="outcome-mid" style={{ bottom: at(mid) }} />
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
  scale: Scale;
}

export default function PlanCard({ plan, years, monthly, target, recommended, reasons, updating, scale }: Props) {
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

  const market = plan.has_market;
  const mid = market ? totals.normal : totals.fixed;
  const notes = [...new Set([...plan.lines.flatMap((l) => l.notes), ...plan.notes])];
  const splitTotal = plan.lines.reduce((sum, l) => sum + l.amount, 0);

  // Six blocks in a fixed order: the ledger lines each one up across the three plans.
  return (
    <article
      className={`plan ${plan.id}${recommended ? " recommended" : ""}${updating ? " updating" : ""}`}
      aria-labelledby={`plan-${plan.id}`}
    >
      <div className="plan-head">
        <h2 className="plan-name" id={`plan-${plan.id}`}>
          <PlanMark id={plan.id} />
          {name}
        </h2>
        <p className="plan-risk">{t(`plans.${plan.risk_line}`)}</p>
        {recommended && <span className="rec-badge">{t("plans.recommended")}</span>}
        {recommended && reasons.length > 0 && <p className="rec-reason">{reasons.map((r) => t(`rec.${r}`)).join(" ")}</p>}
      </div>

      <div className="need">
        {plan.needed !== undefined && target !== undefined && (
          <>
            <div className="need-amt">{monthly ? t("plans.needMonthly", { amount: formatINR(plan.needed) }) : t("plans.needOnetime", { amount: formatINR(plan.needed) })}</div>
            <div className="need-sub">{t("plans.toReach", { target: short(target), years: yearsText })}</div>
          </>
        )}
        <div className="fig-in">
          <span className="fig-label">{t("plans.youPutIn")}</span>
          <span className="v">{formatINR(plan.total_invested)}</span>
        </div>
      </div>

      <div className="fig-out">
        <div className="fig-label">{t("plans.expected", { years: yearsText })}</div>
        <div className="fig-big"><CountUp value={mid} format={formatINR} /></div>
        <div className="fig-kind">{market ? t("plans.normalYears") : t("plans.fixedNote")}</div>
        {gainLine(mid)}
        <OutcomeChart
          scale={scale}
          invested={plan.total_invested}
          bad={market ? totals.bad : mid}
          mid={mid}
          good={market ? totals.good : mid}
          label={plan.id === "safe" ? t("plans.youPutIn") : undefined}
        />
      </div>

      <div className="fig-more">
        {market && (
          <>
            <div className="range-row bad">
              <span className="k">▼ {t("plans.badYears")}</span>
              <span className="v">{formatINR(totals.bad)}</span>
            </div>
            <div className="range-row">
              <span className="k">▲ {t("plans.goodYears")}</span>
              <span className="v">{formatINR(totals.good)}</span>
            </div>
          </>
        )}
        {afterTax && (
          <div className="after-tax">
            <span>{market ? `${t("plans.afterTax")} (${t("plans.normalYears")})` : t("plans.afterTax")}</span>
            <span className="v">{formatINR(market ? afterTax.normal : afterTax.fixed)}</span>
          </div>
        )}
        <div className="today">{t("plans.todayMoney", { amount: short(market ? today.normal : today.fixed) })}</div>
      </div>

      <div className="split">
        <h3 className="split-title">{t("plans.split")}</h3>
        <div className="stack" aria-hidden="true">
          {plan.lines.map((l, i) => (
            <span key={l.product} style={{ width: `${(l.amount / splitTotal) * 100}%`, background: SEGMENTS[i % SEGMENTS.length] }} />
          ))}
        </div>
        <ul className="lines">
          {plan.lines.map((l, i) => (
            <Line key={l.product} line={l} color={SEGMENTS[i % SEGMENTS.length]} monthly={monthly} />
          ))}
        </ul>
      </div>

      <div className="plan-notes">
        {notes.map((n) => (
          <p key={n} className={n === "bad_year_loss" || n === "short_horizon_market" ? "warn" : undefined}>
            {t(`notes.${n}`)}
          </p>
        ))}
      </div>
    </article>
  );
}
