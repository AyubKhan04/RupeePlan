"use client";

import { useEffect, useState } from "react";
import { ApiError, postJSON } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import Icon from "@/components/Icon";

type Saving = {
  product: "bank_rd" | "savings";
  rate: number;
  months: number;
  target: number;
  monthly: number;
  paid_in: number;
  final: number;
  interest: number;
};

/** How much to put aside each month to pay for the trip, using a bank RD (6+ months) or a savings account. */
export function SaveForTrip({ target, month }: { target: number; month: number }) {
  const { t } = useI18n();
  // Months until the trip month; a trip this month or last month means "next year".
  const now = new Date();
  const until = ((month - (now.getMonth() + 1) + 12) % 12) || 12;
  const [months, setMonths] = useState(Math.max(1, until));
  const [res, setRes] = useState<Saving | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setMonths(Math.max(1, until)), [until]);

  useEffect(() => {
    if (target < 500) return;
    const ac = new AbortController();
    setError(null);
    postJSON<Saving>("/api/travel/save", { target: Math.min(target, 1_00_00_000), months }, ac.signal)
      .then(setRes)
      .catch((e) => {
        if (!ac.signal.aborted) setError(e instanceof ApiError && e.status === 429 ? t("plans.tooMany") : t("plans.error"));
      });
    return () => ac.abort();
  }, [target, months, t]);

  return (
    <div className="card save-trip">
      <h2 className="sub-title"><Icon name="coins" /> {t("saveTrip.title")}</h2>
      <label className="field-label" htmlFor="save-months">{t("saveTrip.months")}</label>
      <div className="months-row">
        <input id="save-months" type="range" min={1} max={24} value={months} onChange={(e) => setMonths(Number(e.target.value))} aria-valuetext={t("saveTrip.monthsValue", { n: months })} />
        <output htmlFor="save-months">{t("saveTrip.monthsValue", { n: months })}</output>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      {res && (
        <>
          <p className="save-big">
            {t("saveTrip.each", { amount: formatINR(res.monthly) })}
          </p>
          <p>
            {res.product === "bank_rd" ? t("saveTrip.rd", { rate: res.rate }) : t("saveTrip.savings", { rate: res.rate })}
          </p>
          <p className="small-note">
            {t("saveTrip.result", { paid: formatINR(res.paid_in), final: formatINR(res.final), interest: formatINR(res.interest) })}
          </p>
          <p className="small-note">{t("saveTrip.note")}</p>
        </>
      )}
    </div>
  );
}
