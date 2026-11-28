"use client";

import { useState } from "react";
import { Chips, MoneyField, NumberField, useMoney, useTaxOptions } from "@/components/Form";
import ToolPage from "@/components/ToolPage";
import { postJSON } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

type Result = {
  emi: number; interest_saved: number; months_saved: number; prepay_wealth: number; invest_wealth: number;
  verdict: "prepay" | "invest" | "close"; invest_return: number; product: string;
};

export default function LoanOrInvest() {
  const { t } = useI18n();
  const money = useMoney();
  const taxOptions = useTaxOptions();
  const [balance, setBalance] = useState<number | null>(1500000);
  const [rate, setRate] = useState(9);
  const [months, setMonths] = useState(120);
  const [extra, setExtra] = useState<number | null>(200000);
  const [extraType, setExtraType] = useState<"onetime" | "monthly">("onetime");
  const [risk, setRisk] = useState<number>(1);
  const [tax, setTax] = useState<string>("upto12");
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState(false);

  const submit = async () => {
    if (!balance || !extra) return;
    try {
      setError(false);
      setRes(await postJSON<Result>("/api/tools/loan-or-invest", {
        balance, loan_rate: rate, months_left: months, extra, extra_type: extraType, risk, tax,
      }));
    } catch {
      setError(true);
    }
  };

  return (
    <ToolPage
      title={t("tools.loan.name")}
      intro={t("tools.loan.blurb")}
      onSubmit={submit}
      form={
        <>
          <MoneyField id="bal" label={t("tools.loan.balance")} value={balance} onChange={setBalance} min={10000} />
          <div className="field-row">
            <NumberField id="lr" label={t("tools.loan.rate")} value={rate} onChange={setRate} min={0} max={36} step={0.05} />
            <NumberField id="ml" label={t("tools.loan.monthsLeft")} value={months} onChange={setMonths} min={1} max={360} />
          </div>
          <MoneyField id="extra" label={t("tools.loan.extra")} value={extra} onChange={setExtra} min={100} />
          <Chips label={t("tools.loan.extraType")} value={extraType} onChange={setExtraType}
            options={[{ value: "onetime", label: t("tools.loan.onetime") }, { value: "monthly", label: t("tools.loan.monthly") }]} />
          <Chips label={t("tools.loan.risk")} value={risk} onChange={setRisk}
            options={[0, 1, 2].map((r) => ({ value: r, label: t(`q.risk.r${r}`) }))} />
          <Chips label={t("tools.retirement.tax")} options={[...taxOptions]} value={tax} onChange={setTax} />
        </>
      }
      result={
        error ? <p role="alert">{t("plans.error")}</p> : res && (
          <>
            <p className={`verdict${res.verdict === "invest" ? " warn" : ""}`}>{t(`tools.loan.verdict_${res.verdict}`, { rate })}</p>
            <div className="stat-grid">
              <div className={`stat${res.verdict === "prepay" ? " win" : ""}`}>
                <div className="k">{t("tools.loan.prepayWealth")}</div>
                <div className="v">{money(res.prepay_wealth)}</div>
                <div className="s">{t("tools.loan.monthsSaved", { n: res.months_saved })}</div>
              </div>
              <div className={`stat${res.verdict === "invest" ? " win" : ""}`}>
                <div className="k">{t("tools.loan.investWealth")}</div>
                <div className="v">{money(res.invest_wealth)}</div>
              </div>
              <div className="stat">
                <div className="k">{t("tools.loan.interestSaved")}</div>
                <div className="v">{money(res.interest_saved)}</div>
              </div>
              <div className="stat">
                <div className="k">{t("tools.loan.emi")}</div>
                <div className="v">{formatINR(res.emi)}</div>
              </div>
            </div>
            <p className="small-note">{t("tools.loan.assumes", { rate: res.invest_return, product: t(`products.${res.product}.name`) })}</p>
          </>
        )
      }
    />
  );
}
