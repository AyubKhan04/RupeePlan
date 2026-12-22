"use client";

import { formatINR, formatShort } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { PlanResponse } from "@/lib/types";
import Icon from "@/components/Icon";

export default function InflationCheck({ data, years }: { data: PlanResponse; years: number }) {
  const { t, m } = useI18n();
  const show = (v: number) => (Math.abs(v) >= 100000 ? formatShort(v, m.money) : formatINR(v));
  const plan = data.plans.find((p) => p.id === data.recommended)!;
  const nominal = plan.after_tax ?? plan.totals;
  const value = "normal" in nominal ? nominal.normal : nominal.fixed;
  const today = "normal" in plan.in_todays_money ? plan.in_todays_money.normal : plan.in_todays_money.fixed;
  const yearsText = years === 1 ? t("plans.years1") : t("plans.yearsN", { n: years });
  const rate = String(data.inflation_rate).replace(/\.0$/, "");

  return (
    <section className="card inflation" aria-labelledby="inflation-title">
      <Icon name="basket" className="inflation-icon" />
      <div>
        <h2 id="inflation-title">{t("inflation.title")}</h2>
        {data.target && data.today_value_of_target ? (
          <p>{t("inflation.goal", { target: show(data.target), years: yearsText, today: show(data.today_value_of_target) })}</p>
        ) : null}
        <p>{t("inflation.body", { rate, amount: show(value), years: yearsText, today: show(today) })}</p>
        <p className="muted">{t("inflation.savings", { amount: show(data.savings_account_value), today: show(data.savings_account_today) })}</p>
      </div>
    </section>
  );
}
