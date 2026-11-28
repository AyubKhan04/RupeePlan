import type { Answers, PlanResponse } from "./types";

export class ApiError extends Error {
  constructor(public status: number) {
    super(`API error ${status}`);
  }
}

export function readyForPlans(a: Answers): boolean {
  return Boolean(a.stage && a.invest_type && a.amount && a.years);
}

export async function fetchPlans(a: Answers, signal?: AbortSignal): Promise<PlanResponse> {
  const body = {
    stage: a.stage,
    invest_type: a.invest_type,
    amount: a.amount,
    years: a.years,
    risk: a.risk ?? 1,
    readiness: {
      emergency_fund: a.emergency_fund ?? null,
      health_insurance: a.health_insurance ?? null,
      term_insurance: a.term_insurance ?? null,
    },
  };
  const res = await fetch("/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as PlanResponse;
}
