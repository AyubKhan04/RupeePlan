"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { load } from "@/lib/storage";
import { TOOLS } from "@/lib/tools";
import type { Answers } from "@/lib/types";

export default function ToolsHome() {
  const { t } = useI18n();
  const [stage, setStage] = useState<string | undefined>();
  useEffect(() => setStage(load<{ answers: Answers } | null>("plan", null)?.answers?.stage), []);
  return (
    <main className="page" id="main">
      <div className="page-head">
        <h1>{t("tools.title")}</h1>
        <p>{t("tools.intro")}</p>
      </div>
      <div className="tool-grid">
        {TOOLS.map((tool) => {
          const suggested = stage !== undefined && tool.stages.includes(stage as never) && tool.id !== "gold";
          return (
            <Link key={tool.id} href={tool.href} className={`card tool-card${suggested ? " suggested" : ""}`}>
              <span className="ti" aria-hidden="true">{tool.icon}</span>
              <h2>{t(`tools.${tool.key}.name`)}</h2>
              <p>{t(`tools.${tool.key}.blurb`)}</p>
              <span className="go">{suggested ? `★ ${t("tools.forYou")} · ` : ""}{t("tools.open")} →</span>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
