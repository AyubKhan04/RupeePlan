"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getJSON } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import Icon from "@/components/Icon";

type Gold = {
  status: "ok" | "no_data" | "short_history";
  latest?: { date: string; price: number };
  year_ago?: { date: string; price: number };
  change_pct?: number;
  level?: "high" | "normal" | "low";
  source?: string;
};

export default function GoldPage() {
  const { t, lang } = useI18n();
  const [g, setG] = useState<Gold | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    getJSON<Gold>("/api/tools/gold").then(setG).catch(() => setError(true));
  }, []);
  const day = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString(`${lang}-IN`, { day: "numeric", month: "short", year: "numeric" });

  return (
    <main className="page" id="main">
      <div className="page-head">
        <Link className="crumb" href="/tools"><Icon name="arrow" /> {t("tools.back")}</Link>
        <h1>{t("tools.gold.name")}</h1>
        <p>{t("tools.gold.blurb")}</p>
      </div>
      <section className="card result" aria-live="polite" aria-busy={!g && !error} style={{ maxWidth: "52rem", minHeight: g || error ? undefined : "16rem" }}>
        {error && <p role="alert">{t("plans.error")}</p>}
        {g?.status === "no_data" && <p>{t("tools.gold.noData")}</p>}
        {g?.latest && (
          <div className="stat-grid">
            <div className="stat">
              <div className="k">{t("tools.gold.latest")}</div>
              <div className="v">{formatINR(g.latest.price)}</div>
              <div className="s">{day(g.latest.date)}</div>
            </div>
            {g.year_ago && (
              <div className="stat">
                <div className="k">{t("tools.gold.yearAgo")}</div>
                <div className="v">{formatINR(g.year_ago.price)}</div>
                <div className="s">{day(g.year_ago.date)}</div>
              </div>
            )}
            {g.change_pct !== undefined && (
              <div className="stat">
                <div className="k">{t("tools.gold.change")}</div>
                <div className="v" style={{ color: g.change_pct < 0 ? "var(--bad)" : "var(--good)" }}>
                  {g.change_pct > 0 ? "▲ +" : "▼ "}{g.change_pct}%
                </div>
              </div>
            )}
          </div>
        )}
        {g?.status === "short_history" && <p>{t("tools.gold.shortHistory")}</p>}
        {g?.level && <p className={`verdict${g.level === "high" ? " warn" : ""}`}>{t(`tools.gold.level_${g.level}`)}</p>}
        {g && g.status !== "no_data" && (
          <>
            <p>{t("tools.gold.share")}</p>
            <p className="small-note">{t("tools.gold.notAdvice")} {g.source && t("tools.gold.source", { source: g.source })}</p>
          </>
        )}
      </section>
    </main>
  );
}
