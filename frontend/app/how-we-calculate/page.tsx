"use client";

import { useEffect, useState } from "react";
import { getJSON } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

type Range = { bad: number; normal: number; good: number };
type About = {
  ai_scam_check: boolean;
  rates: {
    updated_on: string;
    fixed: Record<string, { rate: number; source: string; updated_on: string }>;
    market: Record<string, { returns: Record<"1" | "3" | "5" | "10", Range> }>;
    inflation: { rate: number };
  };
};

const HORIZONS = ["1", "3", "5", "10"] as const;
const REPO = "https://github.com/AyubKhan04/RupeeRoute"; // old address redirects after the repo rename;

function sourceLink(source: string) {
  const url = source.match(/https?:\/\/\S+/)?.[0];
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer">{source.replace(url, "").replace(/[\s(:·-]+$/, "") || url} ↗</a>
  ) : (
    source
  );
}

export default function HowPage() {
  const { t, m, lang } = useI18n();
  const [about, setAbout] = useState<About | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    getJSON<About>("/api/about").then(setAbout).catch(() => setError(true));
  }, []);
  const day = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString(lang === "en" ? "en-IN" : `${lang}-IN`, { day: "numeric", month: "short", year: "numeric" });
  const r = about?.rates;

  return (
    <main className="page" id="main">
      <div className="page-head">
        <h1>🧮 {t("how.title")}</h1>
        <p>{t("how.intro")}</p>
        {r && <p className="rates-date">{t("how.lastUpdated", { date: day(r.updated_on) })}</p>}
      </div>
      {error && <p className="card" role="alert">{t("plans.error")}</p>}
      <div className="how-grid">
        <section className="card" aria-labelledby="how-fixed">
          <h2 id="how-fixed" className="sub-title">{t("how.fixed_title")}</h2>
          {r && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th scope="col">{t("how.product")}</th><th scope="col">{t("how.rate")}</th><th scope="col">{t("how.source")}</th><th scope="col">{t("how.updated")}</th></tr>
                </thead>
                <tbody>
                  {Object.entries(r.fixed).map(([k, v]) => (
                    <tr key={k}>
                      <th scope="row">{t(`products.${k}.name`)}</th>
                      <td className="num">{v.rate}%</td>
                      <td className="src">{sourceLink(v.source)}</td>
                      <td>{day(v.updated_on)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="small-note">{t("how.fixed_note")}</p>
          {r && <p>{t("how.inflation", { rate: r.inflation.rate })}</p>}
        </section>

        <section className="card" aria-labelledby="how-market">
          <h2 id="how-market" className="sub-title">{t("how.market_title")}</h2>
          <p className="small-note">{t("how.market_note")}</p>
          {r && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">{t("how.product")}</th>
                    {HORIZONS.map((h) => <th scope="col" key={h}>{t("how.horizon", { n: h })}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(r.market).map(([k, v]) => (
                    <tr key={k}>
                      <th scope="row">{t(`products.${k}.name`)}</th>
                      {HORIZONS.map((h) => (
                        <td key={h} className="num range-cell">
                          <span className="b" title={t("how.bad")}>{v.returns[h].bad}</span>
                          <span className="n" title={t("how.normal")}>{v.returns[h].normal}</span>
                          <span className="g" title={t("how.good")}>{v.returns[h].good}</span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="small-note legend">
            <span className="b">▼ {t("how.bad")}</span> <span className="n">● {t("how.normal")}</span> <span className="g">▲ {t("how.good")}</span> (%)
          </p>
        </section>

        <section className="card" aria-labelledby="how-methods">
          <h2 id="how-methods" className="sub-title">{t("how.methods_title")}</h2>
          <ul className="tick-list">{m.how.methods.map((x) => <li key={x}>{x}</li>)}</ul>
          <h2 className="sub-title">{t("how.tax_title")}</h2>
          <p>{t("how.tax_body")}</p>
          <h2 className="sub-title">{t("how.scam_title")}</h2>
          <p>{t("how.scam_rules")} {about && (about.ai_scam_check ? t("how.scam_ai_on") : t("how.scam_ai_off"))}</p>
          <p><a href={`${REPO}/blob/main/docs/maths-references.md`} target="_blank" rel="noopener noreferrer">{t("how.code_link")} ↗</a></p>
        </section>
      </div>
    </main>
  );
}
