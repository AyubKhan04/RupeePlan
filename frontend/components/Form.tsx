"use client";

import { useEffect, useState } from "react";
import { formatINR, formatShort, parseAmount } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

/** A rupee amount box that accepts "25,000", "2.5 lakh", "1 crore" and shows it back in Indian style. */
export function MoneyField({
  id, label, value, onChange, min = 0, max = 1_00_00_00_000, optional = false,
}: {
  id: string; label: string; value: number | null; onChange: (v: number | null) => void;
  min?: number; max?: number; optional?: boolean;
}) {
  const { m } = useI18n();
  const [text, setText] = useState(value ? formatINR(value).replace("₹", "") : "");
  useEffect(() => {
    if (value !== null && parseAmount(text) !== value) setText(formatINR(value).replace("₹", ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const parsed = parseAmount(text);
  const bad = text.trim() !== "" && (parsed === null || parsed < min || parsed > max);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        placeholder={optional ? "—" : "₹"}
        aria-invalid={bad}
        aria-describedby={`${id}-hint`}
        onChange={(e) => {
          setText(e.target.value);
          const p = parseAmount(e.target.value);
          onChange(p !== null && p >= min && p <= max ? p : null);
        }}
      />
      <p className="hint" id={`${id}-hint`}>
        {bad ? `${formatINR(min)} – ${formatShort(max, m.money)}` : parsed && parsed >= 100000 ? formatShort(parsed, m.money) : ""}
      </p>
    </div>
  );
}

export function NumberField({
  id, label, value, onChange, min, max, step = 1,
}: {
  id: string; label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (Number.isFinite(v)) onChange(Math.max(min, Math.min(max, v)));
        }}
      />
    </div>
  );
}

export function Chips<T extends string | number>({
  label, options, value, onChange,
}: {
  label: string; options: { value: T; label: string }[]; value: T | undefined; onChange: (v: T) => void;
}) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="label">{label}</span>
      <div className="chips">
        {options.map((o) => (
          <button key={String(o.value)} type="button" className="chip" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function useTaxOptions() {
  const { t } = useI18n();
  return [
    { value: "upto12", label: t("q.tax.upto12") },
    { value: "12to16", label: t("q.tax.b12to16") },
    { value: "16to20", label: t("q.tax.b16to20") },
    { value: "20to24", label: t("q.tax.b20to24") },
    { value: "above24", label: t("q.tax.above24") },
  ] as const;
}

export function useMoney() {
  const { m } = useI18n();
  return (v: number) => (Math.abs(v) >= 100000 ? formatShort(v, m.money) : formatINR(v));
}
