"use client";

import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { track } from "@/lib/track";
import { MicButton } from "@/components/MicButton";
import { TypeInScriptToggle, useTypeInScript } from "@/components/TypeInScript";

export default function GlossaryPage() {
  const { t, m } = useI18n();
  const [q, setQ] = useState("");
  const typing = useTypeInScript();
  useEffect(() => track("glossary_opened", true), []);
  const terms = useMemo(() => Object.entries(m.glossary.terms), [m]);
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? terms.filter(([id, v]) => id.includes(needle) || v.term.toLowerCase().includes(needle) || v.def.toLowerCase().includes(needle))
    : terms;

  return (
    <main className="page" id="main">
      <div className="page-head">
        <h1>📖 {t("glossary.title")}</h1>
        <p>{t("glossary.intro")}</p>
      </div>
      <div className="card glossary">
        <label className="field-label" htmlFor="gloss-q">{t("glossary.search")}</label>
        <div className="input-tools">
          <input id="gloss-q" className="text-input" type="search" value={q} onChange={(e) => setQ(typing.convert(e.target))} autoComplete="off" />
          <MicButton onText={(said) => setQ(said.replace(/[.!?]+$/, ""))} />
        </div>
        <TypeInScriptToggle />
        {shown.length === 0 ? (
          <p role="status">{t("glossary.none")}</p>
        ) : (
          <dl className="terms">
            {shown.map(([id, v]) => (
              <div key={id} id={id} className="term">
                <dt>{v.term}</dt>
                <dd>{v.def}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </main>
  );
}
