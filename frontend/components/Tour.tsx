"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import Icon, { type IconName } from "./Icon";
import { load, save } from "@/lib/storage";

export const TOUR_DONE_EVENT = "rr:tourDone";

const ICONS: IconName[] = ["list", "columns", "save"];

/** Three short cards on a first visit to the planner. Shown once; Skip or Done hides it for good. */
export function Tour() {
  const { t, m } = useI18n();
  const [step, setStep] = useState<number | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!load<boolean>("tourDone", false)) setStep(0);
  }, []);

  useEffect(() => {
    if (step !== null) nextRef.current?.focus();
  }, [step]);

  if (step === null) return null;
  const steps = m.tour.steps;
  const s = steps[step];

  const finish = () => {
    save("tourDone", true);
    setStep(null);
    window.dispatchEvent(new Event(TOUR_DONE_EVENT));
  };

  return (
    <div className="tour no-print" role="dialog" aria-modal="false" aria-labelledby="tour-title" onKeyDown={(e) => e.key === "Escape" && finish()}>
      <div className="tour-card">
        <div className="tour-top">
          <Icon name={ICONS[step] ?? "info"} className="tour-icon" />
          <span className="small-note">{t("tour.step", { n: step + 1, total: steps.length })}</span>
        </div>
        <h2 id="tour-title">{s.title}</h2>
        <p>{s.body}</p>
        <div className="row">
          <button className="btn quiet" onClick={finish}>{t("tour.skip")}</button>
          {step > 0 && <button className="btn secondary" onClick={() => setStep(step - 1)}>{t("tour.back")}</button>}
          <button ref={nextRef} className="btn" onClick={() => (step < steps.length - 1 ? setStep(step + 1) : finish())}>
            {step < steps.length - 1 ? t("tour.next") : t("tour.done")}
          </button>
        </div>
      </div>
    </div>
  );
}
