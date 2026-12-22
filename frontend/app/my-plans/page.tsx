"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchPlans, getJSON, readyForPlans } from "@/lib/api";
import { formatShort } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { headline, loadSaved, queueOpen, storeSaved } from "@/lib/myplans";
import { cleanName, readPlanFile, sanitizeAnswers, type SavedPlan } from "@/lib/planfile";
import { track } from "@/lib/track";
import SyncCard from "@/components/SyncCard";
import type { Answers, PlanResponse } from "@/lib/types";
import Icon from "@/components/Icon";
import PlanMark from "@/components/PlanMark";
import HeadArt from "@/components/HeadArt";

export default function MyPlansPage() {
  const { t, m, lang } = useI18n();
  const router = useRouter();
  const [list, setList] = useState<SavedPlan[]>([]);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [compare, setCompare] = useState<{ plan: SavedPlan; res: PlanResponse | null }[] | null>(null);
  const [code, setCode] = useState("");
  const [codeErr, setCodeErr] = useState(false);
  const [fileErr, setFileErr] = useState(false);

  useEffect(() => setList(loadSaved()), []);
  const update = (next: SavedPlan[]) => {
    setList(next);
    storeSaved(next);
  };

  const money = (n: number) => formatShort(n, m.money);
  const yearsText = (y?: number) => (y === 1 ? t("plans.years1") : t("plans.yearsN", { n: y ?? 1 }));
  const summary = (a: Answers) =>
    a.mode === "goal"
      ? t("myplans.summaryGoal", { target: money(a.target ?? 0), years: yearsText(a.years) })
      : t("myplans.summaryInvest", {
          amount: money(a.amount ?? 0),
          how: a.invest_type === "onetime" ? t("myplans.onetime") : t("myplans.monthly"),
          years: yearsText(a.years),
        });
  const day = (iso: string) => new Date(iso).toLocaleDateString(lang === "en" ? "en-IN" : `${lang}-IN`, { day: "numeric", month: "short", year: "numeric" });

  const open = (a: Answers) => {
    queueOpen(a);
    router.push("/");
  };

  const runCompare = async () => {
    const chosen = list.filter((p) => picked.includes(p.id));
    setCompare(chosen.map((plan) => ({ plan, res: null })));
    const results = await Promise.all(
      chosen.map(async (plan) => ({ plan, res: readyForPlans(plan.answers) ? await fetchPlans(plan.answers).catch(() => null) : null })),
    );
    setCompare(results);
  };

  const openCode = async () => {
    setCodeErr(false);
    try {
      const c = code.trim().slice(0, 20);
      const r = await getJSON<{ kind: string; code: string; data: unknown }>(`/api/plan-codes/${encodeURIComponent(c)}`);
      if (r.kind === "trip") {
        router.push(`/travel?code=${encodeURIComponent(r.code)}`);
        return;
      }
      const a = sanitizeAnswers(r.data);
      if (!a) throw new Error("bad");
      track("plan_code_opened");
      open(a);
    } catch {
      setCodeErr(true);
    }
  };

  const openFile = async (f: File | undefined) => {
    setFileErr(false);
    if (!f || f.size > 20_000) {
      setFileErr(true);
      return;
    }
    const p = readPlanFile(await f.text());
    if (!p) setFileErr(true);
    else open(p.answers);
  };

  return (
    <main className="page" id="main">
      <div className="page-head with-art">
        <h1>{t("myplans.title")}</h1>
        <p>{t("myplans.intro")}</p>
        <HeadArt name="passbook" />
      </div>

      <div className="myplans-layout">
        <section className="card" aria-labelledby="saved-h">
          <h2 id="saved-h" className="sr-only">{t("myplans.title")}</h2>
          {list.length === 0 ? (
            <div className="empty">
              <p>{t("myplans.empty")}</p>
              <Link className="btn" href="/">{t("myplans.makePlan")}</Link>
            </div>
          ) : (
            <>
              <p className="small-note">{t("myplans.compareHint")}</p>
              <ul className="saved-list">
                {list.map((p) => (
                  <li key={p.id} className="saved-item">
                    <input
                      type="checkbox"
                      id={`pick-${p.id}`}
                      checked={picked.includes(p.id)}
                      disabled={!picked.includes(p.id) && picked.length >= 3}
                      onChange={(e) => setPicked((cur) => (e.target.checked ? [...cur, p.id] : cur.filter((x) => x !== p.id)))}
                      aria-label={`${t("myplans.compare")}: ${p.name}`}
                    />
                    <div className="saved-main">
                      {renaming === p.id ? (
                        <form
                          className="custom-row"
                          onSubmit={(e) => {
                            e.preventDefault();
                            update(list.map((x) => (x.id === p.id ? { ...x, name: cleanName(newName) || x.name } : x)));
                            setRenaming(null);
                          }}
                        >
                          <input className="text-input" aria-label={t("actions.nameLabel")} value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} autoFocus />
                          <button className="btn" type="submit">{t("myplans.save")}</button>
                          <button className="btn quiet" type="button" onClick={() => setRenaming(null)}>{t("myplans.cancel")}</button>
                        </form>
                      ) : (
                        <label htmlFor={`pick-${p.id}`} className="saved-name">{p.name}</label>
                      )}
                      <div className="saved-meta">{summary(p.answers)} · {t("myplans.savedOn", { date: day(p.savedAt) })}</div>
                    </div>
                    <div className="saved-btns">
                      {deleting === p.id ? (
                        <>
                          <button className="btn danger" onClick={() => { update(list.filter((x) => x.id !== p.id)); setPicked((c) => c.filter((x) => x !== p.id)); setDeleting(null); }}>{t("myplans.confirmDelete")}</button>
                          <button className="btn quiet" onClick={() => setDeleting(null)}>{t("myplans.cancel")}</button>
                        </>
                      ) : (
                        <>
                          <button className="btn" onClick={() => open(p.answers)}>{t("myplans.open")}</button>
                          <button className="btn quiet" onClick={() => { setRenaming(p.id); setNewName(p.name); }}>{t("myplans.rename")}</button>
                          <button className="btn quiet" onClick={() => setDeleting(p.id)}>{t("myplans.delete")}</button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <button className="btn secondary" disabled={picked.length < 2} onClick={runCompare}><Icon name="columns" /> {t("myplans.compare")}</button>
            </>
          )}

          {compare && (
            <div className="compare-box" aria-live="polite">
              <h2 className="sub-title">{t("myplans.compareTitle")}</h2>
              <div className="table-wrap">
                <table className="compare-table">
                  <thead>
                    <tr>
                      <th scope="col">{t("myplans.compareCol")}</th>
                      <th scope="col">{t("myplans.invested")}</th>
                      <th scope="col"><PlanMark id="safe" /> {t("plans.safe")}</th>
                      <th scope="col"><PlanMark id="balanced" /> {t("plans.balanced")}</th>
                      <th scope="col"><PlanMark id="growth" /> {t("plans.growth")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compare.map(({ plan, res }) => (
                      <tr key={plan.id}>
                        <th scope="row">{plan.name}<div className="small-note">{summary(plan.answers)}</div></th>
                        <td>{res ? money(res.plans[0].total_invested) : "…"}</td>
                        {(["safe", "balanced", "growth"] as const).map((id) => {
                          const pl = res?.plans.find((x) => x.id === id);
                          return <td key={id}>{pl ? money(headline(pl)) : "…"}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        <aside className="myplans-side">
          <SyncCard onChange={setList} />
          <form
            className="card"
            onSubmit={(e) => {
              e.preventDefault();
              openCode();
            }}
          >
            <h2 className="sub-title">{t("myplans.openCode")}</h2>
            <label className="field-label" htmlFor="code-in">{t("myplans.codeLabel")}</label>
            <div className="custom-row">
              <input id="code-in" className="text-input code-input" value={code} onChange={(e) => setCode(e.target.value)} maxLength={12} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
              <button className="btn" type="submit" disabled={code.trim().length < 6}>{t("myplans.open")}</button>
            </div>
            {codeErr && <p className="field-error" role="alert">{t("myplans.codeNotFound")}</p>}
          </form>
          <div className="card">
            <h2 className="sub-title">{t("myplans.openFile")}</h2>
            <input type="file" accept=".json,application/json" aria-label={t("myplans.openFile")} onChange={(e) => openFile(e.target.files?.[0])} />
            {fileErr && <p className="field-error" role="alert">{t("myplans.fileBad")}</p>}
          </div>
        </aside>
      </div>
    </main>
  );
}
