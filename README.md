# RupeeRoute

Clear investment plans in plain words, in English, தமிழ் and हिन्दी. No sign-up, no personal data.

RupeeRoute asks a few simple questions (one at a time, big buttons) and shows
three plans side by side: 🟢 **Safe**, 🟡 **Balanced** and 🔴 **Growth**. Each
shows the rupee split, what you could have at the end (a fixed amount for
fixed products, a bad / normal / good range for market products), the risk in
one line, and which plan fits you best.

> For education only. Not personalised investment advice. Consult a SEBI-registered adviser before investing.

Built week by week from the project plan. Weeks 1 to 8 are done (see Progress below).

![RupeeRoute: questions on the left, three plans on the right](docs/screenshot.png)

## What's in it

| Part | Folder | What it does |
|---|---|---|
| Calculation engine | `backend/app/engine/` | All money maths in plain Python. Never done by AI. |
| Maths tests | `backend/tests/` | 250+ tests: every formula, every combination of answers, the API and the admin page. Run on every change in GitHub Actions. |
| Rates database | `backend/data/rates.seed.json` + SQLite | Every saved version is kept, so changes can be traced and undone. |
| Admin page | `/admin` | Password-protected page to update rates without coding, with history and restore. |
| Website | `frontend/` | Next.js. Desktop layout (questions left, plans right, updating live), A+ / A−, high contrast, keyboard and screen-reader friendly, auto-save, English + Tamil + Hindi, bundled Noto fonts. |

## Run it on your computer

You need **Python 3.11+** and **Node.js 20+**.

**1. Backend (terminal 1)**

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
# Windows PowerShell:  $env:ADMIN_PASSWORD="choose-a-long-password"; $env:COOKIE_SECURE="0"
# macOS/Linux:         export ADMIN_PASSWORD="choose-a-long-password" COOKIE_SECURE=0
uvicorn app.main:app --reload --port 8000
```

**2. Website (terminal 2)**

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:3000>. The admin page is at <http://localhost:3000/admin>.

**Run the tests**

```bash
cd backend && python -m pytest -q
cd frontend && npm test && npm run typecheck
```

## Settings

All settings come from environment variables. See [`.env.example`](.env.example).
No API keys are needed yet. **Never commit real passwords or keys**: `.env`
files are ignored by git.

## Security

- HTTPS everywhere when hosted (HSTS header on), plus a strict Content Security Policy, no framing, no sniffing.
- No personal data is collected. Answers stay in the visitor's browser.
- Admin: password from an environment variable only, 5 wrong tries locks out for 15 minutes, HttpOnly + SameSite=Strict session cookie, CSRF token on every form.
- Every API input has strict limits; unknown fields are rejected. Each visitor is limited to 120 plan updates a minute.

## Translations

`frontend/messages/ta.ts` and `hi.ts` are **draft translations** and need a
native-speaker review of the finance terms and the disclaimer before launch.
TypeScript makes sure every language file has every key.

## Progress

- **Weeks 1–2:** calculation engine, rates admin, the planner website.
- **Week 3:** goal mode, "what if" sliders, inflation check, after-tax returns.
- **Week 4:** retirement income, rent or buy, loan or invest, gold indicator, tax tips.
- **Week 5:** scam checker (rules in English, Hindi and Tamil, plus an optional AI second opinion),
  money-words glossary, saved plans with compare, plan codes (RR-XXXXXX), plan files,
  print / save as PDF with an "Ask your bank" sheet, WhatsApp share, "How we calculate",
  disclaimer / privacy / terms (drafts for legal review), 👍/👎 feedback and anonymous usage counts in the admin page.
- **Week 6:** travel planner for 41 places: train / bus / flight options with the best choice per leg, stay,
  food, local travel, tickets, hidden costs (hotel GST, fees, buffer), totals per place / day / person,
  group split, day-by-day plan, best-time tips and links to check live prices. Estimates are edited on
  `/admin/travel` with version history.
- **Week 7:** speak instead of typing (browser speech first, optional Sarvam AI fallback with daily limits), read plans aloud,
  type Indian-language words in English letters, a 3-step first-visit tour, an offer to switch language when you type in one,
  a save-for-this-trip calculator (RD or savings), and 6 more languages: Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati
  (drafts that need native-speaker review). Languages load only when chosen, so the page stays small.
- **Week 8:** every page checked in all 9 languages at phone, tablet and desktop sizes, with a plan and a trip filled in
  (`npm run check:pages`, run by GitHub in Chrome, Firefox and Safari's engine on each push). Long Tamil and Malayalam words
  now wrap on small phones. On a slow connection with a slow PC, pages show in about 0.6 s and weigh 270 to 400 KB.
- **Later, stage 3 languages:** Odia, Punjabi, Assamese and Urdu (drafts, need native-speaker review). Urdu reads right to left with the Nastaliq font; amounts can be typed or spoken in all four scripts. Upkeep steps are in [docs/maintenance.md](docs/maintenance.md); going live is in [docs/deploy.md](docs/deploy.md)
- **Later, stage 4 languages:** Nepali, Maithili, Dogri, Konkani, Sanskrit, Bodo, Kashmiri, Sindhi, Manipuri (Meetei Mayek) and Santali (Ol Chiki). The question flow, plans and main screens are translated; other pages show in English until a native speaker reviews them. Kashmiri and Sindhi read right to left. All 23 languages are drafts that need native-speaker review, Bodo, Kashmiri, Manipuri and Santali most of all.
- **Later, built behind keys (off until you add them; see `.env.example`):**
  - Daily gold price from goldapi.io (`GOLD_API_KEY`), adjusted for import duty.
  - WhatsApp bot that asks the same questions and links to the full plan (`WHATSAPP_*`).
  - Phone login by OTP to sync saved plans across devices, with a monthly SMS reminder (`SMS_PROVIDER=msg91`, `MSG91_*`, `ACCOUNT_HASH_SECRET`). Only a keyed hash of the number is stored; reminders keep the number only while they are on.
  - Live flight prices on trip budgets from Duffel (`DUFFEL_ACCESS_TOKEN`), with the built-in fares as fallback.
  - Free hosting: API on Render's free plan, data in a free Turso database, website on Vercel's free plan (`render.yaml`, [docs/deploy.md](docs/deploy.md)). Nothing needs a card; paid extras stay off unless you add their keys. The site also installs as an app on phones.
- **Before launch:** see the checklist in [docs/deploy.md](docs/deploy.md).

## Optional AI (scam checker)

Everything works without any API key. To add an AI second opinion to the scam
checker, set `ANTHROPIC_API_KEY` on the backend (see `.env.example`). The AI can
only add warnings or raise the risk level, never lower it. Each address gets
`AI_CHECKS_PER_IP_PER_DAY` checks a day (default 10) and the whole site
`AI_CHECKS_PER_DAY` (default 500), so costs stay predictable. If the key is
missing or the call fails, the rules are used on their own.
