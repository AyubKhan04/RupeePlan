import type { Metadata, Viewport } from "next";
import "@fontsource-variable/anek-latin";
import "@fontsource-variable/anek-tamil";
import "@fontsource-variable/anek-devanagari";
import "@fontsource-variable/anek-telugu";
import "@fontsource-variable/anek-kannada";
import "@fontsource-variable/anek-malayalam";
import "@fontsource-variable/anek-bangla";
import "@fontsource-variable/anek-gujarati";
import "@fontsource-variable/anek-odia";
import "@fontsource-variable/anek-gurmukhi";
import "@fontsource/noto-sans/400.css";
import "@fontsource/noto-sans/600.css";
import "@fontsource/noto-sans/700.css";
import "@fontsource/noto-sans-tamil/400.css";
import "@fontsource/noto-sans-tamil/600.css";
import "@fontsource/noto-sans-tamil/700.css";
import "@fontsource/noto-sans-devanagari/400.css";
import "@fontsource/noto-sans-devanagari/600.css";
import "@fontsource/noto-sans-devanagari/700.css";
import "@fontsource/noto-sans-telugu/400.css";
import "@fontsource/noto-sans-telugu/700.css";
import "@fontsource/noto-sans-kannada/400.css";
import "@fontsource/noto-sans-kannada/700.css";
import "@fontsource/noto-sans-malayalam/400.css";
import "@fontsource/noto-sans-malayalam/700.css";
import "@fontsource/noto-sans-bengali/400.css";
import "@fontsource/noto-sans-bengali/700.css";
import "@fontsource/noto-sans-gujarati/400.css";
import "@fontsource/noto-sans-gujarati/700.css";
import "@fontsource/noto-sans-oriya/400.css";
import "@fontsource/noto-sans-oriya/700.css";
import "@fontsource/noto-sans-gurmukhi/400.css";
import "@fontsource/noto-sans-gurmukhi/700.css";
import "@fontsource/noto-nastaliq-urdu/400.css";
import "@fontsource/noto-nastaliq-urdu/700.css";
import "@fontsource/noto-sans-ol-chiki/400.css";
import "@fontsource/noto-sans-ol-chiki/700.css";
import "@fontsource/noto-sans-meetei-mayek/400.css";
import "@fontsource/noto-sans-meetei-mayek/700.css";
import "@fontsource/noto-naskh-arabic/400.css";
import "@fontsource/noto-naskh-arabic/700.css";
import "./globals.css";
import AppShell from "@/components/AppShell";
import { LANGUAGES } from "@/lib/languages";
import { OG_IMAGE, SITE_NAME, SITE_URL } from "@/lib/site";

const DESCRIPTION =
  "Clear investment plans in plain words, in English and 22 Indian languages. Free, no sign-up, no personal data.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "RupeePlan: simple investment plans, no sign-up", template: `%s | ${SITE_NAME}` },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: ["investment plan", "SIP calculator", "FD vs SIP", "mutual fund for beginners", "Tamil", "Hindi", "personal finance India"],
  icons: { icon: "/favicon.svg", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: "default" },
  formatDetection: { telephone: false },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_IN",
    url: "/",
    title: "RupeePlan: simple investment plans, no sign-up",
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
  robots: { index: true, follow: true },
  // Free Google Search Console check. Set this in Vercel to the code Search Console gives you.
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } }
    : {}),
};

// Tells search engines what the site is, so results can show it as a free web app.
const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  url: SITE_URL,
  description: DESCRIPTION,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Any",
  inLanguage: LANGUAGES.map((l) => l.code),
  offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
};

// Internet Explorer can't run this site. Old-style JavaScript on purpose so IE can run it.
// Kept inline so it costs no extra download before the page shows.
const IE_CHECK = `(function(){var u=navigator.userAgent;if(document.documentMode||u.indexOf("MSIE ")>-1||u.indexOf("Trident/")>-1){window.onload=function(){document.body.innerHTML='<div style="font:24px/1.5 Segoe UI,Arial,sans-serif;max-width:640px;margin:80px auto;padding:24px;color:#0b1b33"><h1>RupeePlan</h1><p>Please open this in Chrome, Edge or Firefox.</p></div>'}}})();`;

// Sets light or dark, high contrast and text size before the first paint, so the page never flashes.
// Keep the keys and text sizes in step with lib/storage.ts, lib/theme.ts and TopBar's TEXT_SIZES.
const LOOK_SCRIPT = `(function(){var d=document.documentElement,g=function(k){try{return JSON.parse(localStorage.getItem("rr:v1:"+k))}catch(e){return null}},t=g("theme");if(t!=="dark"&&t!=="light")t=window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.setAttribute("data-theme",t);if(g("contrast")===true)d.setAttribute("data-contrast","high");var z=[16,18,20,22,24,26][g("textSize")];if(z)d.style.fontSize=z+"px"})();`;

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f4a38" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Must run before anything else so Internet Explorer users see a clear message. */}
        <script dangerouslySetInnerHTML={{ __html: IE_CHECK }} />
        <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      </head>
      <body>
        <noscript>
          <p style={{ padding: 24, fontSize: 22 }}>Please turn on JavaScript, or open this in Chrome, Edge or Firefox.</p>
        </noscript>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
