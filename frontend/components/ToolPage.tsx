"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";

export default function ToolPage({
  title, intro, form, result, onSubmit,
}: {
  title: string; intro: string; form: React.ReactNode; result: React.ReactNode; onSubmit: () => void;
}) {
  const { t } = useI18n();
  return (
    <main className="page" id="main">
      <div className="page-head">
        <Link className="crumb" href="/tools">← {t("tools.back")}</Link>
        <h1>{title}</h1>
        <p>{intro}</p>
      </div>
      <div className="tool-layout">
        <form
          className="card tool-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          {form}
          <button className="btn" type="submit">{t("tools.calculate")}</button>
        </form>
        <section className="card result" aria-live="polite" aria-labelledby="result-title">
          <h2 id="result-title">{t("tools.resultTitle")}</h2>
          {result ?? <p className="small-note">{t("tools.fillIn")}</p>}
        </section>
      </div>
      <p className="card disclaimer" role="note" style={{ marginTop: "1.2rem" }}>
        <span aria-hidden="true">ⓘ</span>
        <strong>{t("disclaimer")}</strong>
      </p>
    </main>
  );
}
