"use client";

import { useEffect, useMemo, useState } from "react";
import { ApiError, getJSON, postJSON } from "@/lib/api";
import { formatINR, formatShort, shortDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { whatsappLink } from "@/lib/planfile";
import { load, save } from "@/lib/storage";
import { track } from "@/lib/track";
import { ReadAloud } from "@/components/ReadAloud";
import { SaveForTrip } from "@/components/SaveForTrip";
import { LINKS, sanitizeTrip, type Level, type Place, type TripForm, type TripResult } from "@/lib/travel";
import Icon from "@/components/Icon";
import HeadArt from "@/components/HeadArt";

const DEFAULT: TripForm = { origin: "chennai", stops: [{ city: "munnar", days: 3 }], people: 2, level: "mid", month: new Date().getMonth() + 1 };
const LEVELS: Level[] = ["budget", "mid", "comfort"];

export default function TravelPage() {
  const { t, m, lang } = useI18n();
  const [places, setPlaces] = useState<Place[]>([]);
  const [form, setForm] = useState<TripForm>(DEFAULT);
  const [res, setRes] = useState<TripResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);

  const locale = lang === "en" ? "en-IN" : `${lang}-IN`;
  const monthName = (n: number) => new Date(2026, n - 1, 1).toLocaleDateString(locale, { month: "long" });
  const names = useMemo(() => Object.fromEntries(places.map((p) => [p.id, p.name])), [places]);
  const name = (id: string) => names[id] ?? id;
  const money = (n: number) => formatINR(n);
  const short = (n: number) => (n >= 1_00_000 ? formatShort(n, m.money) : formatINR(n));

  const run = async (f: TripForm) => {
    if (f.stops.some((s) => s.city === f.origin)) {
      setError(t("travel.sameAsStart"));
      return;
    }
    if (f.stops.reduce((a, s) => a + s.days, 0) > 30) {
      setError(t("travel.tooManyDays"));
      return;
    }
    setBusy(true);
    setError(null);
    setCode(null);
    try {
      const r = await postJSON<TripResult>("/api/travel/plan", f);
      setRes(r);
      save("trip", f);
      track("trip_planned");
    } catch (e) {
      setError(e instanceof ApiError && e.status === 429 ? t("plans.tooMany") : t("plans.error"));
    } finally {
      setBusy(false);
    }
  };

  // Load places, then a trip from a code (?code=), from Saved plans, or the last one used.
  useEffect(() => {
    getJSON<{ places: Place[] }>("/api/travel/places")
      .then(async ({ places: list }) => {
        setPlaces(list);
        const known = new Set(list.map((p) => p.id));
        const params = new URLSearchParams(window.location.search);
        const c = params.get("code");
        let start: TripForm | null = null;
        if (c && c.length <= 20) {
          window.history.replaceState(null, "", window.location.pathname);
          try {
            const r = await getJSON<{ kind: string; data: unknown }>(`/api/plan-codes/${encodeURIComponent(c)}`);
            if (r.kind === "trip") start = sanitizeTrip(r.data, known);
          } catch {
            setError(m.myplans.codeNotFound);
          }
        }
        start = start ?? sanitizeTrip(load<unknown>("trip", null), known);
        if (start) {
          setForm(start);
          run(start);
        }
      })
      .catch(() => setError(t("plans.error")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setStop = (i: number, patch: Partial<{ city: string; days: number }>) =>
    setForm((f) => ({ ...f, stops: f.stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));

  const placeOptions = places.map((p) => (
    <option key={p.id} value={p.id}>{p.name}{p.state && p.state !== p.name ? `, ${p.state}` : ""}</option>
  ));

  const makeCode = async () => {
    if (code) return code;
    try {
      const r = await postJSON<{ code: string }>("/api/plan-codes", { kind: "trip", data: form });
      setCode(r.code);
      track("plan_code_made");
      return r.code;
    } catch {
      setError(t("actions.error"));
      return null;
    }
  };

  const share = async () => {
    if (!res) return;
    const w = window.open("", "_blank");
    const c = await makeCode();
    const text = t("travel.shareText", {
      places: form.stops.map((s) => name(s.city)).join(", "),
      days: res.days, people: res.people, total: short(res.totals.total), perPerson: short(res.totals.per_person),
      link: `${window.location.origin}/travel${c ? `?code=${c}` : ""}`,
    });
    track("plan_shared");
    if (w) {
      w.opener = null;
      w.location.href = whatsappLink(text);
    } else window.location.href = whatsappLink(text);
  };

  return (
    <main className="page" id="main">
      <div className="page-head with-art">
        <h1>{t("travel.title")}</h1>
        <p>{t("travel.intro")}</p>
        <HeadArt name="train" />
      </div>
      <div className="tool-layout travel-layout">
        <form
          className="card tool-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(form);
          }}
        >
          <div className="field">
            <label htmlFor="t-from">{t("travel.from")}</label>
            <select id="t-from" value={form.origin} onChange={(e) => setForm({ ...form, origin: e.target.value })}>{placeOptions}</select>
          </div>

          <fieldset className="stops">
            <legend className="field-label">{t("travel.places")}</legend>
            {form.stops.map((s, i) => (
              <div className="stop-row" key={i}>
                <div className="field grow">
                  <label htmlFor={`t-stop-${i}`} className="sr-only">{t("travel.place", { n: i + 1 })}</label>
                  <select id={`t-stop-${i}`} value={s.city} onChange={(e) => setStop(i, { city: e.target.value })}>{placeOptions}</select>
                </div>
                <div className="field days">
                  <label htmlFor={`t-days-${i}`} className="sr-only">{t("travel.days")}</label>
                  <input id={`t-days-${i}`} type="number" min={1} max={15} value={s.days} inputMode="numeric"
                    onChange={(e) => setStop(i, { days: Math.max(1, Math.min(15, Number(e.target.value) || 1)) })} />
                  <span className="days-suffix" aria-hidden="true">{t("travel.days")}</span>
                </div>
                {form.stops.length > 1 && (
                  <button type="button" className="btn quiet" aria-label={`${t("travel.remove")}: ${name(s.city)}`}
                    onClick={() => setForm({ ...form, stops: form.stops.filter((_, j) => j !== i) })}><Icon name="close" /></button>
                )}
              </div>
            ))}
            {form.stops.length < 5 && (
              <button type="button" className="btn secondary small"
                onClick={() => setForm({ ...form, stops: [...form.stops, { city: places.find((p) => !form.stops.some((s) => s.city === p.id) && p.id !== form.origin)?.id ?? "goa", days: 2 }] })}>
                <Icon name="plus" /> {t("travel.addPlace")}
              </button>
            )}
          </fieldset>

          <div className="field">
            <span className="label" id="t-people-l">{t("travel.people")}</span>
            <div className="stepper" role="group" aria-labelledby="t-people-l">
              <button type="button" className="tool-btn" aria-label={t("travel.fewer")} disabled={form.people <= 1} onClick={() => setForm({ ...form, people: form.people - 1 })}><Icon name="minus" /></button>
              <output aria-live="polite">{form.people}</output>
              <button type="button" className="tool-btn" aria-label={t("travel.more")} disabled={form.people >= 20} onClick={() => setForm({ ...form, people: form.people + 1 })}><Icon name="plus" /></button>
            </div>
          </div>

          <div className="field">
            <span className="label" id="t-level-l">{t("travel.level")}</span>
            <div className="options level-options" role="group" aria-labelledby="t-level-l">
              {LEVELS.map((l) => (
                <button type="button" key={l} className="option" aria-pressed={form.level === l} onClick={() => setForm({ ...form, level: l })}>
                  <span className="option-text">
                    <span className="option-label">{t(`travel.${l}`)}</span>
                    <span className="option-sub">{t(`travel.${l}Sub`)}</span>
                  </span>
                  <Icon name="check" className="option-check" />
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="t-month">{t("travel.month")}</label>
            <select id="t-month" value={form.month} onChange={(e) => setForm({ ...form, month: Number(e.target.value) })}>
              {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{monthName(i + 1)}</option>)}
            </select>
          </div>

          <button className="btn" type="submit" disabled={busy || !places.length}>{busy ? t("travel.planning") : t("travel.plan")}</button>
          {error && <p className="field-error" role="alert">{error}</p>}
        </form>

        <section className="card result trip-result" aria-live="polite" aria-labelledby="trip-total">
          {!res ? (
            <p className="small-note">{t("tools.fillIn")}</p>
          ) : (
            <>
              <ReadAloud
                text={() =>
                  [
                    t("travel.total"),
                    short(res.totals.total),
                    t("travel.forPeople", { people: res.people, days: res.days }),
                    `${t("travel.perPerson")}: ${short(res.totals.per_person)}`,
                    `${t("travel.perDay")}: ${short(res.totals.per_day)}`,
                  ].join(". ")
                }
              />
              <div className="trip-summary">
                <div className="stat win">
                  <div className="k" id="trip-total">{t("travel.total")}</div>
                  <div className="v">{money(res.totals.total)}</div>
                  <div className="s">{t("travel.forPeople", { people: res.people, days: res.days })}</div>
                </div>
                <div className="stat"><div className="k">{t("travel.perPerson")}</div><div className="v">{money(res.totals.per_person)}</div></div>
                <div className="stat"><div className="k">{t("travel.perDay")}</div><div className="v">{money(res.totals.per_day)}</div></div>
                <div className="stat"><div className="k">{t("travel.perPersonDay")}</div><div className="v">{money(res.totals.per_person_day)}</div></div>
              </div>

              {res.places.map((p) => (
                <p key={p.city} className={`verdict${p.season === "avoid" || p.season === "peak" ? " warn" : ""}`}>
                  {t(`travel.season.${p.season === "avoid" ? `avoid_${p.avoid_reason}` : p.season}`, { month: monthName(res.month), place: name(p.city) })}
                  {p.season !== "best" && (
                    <span className="small-note season-best"> {t("travel.bestTime", { months: p.best_months.map(monthName).join(", ") })}</span>
                  )}
                </p>
              ))}

              <h2 className="sub-title">{t("travel.gettingThere")}</h2>
              <div className="legs">
                {res.legs.map((l, i) => (
                  <div className="leg" key={i}>
                    <div className="leg-head">
                      <strong>{t("travel.legTitle", { from: name(l.from), to: name(l.to) })}</strong>
                      <span>{t("travel.forGroup", { amount: money(l.total) })}</span>
                    </div>
                    {l.options.length === 0 ? <p className="small-note">{t("travel.noOptions")}</p> : (
                      <ul className="leg-options">
                        {l.options.map((o) => (
                          <li key={o.mode} className={o.recommended ? "chosen" : undefined}>
                            <span className="mode">
                              <Icon name={o.mode === "train" || o.mode === "bus" || o.mode === "flight" ? o.mode : "taxi"} /> {t(`travel.modes.${o.mode}`)}
                              {o.class && <span className="small-note"> · {t(`travel.classes.${o.class}`)}</span>}
                              {o.recommended && <span className="best-pill">{t("travel.best")}</span>}
                            </span>
                            <span className="num">
                              {t("travel.eachWay", { amount: money(o.per_person) })}
                              {o.live && <span className="live-pill"> {t("later.liveFare", { date: shortDate(o.live.date, lang) })}</span>}
                            </span>
                            <span className="small-note">{t("travel.hours", { h: o.hours })}{o.connect_km ? ` · ${t("travel.connect", { km: o.connect_km })}` : ""}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>

              <h2 className="sub-title">{t("travel.atPlace")}</h2>
              <div className="place-cards">
                {res.places.map((p) => (
                  <div className="place-card" key={p.city}>
                    <div className="leg-head"><strong>{name(p.city)}</strong><span>{p.days} {t("travel.days")}</span></div>
                    <table className="data-table">
                      <tbody>
                        {(Object.keys(p.items) as (keyof typeof p.items)[]).map((k) => (
                          <tr key={k}>
                            <th scope="row">{t(`travel.items.${k}`)}{k === "stay" && <div className="small-note">{t("travel.stayNote", { rooms: p.rooms, rate: money(p.room_rate) })}</div>}</th>
                            <td className="num">{money(p.items[k])}</td>
                          </tr>
                        ))}
                        <tr className="total-row"><th scope="row">{t("travel.placeTotal")}</th><td className="num">{money(p.total)}</td></tr>
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>

              <div className="trip-two">
                <div>
                  <h2 className="sub-title">{t("travel.hidden")}</h2>
                  <table className="data-table">
                    <tbody>
                      <tr><th scope="row">{t("travel.hiddenItems.hotel_tax", { low: 5, high: 18 })}</th><td className="num">{money(res.hidden.hotel_tax)}</td></tr>
                      <tr><th scope="row">{t("travel.hiddenItems.booking_fees")}</th><td className="num">{money(res.hidden.booking_fees)}</td></tr>
                      <tr><th scope="row">{t("travel.hiddenItems.extras")}</th><td className="num">{money(res.hidden.extras)}</td></tr>
                      <tr><th scope="row">{t("travel.hiddenItems.buffer", { pct: res.totals.buffer_pct })}</th><td className="num">{money(res.hidden.buffer)}</td></tr>
                    </tbody>
                  </table>
                  <p className="small-note">{t("travel.hiddenNote")}</p>
                </div>
                {res.people > 1 && (
                  <div>
                    <h2 className="sub-title">{t("travel.split")}</h2>
                    <p>{t("travel.splitEach", { amount: money(res.split.per_person) })}</p>
                    <p className="small-note">{t("travel.splitShared", { amount: money(res.split.shared_per_person), own: money(res.split.own_per_person) })}</p>
                    {res.split.per_room && <p className="small-note">{t("travel.splitRoom", { amount: money(res.split.per_room) })}</p>}
                  </div>
                )}
              </div>

              <h2 className="sub-title">{t("travel.dayPlan")}</h2>
              <ol className="day-plan">
                {res.day_plan.map((d) => (
                  <li key={d.day}>
                    <span className="day-n">{t("travel.day", { n: d.day })}</span>
                    <span className="day-what">
                      <strong>{name(d.city)}</strong>
                      {d.travel_from && <span>{t("travel.arrive", { from: name(d.travel_from), h: d.travel_hours ?? "" })}</span>}
                      {d.highlight ? <span lang="en">{d.highlight}</span> : <span>{t("travel.rest")}</span>}
                      {d.depart && <span>{t("travel.depart")}</span>}
                    </span>
                  </li>
                ))}
              </ol>

              <SaveForTrip target={res.totals.total} month={res.month} />

              <div className="row no-print">
                <button className="btn secondary" onClick={makeCode}><Icon name="code" /> {t("travel.code")}</button>
                <button className="btn secondary" onClick={() => window.print()}><Icon name="print" /> {t("actions.print")}</button>
                <button className="btn whatsapp" onClick={share}><Icon name="whatsapp" /> {t("actions.whatsapp")}</button>
              </div>
              {code && (
                <div className="code-box" role="status">
                  <p>{t("travel.codeMade", { code })}</p>
                  <span className="plan-code" lang="en">{code}</span>
                </div>
              )}

              <div>
                <h2 className="sub-title">{t("travel.checkLive")}</h2>
                <ul className="link-list inline">
                  <li><a href={LINKS.train} target="_blank" rel="noopener noreferrer">{t("travel.linkTrain")}<Icon name="out" /></a></li>
                  <li><a href={LINKS.bus} target="_blank" rel="noopener noreferrer">{t("travel.linkBus")}<Icon name="out" /></a></li>
                  <li><a href={LINKS.flight} target="_blank" rel="noopener noreferrer">{t("travel.linkFlight")}<Icon name="out" /></a></li>
                  <li><a href={LINKS.hotel} target="_blank" rel="noopener noreferrer">{t("travel.linkHotel")}<Icon name="out" /></a></li>
                </ul>
              </div>
              <p className="small-note">{t("travel.estimate")} {t("travel.updated", { date: new Date(res.updated_on + "T00:00:00").toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) })}</p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
