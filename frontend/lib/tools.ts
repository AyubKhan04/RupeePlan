import type { Stage } from "./types";

export const TOOLS: { id: string; href: string; icon: string; key: string; stages: Stage[] }[] = [
  { id: "retirement", href: "/tools/retirement-income", icon: "🪴", key: "retirement", stages: ["retired", "mid"] },
  { id: "rentbuy", href: "/tools/rent-or-buy", icon: "🏠", key: "rentbuy", stages: ["early", "mid"] },
  { id: "loan", href: "/tools/loan-or-invest", icon: "⚖️", key: "loan", stages: ["early", "mid"] },
  { id: "gold", href: "/tools/gold", icon: "🪙", key: "gold", stages: ["student", "early", "mid", "retired"] },
  { id: "taxtips", href: "/tools/tax-tips", icon: "🧾", key: "taxtips", stages: ["early", "mid", "retired"] },
];
