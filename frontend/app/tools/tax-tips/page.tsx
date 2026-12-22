"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { load } from "@/lib/storage";
import type { Answers } from "@/lib/types";
import Icon from "@/components/Icon";

const ROWS = ["ppf", "bank_fd", "nsc", "scss", "index_fund", "debt_fund", "gold_fund"] as const;

export default function TaxTips() {
  const { t } = useI18n();
  const [band, setBand] = useState<string | undefined>();
  useEffect(() => setBand(load<{ answers: Answers } | null>("plan", null)?.answers?.tax), []);

  return (
    <main className="page" id="main">
      <div className="page-head">
        <Link className="crumb" href="/tools"><Icon name="arrow" /> {t("tools.back")}</Link>
        <h1>{t("tools.taxtips.name")}</h1>
        <p>{t("tools.taxtips.blurb")}</p>
      </div>
      <div className="tool-layout" style={{ gridTemplateColumns: "1fr" }}>
        {band && band !== "unsure" && (
          <section className="card result">
            <h2>{t("tools.taxtips.forYouTitle")}</h2>
            <p className="verdict">{band === "upto12" ? t("tools.taxtips.forYou_upto12") : t("tools.taxtips.forYou_high")}</p>
          </section>
        )}
        <section className="card result">
          <h2>{t("tools.taxtips.tableTitle")}</h2>
          <div className="table-wrap">
          <table className="simple">
            <thead>
              <tr><th scope="col">{t("tools.taxtips.product")}</th><th scope="col">{t("tools.taxtips.howTaxed")}</th></tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r}>
                  <th scope="row" style={{ textTransform: "none", letterSpacing: 0, fontSize: "0.85rem", color: "var(--ink)" }}>{t(`products.${r}.name`)}</th>
                  <td>{t(`tools.taxtips.rows.${r}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
        <section className="card result">
          <h2>{t("tools.taxtips.regimeTitle")}</h2>
          <p>{t("tools.taxtips.regimeNew")}</p>
          <p>{t("tools.taxtips.regimeOld")}</p>
          <p className="small-note">{t("tools.taxtips.regimeTip")}</p>
        </section>
        <p className="card disclaimer" role="note">
          <Icon name="info" />
          <strong>{t("disclaimer")}</strong>
        </p>
      </div>
    </main>
  );
}
