import type { Answers, PlanResponse } from "./types";

export class ApiError extends Error {
  constructor(public status: number) {
    super(`API error ${status}`);
  }
}

export function readyForPlans(a: Answers): boolean {
  if (a.mode === "goal") return Boolean(a.stage && a.target && a.years);
  return Boolean(a.stage && a.invest_type && a.amount && a.years);
}

export async function fetchPlans(a: Answers, signal?: AbortSignal): Promise<PlanResponse> {
  const readiness = {
    emergency_fund: a.emergency_fund ?? null,
    health_insurance: a.health_insurance ?? null,
    term_insurance: a.term_insurance ?? null,
  };
  const goal = a.mode === "goal";
  const body = goal
    ? { stage: a.stage, invest_type: "monthly", target: a.target, years: a.years, risk: a.risk ?? 1, readiness, tax: a.tax ?? null }
    : { stage: a.stage, invest_type: a.invest_type, amount: a.amount, years: a.years, risk: a.risk ?? 1, readiness, tax: a.tax ?? null };
  const res = await fetch(goal ? "/api/goal" : "/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as PlanResponse;
}

export async function postJSON<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as T;
}

export async function getJSON<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as T;
}

/** PUT or DELETE with a JSON body (same-origin, so the sign-in cookie goes along). */
export async function sendJSON<T>(method: "PUT" | "DELETE", url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as T;
}
