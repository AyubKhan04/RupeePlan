"use client";

import { useState } from "react";
import { ApiError, postJSON } from "@/lib/api";
import { formatShort } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { addSaved, headline } from "@/lib/myplans";
import { cleanName, planFile, sanitizeAnswers, whatsappLink } from "@/lib/planfile";
import { track } from "@/lib/track";
import type { Answers, PlanResponse } from "@/lib/types";
import Icon from "@/components/Icon";

type Code = { code: string; expires_on: string };

export default function PlanActions({ answers, data }: { answers: Answers; data: PlanResponse }) {
  const { t, m } = useI18n();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [code, setCode] = useState<Code | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const clean = sanitizeAnswers(answers) ?? {};

  const makeCode = async (): Promise<Code | null> => {
    if (code) return code;
    try {
      const c = await postJSON<Code>("/api/plan-codes", { kind: "plan", data: clean });
      setCode(c);
      track("plan_code_made");
      return c;
    } catch (e) {
      setMsg(e instanceof ApiError && e.status === 429 ? t("actions.tooMany") : t("actions.error"));
      return null;
    }
  };

  const onCode = async () => {
    setBusy(true);
    setMsg(null);
    await makeCode();
    setBusy(false);
  };

  const onSave = () => {
    const n = cleanName(name) || t("actions.defaultName");
    if (addSaved(n, clean)) {
      setMsg(t("actions.saved"));
      setNaming(false);
      setName("");
      track("plan_saved");
    } else {
      setMsg(t("myplans.full"));
    }
  };

  const onFile = () => {
    const blob = new Blob([planFile(cleanName(name) || t("actions.defaultName"), clean)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rupeeplan-plan.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    track("plan_file_saved");
  };

  const onPrint = () => {
    track("plan_printed");
    document.dispatchEvent(new CustomEvent("rr:print"));
    setTimeout(() => window.print(), 50);
  };

  const shareMessage = (c: Code | null) => {
    const by = Object.fromEntries(data.plans.map((p) => [p.id, formatShort(headline(p), m.money)]));
    const years = answers.years === 1 ? t("plans.years1") : t("plans.yearsN", { n: answers.years ?? 1 });
    const link = `${window.location.origin}/${c ? `?code=${c.code}` : ""}`;
    return t("actions.shareText", { years, safe: by.safe, balanced: by.balanced, growth: by.growth, link });
  };

  const onWhatsApp = async () => {
    // Open the window straight away so pop-up blockers allow it, then fill in the link.
    const w = window.open("", "_blank");
    const c = await makeCode();
    const href = whatsappLink(shareMessage(c));
    track("plan_shared");
    if (w) {
      w.opener = null;
      w.location.href = href;
    } else {
      window.location.href = href;
    }
  };

  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the code is on screen to copy by hand */
    }
  };

  return (
    <section className="card plan-actions" aria-labelledby="pa-title">
      <h2 id="pa-title">{t("actions.title")}</h2>
      <div className="action-row">
        <button className="btn secondary" onClick={() => setNaming((v) => !v)} aria-expanded={naming}><Icon name="save" /> {t("actions.save")}</button>
        <button className="btn secondary" onClick={onCode} disabled={busy}><Icon name="code" /> {t("actions.code")}</button>
        <button className="btn secondary" onClick={onFile}><Icon name="download" /> {t("actions.file")}</button>
        <button className="btn secondary" onClick={onPrint}><Icon name="print" /> {t("actions.print")}</button>
        <button className="btn whatsapp" onClick={onWhatsApp}>
          <Icon name="whatsapp" /> {t("actions.whatsapp")}
        </button>
      </div>
      {naming && (
        <form
          className="name-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
        >
          <label className="field-label" htmlFor="plan-name">{t("actions.nameLabel")}</label>
          <div className="custom-row">
            <input id="plan-name" className="text-input" maxLength={60} placeholder={t("actions.namePlaceholder")} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            <button className="btn" type="submit">{t("myplans.save")}</button>
          </div>
        </form>
      )}
      {code && (
        <div className="code-box" role="status">
          <p>{t("actions.codeMade", { code: code.code })}</p>
          <div className="code-row">
            <span className="plan-code" lang="en">{code.code}</span>
            <button className="btn quiet" onClick={copy}>{copied ? t("actions.copied") : t("actions.copy")}</button>
          </div>
          <p className="small-note">{t("actions.codeHint")}</p>
        </div>
      )}
      {msg && <p className="small-note" role="status">{msg}</p>}
      <p className="small-note">{t("actions.printHint")}</p>
    </section>
  );
}
