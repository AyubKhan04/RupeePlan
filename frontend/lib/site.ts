import type { Metadata } from "next";

/** The public address of the site. Set NEXT_PUBLIC_SITE_URL if it ever moves to its own domain. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://rupee-route.vercel.app").replace(/\/+$/, "");

export const SITE_NAME = "RupeeRoute";

/** The picture shown when a link is shared on WhatsApp, Facebook, X and so on. */
export const OG_IMAGE = {
  url: "/og.png",
  width: 1200,
  height: 630,
  alt: "RupeeRoute: simple investment plans in plain words, in English and 22 Indian languages",
};

/** Search titles and descriptions for every public page. Pages listed here go in the sitemap. */
export const PAGES: Record<string, { title: string; description: string; priority: number }> = {
  "/": {
    title: "RupeeRoute: simple investment plans, no sign-up",
    description:
      "Answer a few easy questions and get clear investment plans in plain words, in English and 22 Indian languages. Free, no sign-up, no personal data.",
    priority: 1,
  },
  "/tools": {
    title: "Free money tools",
    description: "Simple calculators for gold, rent or buy, loan or invest, retirement income and tax-saving tips. Free, in plain words.",
    priority: 0.8,
  },
  "/travel": {
    title: "Trip budget planner",
    description: "Work out what a trip in India will cost and how much to save each month to pay for it without a loan.",
    priority: 0.8,
  },
  "/scam-check": {
    title: "Is this investment offer a scam?",
    description: "Paste a message or describe an offer and see the warning signs of investment scams, explained simply.",
    priority: 0.8,
  },
  "/glossary": {
    title: "Money words made simple",
    description: "Plain-language meanings of SIP, FD, RD, PPF, mutual fund, NAV, inflation and other money words.",
    priority: 0.6,
  },
  "/how-we-calculate": {
    title: "How we calculate",
    description: "The rates, assumptions and formulas RupeeRoute uses for every plan, shown openly.",
    priority: 0.5,
  },
  "/tools/gold": {
    title: "Gold: what will it be worth?",
    description: "See what gold bought today might be worth later, compared with other ways to save.",
    priority: 0.6,
  },
  "/tools/rent-or-buy": {
    title: "Rent or buy a home?",
    description: "Compare renting and investing the difference with buying a home on a loan, in simple numbers.",
    priority: 0.6,
  },
  "/tools/loan-or-invest": {
    title: "Pay off the loan or invest?",
    description: "See whether extra money does more for you paying off a loan early or invested.",
    priority: 0.6,
  },
  "/tools/retirement-income": {
    title: "Retirement income calculator",
    description: "Find out how long your savings could pay you a monthly income after you stop working.",
    priority: 0.6,
  },
  "/tools/tax-tips": {
    title: "Simple tax-saving tips",
    description: "Common ways to save income tax in India, explained in plain words.",
    priority: 0.6,
  },
  "/my-plans": {
    title: "My saved plans",
    description: "Plans you saved on this device. Compare them side by side or print one for your bank.",
    priority: 0.3,
  },
  "/legal/disclaimer": { title: "Disclaimer", description: "What RupeeRoute is and is not. It gives education, not financial advice.", priority: 0.2 },
  "/legal/privacy": { title: "Privacy", description: "RupeeRoute needs no sign-up and keeps your answers on your own device.", priority: 0.2 },
  "/legal/terms": { title: "Terms of use", description: "The terms for using RupeeRoute, a free education tool for simple investment and trip plans.", priority: 0.2 },
};

/** Metadata for one page: its title, description, link to itself and share preview. */
export function pageMeta(path: string): Metadata {
  const p = PAGES[path];
  const fullTitle = path === "/" ? p.title : `${p.title} | ${SITE_NAME}`;
  return {
    title: { absolute: fullTitle },
    description: p.description,
    alternates: { canonical: path },
    // Next.js replaces (not merges) these per page, so the shared parts are repeated here.
    openGraph: { type: "website", siteName: SITE_NAME, locale: "en_IN", title: fullTitle, description: p.description, url: path, images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title: fullTitle, description: p.description, images: [OG_IMAGE.url] },
  };
}
