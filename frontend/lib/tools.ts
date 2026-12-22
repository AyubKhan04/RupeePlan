import type { IconName } from "@/components/Icon";
import type { Stage } from "./types";

export const TOOLS: { id: string; href: string; icon: IconName; key: string; stages: Stage[] }[] = [
  { id: "retirement", href: "/tools/retirement-income", icon: "plant", key: "retirement", stages: ["retired", "mid"] },
  { id: "rentbuy", href: "/tools/rent-or-buy", icon: "home", key: "rentbuy", stages: ["early", "mid"] },
  { id: "loan", href: "/tools/loan-or-invest", icon: "scales", key: "loan", stages: ["early", "mid"] },
  { id: "gold", href: "/tools/gold", icon: "coins", key: "gold", stages: ["student", "early", "mid", "retired"] },
  { id: "taxtips", href: "/tools/tax-tips", icon: "receipt", key: "taxtips", stages: ["early", "mid", "retired"] },
];
