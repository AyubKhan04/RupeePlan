export type Stage = "student" | "early" | "mid" | "retired";
export type InvestType = "monthly" | "onetime";
export type YesNo = "yes" | "no" | "unsure";
export type Years = 1 | 3 | 5 | 10;
export type Risk = 0 | 1 | 2;

export interface Answers {
  stage?: Stage;
  emergency_fund?: YesNo;
  health_insurance?: YesNo;
  term_insurance?: YesNo;
  invest_type?: InvestType;
  amount?: number;
  years?: Years;
  risk?: Risk;
}

export type PlanId = "safe" | "balanced" | "growth";

export interface PlanLine {
  product: string;
  weight: number;
  amount: number;
  kind: "fixed" | "market";
  invested: number;
  value: { fixed: number } | { bad: number; normal: number; good: number };
  rate: number | { bad: number; normal: number; good: number };
  notes: string[];
  payout_quarterly: number | null;
}

export interface Plan {
  id: PlanId;
  risk_line: string;
  lines: PlanLine[];
  total_invested: number;
  has_market: boolean;
  totals: { fixed: number } | { bad: number; normal: number; good: number };
  gain: Record<string, number>;
  notes: string[];
}

export interface PlanResponse {
  plans: Plan[];
  recommended: PlanId;
  recommended_reasons: string[];
  readiness_steps: string[];
  savings_account_value: number;
  rates_updated_on: string;
}
