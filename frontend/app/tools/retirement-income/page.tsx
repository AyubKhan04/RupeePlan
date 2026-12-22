"use client";

import { useState } from "react";
import { Chips, MoneyField, useMoney, useTaxOptions } from "@/components/Form";
import ToolPage from "@/components/ToolPage";
import { postJSON } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import PlanMark from "@/components/PlanMark";

type Part = { product: string; amount: number; monthly: number; monthly_after_tax: number; withdraw_pct?: number };
type Result = {
  options: { id: "safe" | "balanced" | "growth"; parts: Part[]; monthly: number; monthly_after_tax: number }[];
  lasts_months: Record<string, number | null> | null;
  monthly_need: number | null;
  notes: string[];
};

export default function RetirementIncome() {
  const { t } = useI18n();
  const money = useMoney();
  const taxOptions = useTaxOptions();
  const [corpus, setCorpus] = useState<number | null>(2500000);
  const [need, setNeed] = useState<number | null>(null);
  const [tax, setTax] = useState<string>("upto12");
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState(false);

  const submit = async () => {
    if (!corpus) return;
    try {
      setError(false);
      setRes(await postJSON<Result>("/api/tools/retirement-income", { corpus, monthly_need: need, tax }));
    } catch {
      setError(true);
    }
  };

  const yearsText = (months: number | null) =>
    months === null ? t("tools.retirement.forever") : t("tools.retirement.years", { n: (months / 12).toFixed(1).replace(/\.0$/, "") });

  return (
    <ToolPage
      title={t("tools.retirement.name")}
      intro={t("tools.retirement.blurb")}
      onSubmit={submit}
      form={
        <>
          <MoneyField id="corpus" label={t("tools.retirement.corpus")} value={corpus} onChange={setCorpus} min={10000} />
          <MoneyField id="need" label={t("tools.retirement.need")} value={need} onChange={setNeed} min={1000} optional />
          <Chips label={t("tools.retirement.tax")} options={[...taxOptions]} value={tax} onChange={setTax} />
        </>
      }
      result={
        error ? <p role="alert">{t("plans.error")}</p> : res && (
          <>
            <div className="plan-grid">
              {res.options.map((o) => (
                <article key={o.id} className={`plan ${o.id}`}>
                  <div className="plan-head">
                    <h3 className="plan-name"><PlanMark id={o.id} /> {t(`plans.${o.id}`)}</h3>
                    <p className="plan-risk">{t(`tools.retirement.${o.id}`)}</p>
                  </div>
                  <div className="fig-out">
                    <div className="fig-label">{t("tools.retirement.monthly")}</div>
                    <div className="fig-big">{formatINR(o.monthly)}</div>
                    <div className="after-tax"><span>{t("tools.retirement.afterTax")}</span><span className="v">{formatINR(o.monthly_after_tax)}</span></div>
                    {res.lasts_months && res.monthly_need && (
                      <p className="today" style={{ marginTop: "0.5rem" }}>
                        {t("tools.retirement.lasts", { amount: formatINR(res.monthly_need) })}: <strong>{yearsText(res.lasts_months[o.id])}</strong>
                      </p>
                    )}
                  </div>
                  <div className="split">
                  <ul className="lines">
                    {o.parts.map((p) => (
                      <li key={p.product}>
                        <div className="line-name">{t(`products.${p.product}.name`)}</div>
                        <div className="line-meta">
                          <span className="line-amt">{money(p.amount)}</span> → {formatINR(p.monthly)} {t("tools.perMonth")}
                          {p.withdraw_pct ? ` · ${t("tools.retirement.swp", { pct: p.withdraw_pct })}` : ""}
                        </div>
                      </li>
                    ))}
                  </ul>
                  </div>
                </article>
              ))}
            </div>
            <div className="plan-notes">
              {res.notes.map((n) => <p key={n}>{t(`tools.retirement.notes.${n}`)}</p>)}
            </div>
          </>
        )
      }
    />
  );
}
