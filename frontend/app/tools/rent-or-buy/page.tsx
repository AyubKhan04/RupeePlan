"use client";

import { useState } from "react";
import { MoneyField, NumberField, useMoney } from "@/components/Form";
import ToolPage from "@/components/ToolPage";
import { postJSON } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

type Result = {
  emi: number; down_payment: number; upfront_costs: number; buyer_wealth: number; renter_wealth: number;
  verdict: "buy" | "rent" | "close"; home_value_end: number; loan_left: number;
};

export default function RentOrBuy() {
  const { t } = useI18n();
  const money = useMoney();
  const [price, setPrice] = useState<number | null>(6000000);
  const [rent, setRent] = useState<number | null>(20000);
  const [down, setDown] = useState(20);
  const [rate, setRate] = useState(8.5);
  const [loanYears, setLoanYears] = useState(20);
  const [years, setYears] = useState(15);
  const [rentGrowth, setRentGrowth] = useState(5);
  const [priceGrowth, setPriceGrowth] = useState(5);
  const [ret, setRet] = useState(10);
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState(false);

  const submit = async () => {
    if (!price || !rent) return;
    try {
      setError(false);
      setRes(await postJSON<Result>("/api/tools/rent-or-buy", {
        price, rent, down_pct: down, loan_rate: rate, loan_years: loanYears, years,
        rent_growth: rentGrowth, price_growth: priceGrowth, invest_return: ret,
      }));
    } catch {
      setError(true);
    }
  };
  const yrs = t("plans.yearsN", { n: years });

  return (
    <ToolPage
      title={t("tools.rentbuy.name")}
      intro={t("tools.rentbuy.blurb")}
      onSubmit={submit}
      form={
        <>
          <MoneyField id="price" label={t("tools.rentbuy.price")} value={price} onChange={setPrice} min={100000} />
          <MoneyField id="rent" label={t("tools.rentbuy.rent")} value={rent} onChange={setRent} min={500} />
          <div className="field-row">
            <NumberField id="down" label={t("tools.rentbuy.down")} value={down} onChange={setDown} min={0} max={100} />
            <NumberField id="rate" label={t("tools.rentbuy.rate")} value={rate} onChange={setRate} min={0} max={25} step={0.05} />
            <NumberField id="ly" label={t("tools.rentbuy.loanYears")} value={loanYears} onChange={setLoanYears} min={1} max={30} />
            <NumberField id="yrs" label={t("tools.rentbuy.years")} value={years} onChange={setYears} min={1} max={30} />
            <NumberField id="rg" label={t("tools.rentbuy.rentGrowth")} value={rentGrowth} onChange={setRentGrowth} min={0} max={20} step={0.5} />
            <NumberField id="pg" label={t("tools.rentbuy.priceGrowth")} value={priceGrowth} onChange={setPriceGrowth} min={-10} max={20} step={0.5} />
          </div>
          <NumberField id="ret" label={t("tools.rentbuy.investReturn")} value={ret} onChange={setRet} min={0} max={20} step={0.5} />
        </>
      }
      result={
        error ? <p role="alert">{t("plans.error")}</p> : res && (
          <>
            <p className={`verdict${res.verdict === "close" ? " warn" : ""}`}>{t(`tools.rentbuy.verdict_${res.verdict}`)}</p>
            <div className="stat-grid">
              <div className={`stat${res.verdict === "buy" ? " win" : ""}`}>
                <div className="k">🏠 {t("tools.rentbuy.buyer", { years: yrs })}</div>
                <div className="v">{money(res.buyer_wealth)}</div>
              </div>
              <div className={`stat${res.verdict === "rent" ? " win" : ""}`}>
                <div className="k">📈 {t("tools.rentbuy.renter", { years: yrs })}</div>
                <div className="v">{money(res.renter_wealth)}</div>
              </div>
              <div className="stat">
                <div className="k">{t("tools.rentbuy.emi")}</div>
                <div className="v">{formatINR(res.emi)}</div>
              </div>
              <div className="stat">
                <div className="k">{t("tools.rentbuy.upfront")}</div>
                <div className="v">{money(res.down_payment + res.upfront_costs)}</div>
              </div>
            </div>
            <p className="small-note">{t("tools.rentbuy.explain")}</p>
          </>
        )
      }
    />
  );
}
