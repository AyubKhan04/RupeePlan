"use client";

// Optional phone sign-in on the Saved plans page. Shows nothing unless the server has it switched on.
import { useEffect, useState } from "react";
import { ApiError, getJSON, postJSON, sendJSON } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { loadSaved, storeSaved } from "@/lib/myplans";
import { sanitizeAnswers, type SavedPlan } from "@/lib/planfile";
import { mergePlans, tidyPhone } from "@/lib/sync";

interface Status {
  enabled: boolean;
  signed_in: boolean;
  phone?: string;
  remind_day?: number;
}

type Step = "phone" | "code";

function cleanRemote(list: unknown): SavedPlan[] {
  if (!Array.isArray(list)) return [];
  const out: SavedPlan[] = [];
  for (const p of list) {
    const r = p as Record<string, unknown>;
    const answers = sanitizeAnswers(r?.answers);
    if (answers && typeof r.id === "string" && typeof r.name === "string" && typeof r.savedAt === "string") {
      out.push({ id: r.id, name: r.name.slice(0, 60), savedAt: r.savedAt, answers });
    }
  }
  return out;
}

export default function SyncCard({ onChange }: { onChange: (list: SavedPlan[]) => void }) {
  const { t } = useI18n();
  const [status, setStatus] = useState<Status | null>(null);
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [day, setDay] = useState(5);
  const [remindPhone, setRemindPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const refresh = () =>
    getJSON<Status>("/api/account/status")
      .then((s) => {
        setStatus(s);
        if (s.remind_day) setDay(s.remind_day);
      })
      .catch(() => setStatus({ enabled: false, signed_in: false }));

  useEffect(() => {
    refresh();
  }, []);

  if (!status?.enabled) return null;

  const fail = (e: unknown, fallback = "sync.error") => {
    const s = e instanceof ApiError ? e.status : 0;
    const key = s === 429 ? "sync.tooMany" : s === 422 ? "sync.badPhone" : s === 400 ? "sync.badCode" : fallback;
    setNote({ text: t(key), bad: true });
  };

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const sync = () =>
    run(async () => {
      try {
        const remote = await getJSON<{ plans: unknown }>("/api/account/plans");
        const merged = mergePlans(loadSaved(), cleanRemote(remote.plans));
        storeSaved(merged);
        onChange(merged);
        await sendJSON("PUT", "/api/account/plans", { plans: merged });
        setNote({ text: t("sync.synced") });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) await refresh();
        fail(e);
      }
    });

  const sendCode = () =>
    run(async () => {
      try {
        await postJSON("/api/account/otp", { phone });
        setStep("code");
      } catch (e) {
        fail(e);
      }
    });

  const verify = () =>
    run(async () => {
      try {
        await postJSON("/api/account/verify", { phone, code });
        setCode("");
        setStep("phone");
        await refresh();
      } catch (e) {
        fail(e);
        return;
      }
      await sync();
    });

  const setReminder = (on: boolean) =>
    run(async () => {
      try {
        await postJSON("/api/account/reminder", on ? { day, phone: remindPhone } : { day: 0 });
        setRemindPhone("");
        await refresh();
        setNote({ text: on ? t("sync.remindSet", { day }) : t("sync.remindOffDone") });
      } catch (e) {
        fail(e);
      }
    });

  const signOut = () =>
    run(async () => {
      await postJSON("/api/account/logout", {}).catch(() => {});
      await refresh();
    });

  const deleteAll = () =>
    run(async () => {
      try {
        await sendJSON("DELETE", "/api/account");
        setConfirmDelete(false);
        await refresh();
        setNote({ text: t("sync.deleted") });
      } catch (e) {
        fail(e);
      }
    });

  return (
    <section className="card sync-card" aria-labelledby="sync-h">
      <h2 id="sync-h" className="sub-title">📱 {t("sync.title")}</h2>
      {!status.signed_in ? (
        <>
          <p className="small-note">{t("sync.intro")}</p>
          {step === "phone" ? (
            <form className="row" onSubmit={(e) => { e.preventDefault(); sendCode(); }}>
              <label className="sr-only" htmlFor="sync-phone">{t("sync.phone")}</label>
              <input className="text-input" id="sync-phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder={t("sync.phone")} value={phone} onChange={(e) => setPhone(tidyPhone(e.target.value))} />
              <button className="btn" disabled={busy || phone.replace(/\D/g, "").length < 10}>{t("sync.sendCode")}</button>
            </form>
          ) : (
            <form className="row" onSubmit={(e) => { e.preventDefault(); verify(); }}>
              <label className="sr-only" htmlFor="sync-code">{t("sync.code")}</label>
              <input className="text-input" id="sync-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder={t("sync.code")} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
              <button className="btn" disabled={busy || code.length !== 6}>{t("sync.verify")}</button>
              <button type="button" className="btn quiet" onClick={() => { setStep("phone"); setNote(null); }}>{t("sync.changeNumber")}</button>
            </form>
          )}
        </>
      ) : (
        <>
          <p>{t("sync.signedIn", { phone: status.phone ?? "" })}</p>
          <div className="row">
            <button className="btn" onClick={sync} disabled={busy}>{t("sync.syncNow")}</button>
            <button className="btn quiet" onClick={signOut} disabled={busy}>{t("sync.logout")}</button>
          </div>
          <h3 className="sub-title">⏰ {t("sync.remindTitle")}</h3>
          <p className="small-note">{t("sync.remindHelp")}</p>
          {status.remind_day ? (
            <div className="row">
              <span>{t("sync.remindSet", { day: status.remind_day })}</span>
              <button className="btn quiet" onClick={() => setReminder(false)} disabled={busy}>{t("sync.remindOff")}</button>
            </div>
          ) : (
            <form className="row" onSubmit={(e) => { e.preventDefault(); setReminder(true); }}>
              <label htmlFor="sync-day">{t("sync.remindDay")}</label>
              <select className="text-input" id="sync-day" value={day} onChange={(e) => setDay(Number(e.target.value))}>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <label className="sr-only" htmlFor="sync-rphone">{t("sync.phone")}</label>
              <input className="text-input" id="sync-rphone" type="tel" inputMode="tel" placeholder={t("sync.phone")} value={remindPhone} onChange={(e) => setRemindPhone(tidyPhone(e.target.value))} />
              <button className="btn" disabled={busy || remindPhone.replace(/\D/g, "").length < 10}>{t("sync.remindOn")}</button>
            </form>
          )}
          {!confirmDelete ? (
            <button className="btn quiet danger" onClick={() => setConfirmDelete(true)} disabled={busy}>{t("sync.deleteAll")}</button>
          ) : (
            <div className="row" role="alert">
              <span>{t("sync.deleteConfirm")}</span>
              <button className="btn danger" onClick={deleteAll} disabled={busy}>{t("myplans.confirmDelete")}</button>
              <button className="btn quiet" onClick={() => setConfirmDelete(false)}>{t("myplans.cancel")}</button>
            </div>
          )}
        </>
      )}
      {note && <p className={note.bad ? "field-error" : "ok-note"} role="status">{note.text}</p>}
    </section>
  );
}
