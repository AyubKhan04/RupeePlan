export type Stage = "student" | "early" | "mid" | "retired";
export type InvestType = "monthly" | "onetime";
export type YesNo = "yes" | "no" | "unsure";
export type Years = number; // 1 to 30
export type Mode = "invest" | "goal";
export type TaxBand = "upto12" | "12to16" | "16to20" | "20to24" | "above24" | "unsure";
export type Risk = 0 | 1 | 2;

export interface Answers {
  mode?: Mode;
  stage?: Stage;
  emergency_fund?: YesNo;
  health_insurance?: YesNo;
  term_insurance?: YesNo;
  invest_type?: InvestType;
  amount?: number;
  years?: Years;
  risk?: Risk;
  tax?: TaxBand;
  goal?: string;
  target?: number;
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
  after_tax: Record<string, number> | null;
  in_todays_money: Record<string, number>;
  notes: string[];
  needed?: number;
}

export interface PlanResponse {
  plans: Plan[];
  recommended: PlanId;
  recommended_reasons: string[];
  readiness_steps: string[];
  savings_account_value: number;
  savings_account_today: number;
  inflation_rate: number;
  today_value_of_target: number | null;
  notes: string[];
  needed?: Record<PlanId, number>;
  target?: number;
  rates_updated_on: string;
}
