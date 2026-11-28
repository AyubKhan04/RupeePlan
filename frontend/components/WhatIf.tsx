"use client";

import { formatINR, formatShort } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { Answers } from "@/lib/types";

// Nice round amounts for the slider, from ₹500 to ₹1 crore.
const STEPS: number[] = (() => {
  const out: number[] = [];
  const push = (from: number, to: number, step: number) => {
    for (let v = from; v <= to; v += step) out.push(v);
  };
  push(500, 5000, 500);
  push(6000, 20000, 1000);
  push(25000, 100000, 5000);
  push(125000, 500000, 25000);
  push(600000, 2000000, 100000);
  push(2500000, 10000000, 500000);
  return out;
})();

function nearestIndex(v: number) {
  let best = 0;
  for (let i = 0; i < STEPS.length; i++) if (Math.abs(STEPS[i] - v) < Math.abs(STEPS[best] - v)) best = i;
  return best;
}

interface Props {
  answers: Answers;
  onChange: (patch: Partial<Answers>) => void;
}

export default function WhatIf({ answers, onChange }: Props) {
  const { t, m } = useI18n();
  const goal = answers.mode === "goal";
  const field = goal ? "target" : "amount";
  const value = (goal ? answers.target : answers.amount) ?? 1000;
  const years = answers.years ?? 5;
  const label = goal ? t("whatif.target") : answers.invest_type === "onetime" ? t("whatif.amountOnetime") : t("whatif.amountMonthly");
  const show = (v: number) => (v >= 100000 ? formatShort(v, m.money) : formatINR(v));

  return (
    <section className="card whatif" aria-labelledby="whatif-title">
      <div className="whatif-head">
        <h2 id="whatif-title">{t("whatif.title")}</h2>
        <p>{t("whatif.help")}</p>
      </div>
      <div className="whatif-row">
        <label htmlFor="wi-amount">{label}</label>
        <output htmlFor="wi-amount">{show(value)}</output>
        <input
          id="wi-amount"
          type="range"
          min={0}
          max={STEPS.length - 1}
          step={1}
          value={nearestIndex(value)}
          aria-valuetext={show(value)}
          onChange={(e) => onChange({ [field]: STEPS[Number(e.target.value)] })}
        />
      </div>
      <div className="whatif-row">
        <label htmlFor="wi-years">{t("whatif.years")}</label>
        <output htmlFor="wi-years">{years === 1 ? t("plans.years1") : t("plans.yearsN", { n: years })}</output>
        <input
          id="wi-years"
          type="range"
          min={1}
          max={30}
          step={1}
          value={years}
          aria-valuetext={years === 1 ? t("plans.years1") : t("plans.yearsN", { n: years })}
          onChange={(e) => onChange({ years: Number(e.target.value) })}
        />
      </div>
    </section>
  );
}
