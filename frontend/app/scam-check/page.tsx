"use client";

import { useEffect, useState } from "react";
import { ApiError, getJSON, postJSON } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { track } from "@/lib/track";
import { MicButton } from "@/components/MicButton";
import { ReadAloud } from "@/components/ReadAloud";
import { TypeInScriptToggle, useTypeInScript } from "@/components/TypeInScript";
import Icon from "@/components/Icon";
import HeadArt from "@/components/HeadArt";

type Flag = keyof ReturnType<typeof useI18n>["m"]["scam"]["flags"];
type Result = {
  level: "green" | "yellow" | "red";
  flags: Flag[];
  promised_yearly_pct: number | null;
  ai: { level: string; explanation: string } | null;
  ai_available: boolean;
  ai_limited?: boolean;
};

const ICON = { red: "stop", yellow: "warning", green: "search" } as const;

const LINKS = [
  { key: "link_cyber", href: "https://cybercrime.gov.in" },
  { key: "link_sebi", href: "https://www.sebi.gov.in/intermediaries.html" },
  { key: "link_sachet", href: "https://sachet.rbi.org.in" },
  { key: "link_chakshu", href: "https://sancharsaathi.gov.in" },
] as const;

export default function ScamCheckPage() {
  const { t, m, lang } = useI18n();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const [aiOn, setAiOn] = useState(false);
  const typing = useTypeInScript();

  useEffect(() => {
    getJSON<{ ai_scam_check: boolean }>("/api/about").then((a) => setAiOn(a.ai_scam_check)).catch(() => {});
  }, []);

  const check = async () => {
    if (text.trim().length < 5) {
      setError(t("scam.tooShort"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await postJSON<Result>("/api/scam-check", { text: text.slice(0, 5000), lang });
      setRes(r);
      track("scam_checked");
    } catch (e) {
      setError(e instanceof ApiError && e.status === 429 ? t("plans.tooMany") : t("plans.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page" id="main">
      <div className="page-head with-art">
        <h1>{t("scam.title")}</h1>
        <p>{t("scam.intro")}</p>
        <HeadArt name="hook" />
      </div>
      <div className="tool-layout scam-layout">
        <form
          className="card tool-form"
          onSubmit={(e) => {
            e.preventDefault();
            check();
          }}
        >
          <label className="field-label" htmlFor="scam-text">{t("scam.label")}</label>
          <textarea
            id="scam-text"
            className="scam-text"
            rows={8}
            maxLength={5000}
            placeholder={t("scam.placeholder")}
            value={text}
            onChange={(e) => {
              setText(typing.convert(e.target));
              setError(null);
            }}
            aria-describedby="scam-privacy"
          />
          <div className="input-tools">
            <MicButton
              onText={(said) => {
                setText((v) => (v ? `${v} ${said}` : said).slice(0, 5000));
                setError(null);
              }}
            />
            <TypeInScriptToggle />
          </div>
          <p className="small-note" id="scam-privacy"><Icon name="lock" /> {aiOn ? t("scam.privacyAi") : t("scam.privacy")}</p>
          <div className="row">
            <button className="btn" type="submit" disabled={busy}>{busy ? t("scam.checking") : t("scam.check")}</button>
            {text && (
              <button
                className="btn secondary"
                type="button"
                onClick={() => {
                  setText("");
                  setRes(null);
                }}
              >
                {t("scam.clear")}
              </button>
            )}
          </div>
          {error && <p className="field-error" role="alert">{error}</p>}
        </form>

        <section className="card result" aria-live="polite" aria-labelledby="scam-result">
          {res ? (
            <>
              <div className={`scam-level ${res.level}`} id="scam-result">
                <Icon name={ICON[res.level]} />
                <strong>{t(`scam.level_${res.level}`)}</strong>
              </div>
              <ReadAloud
                text={() =>
                  [
                    t(`scam.level_${res.level}`),
                    res.level === "green" ? t("scam.green_note") : "",
                    ...res.flags.map((f) => `${m.scam.flags[f]?.title ?? ""}. ${m.scam.flags[f]?.body ?? ""}`),
                    res.ai?.explanation ?? "",
                  ].filter(Boolean).join(". ")
                }
              />
              {res.level === "green" && <p>{t("scam.green_note")}</p>}
              {res.flags.length > 0 && (
                <>
                  <h2 className="sub-title">{t("scam.found")}</h2>
                  <ul className="flag-list">
                    {res.flags.map((f) => (
                      <li key={f}>
                        <strong>{m.scam.flags[f]?.title ?? f}</strong>
                        <span>{m.scam.flags[f]?.body}</span>
                        {(f === "high_return" || f === "unusual_return") && res.promised_yearly_pct && (
                          <span className="small-note">{t("scam.promised", { pct: res.promised_yearly_pct })}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {res.ai?.explanation && (
                <div className="ai-box">
                  <h2 className="sub-title">{t("scam.ai_title")}</h2>
                  <p>{res.ai.explanation}</p>
                </div>
              )}
              {res.ai_limited && <p className="small-note">{t("scam.ai_limited")}</p>}
            </>
          ) : (
            <>
              <h2 className="sub-title" id="scam-result">{t("scam.always_title")}</h2>
              <ul className="tick-list">
                {m.scam.always.map((s) => <li key={s}>{s}</li>)}
              </ul>
            </>
          )}
        </section>
      </div>

      <div className="scam-help">
        {res && (
          <section className="card">
            <h2 className="sub-title">{t("scam.always_title")}</h2>
            <ul className="tick-list">
              {m.scam.always.map((s) => <li key={s}>{s}</li>)}
            </ul>
          </section>
        )}
        <section className="card help-card">
          <h2 className="sub-title">{t("scam.help_title")}</h2>
          <ol>
            {m.scam.help.map((s) => <li key={s}>{s}</li>)}
          </ol>
          <a className="helpline" href="tel:1930"><Icon name="phone" /> 1930</a>
        </section>
        <section className="card">
          <h2 className="sub-title">{t("scam.links_title")}</h2>
          <ul className="link-list">
            {LINKS.map((l) => (
              <li key={l.key}>
                <a href={l.href} target="_blank" rel="noopener noreferrer">{t(`scam.${l.key}`)}<Icon name="out" /></a>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <p className="card disclaimer" role="note">
        <Icon name="info" />
        <strong>{t("disclaimer")}</strong>
      </p>
    </main>
  );
}
