"use client";

import { useEffect, useState } from "react";
import { getJSON } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

// Draft legal text. Have a lawyer (and a SEBI-compliance expert) review before public launch.
const UPDATED = "2026-11-28";

export default function LegalPage({ doc }: { doc: "disclaimer" | "privacy" | "terms" }) {
  const { t, m, lang } = useI18n();
  const section = m.legal[doc];
  // When the optional phone sign-in is switched on, the privacy page says what it keeps.
  const [login, setLogin] = useState(false);
  useEffect(() => {
    if (doc === "privacy") getJSON<{ enabled: boolean }>("/api/account/status").then((s) => setLogin(s.enabled)).catch(() => {});
  }, [doc]);
  const date = new Date(UPDATED + "T00:00:00").toLocaleDateString(lang === "en" ? "en-IN" : `${lang}-IN`, { day: "numeric", month: "long", year: "numeric" });
  return (
    <main className="page" id="main">
      <article className="card legal">
        <h1>{section.title}</h1>
        <p className="small-note">{t("legal.updated", { date })}</p>
        {section.body.map((p) => <p key={p}>{p}</p>)}
        {login && <p>{t("later.privacyLogin")}</p>}
      </article>
    </main>
  );
}
