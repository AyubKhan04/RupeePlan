"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { PlanResponse } from "@/lib/types";
import Icon from "@/components/Icon";

/** Questions to take to the bank. Always printed; on screen it opens with a button. */
export default function AskBank({ data }: { data: PlanResponse }) {
  const { t, m, lang } = useI18n();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onPrint = () => setOpen(true);
    document.addEventListener("rr:print", onPrint);
    return () => document.removeEventListener("rr:print", onPrint);
  }, []);
  const anyMarket = data.plans.some((p) => p.has_market);
  const today = new Date().toLocaleDateString(lang === "en" ? "en-IN" : `${lang}-IN`, { day: "numeric", month: "long", year: "numeric" });

  return (
    <section className={`card ask-bank${open ? "" : " collapsed"}`} aria-labelledby="ask-title">
      <div className="ask-head">
        <h2 id="ask-title"><Icon name="bank" /> {t("askBank.title")}</h2>
        <button className="btn quiet no-print" aria-expanded={open} aria-controls="ask-body" onClick={() => setOpen((v) => !v)}>
          {open ? t("askBank.hide") : t("askBank.show")}
        </button>
      </div>
      <div className="ask-body" id="ask-body">
        <p>{t("askBank.intro")}</p>
        <h3>{t("askBank.fixed_title")}</h3>
        <ol className="check-list">{m.askBank.fixed.map((q) => <li key={q}>{q}</li>)}</ol>
        {anyMarket && (
          <>
            <h3>{t("askBank.market_title")}</h3>
            <ol className="check-list">{m.askBank.market.map((q) => <li key={q}>{q}</li>)}</ol>
          </>
        )}
        <h3>{t("askBank.general_title")}</h3>
        <ul className="check-list">{m.askBank.general.map((q) => <li key={q}>{q}</li>)}</ul>
        <p className="small-note print-only">{t("askBank.printedOn", { date: today })}</p>
      </div>
    </section>
  );
}
