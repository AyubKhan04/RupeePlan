# RupeePlan

[![CI](https://github.com/AyubKhan04/RupeePlan/actions/workflows/ci.yml/badge.svg)](https://github.com/AyubKhan04/RupeePlan/actions/workflows/ci.yml)

Simple investment plans for people in India, in plain words and 23 languages. Answer a few questions and compare a safe, a balanced and a growth plan side by side.

### ▶ [Try the live site](https://rupeeplan.vercel.app)

No sign-up and no personal data. It runs on free hosting, so the first plan can take about a minute if the server is asleep.

![Three investment plans side by side, with what-if sliders for amount and years](docs/screenshot.png)

| The planner in Tamil | Scam checker |
|---|---|
| ![The planner in Tamil](docs/screenshot-tamil.png) | ![A message marked high risk, with the warning signs explained](docs/screenshot-scam-check.png) |

> For education only. Not personalised investment advice. Consult a SEBI-registered adviser before investing.

## What it does

- **Investment planner:** shows how to split the money, what it could grow to, the after-tax amount and the value in today's money. Market products show a bad, normal and good range instead of one promised number.
- **Goal mode:** works backwards from a target to the amount to save each month.
- **Money tools:** retirement income, rent or buy, loan or invest, gold and tax tips.
- **Scam checker:** paste a message and see its warning signs explained.
- **Trip budget:** travel, stay, food and hidden costs for 41 places.
- **Built for everyone:** light and dark themes, larger text, high contrast, voice input, read-aloud and right-to-left scripts.

## How it works

```mermaid
flowchart LR
  U[Next.js website<br/>23 languages] -->|answers| A[FastAPI]
  A --> E[Calculation engine<br/>plain Python]
  DB[(Rates database<br/>every version kept)] --> E
  AD[Admin page] -->|update or restore rates| DB
  E -->|numbers and short codes| U
  A --> S[Scam rules]
  S -. optional second opinion .-> C[Claude]
```

## Engineering decisions

- **AI never does the maths.** Every rupee figure comes from tested Python functions. The formulas and pinned examples are in [docs/maths-references.md](docs/maths-references.md).
- **The engine returns numbers and codes, not sentences.** The website turns codes into words, so the result is identical in every language.
- **AI can only make the scam checker more careful.** It can add warnings or raise the risk level, but never lower it. The checker works without AI too.
- **Rates are data, not code.** An admin page updates them, keeps every past version and can restore an old one.
- **Private by default.** Answers stay in the visitor's browser, and API inputs are strictly validated and rate-limited.

## Tests

- **302 backend tests** cover the formulas, the combinations of answers, the API and the admin page.
- **53 frontend tests** cover formatting, translations and saved plans.
- **Browser checks** open every page in all 23 languages in Chromium, Firefox and WebKit, and fail on script errors or layouts wider than the screen.

GitHub Actions runs them on every pull request and every push to `main`.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend | Python, FastAPI, Pydantic |
| Data | SQLite locally, Turso (libSQL) when hosted |
| AI (optional) | Claude, for the scam checker's second opinion |
| Testing | pytest, Node test runner, Playwright |
| Hosting | Vercel, Render, GitHub Actions |

## Run it locally

You need Python 3.11+ and Node.js 20+.

```bash
# Backend
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
export ADMIN_PASSWORD="choose-a-long-password" COOKIE_SECURE=0
# Windows PowerShell: $env:ADMIN_PASSWORD="choose-a-long-password"; $env:COOKIE_SECURE="0"
uvicorn app.main:app --reload --port 8000

# Website, in a second terminal: http://localhost:3000
cd frontend
npm install
npm run dev
```

The admin page is at <http://localhost:3000/admin>. No API keys are needed. Optional settings are in [`.env.example`](.env.example).

Run the tests with `python -m pytest -q` in `backend`, and `npm test && npm run typecheck` in `frontend`.

## Limits

- Translations other than English are drafts that need a native speaker's review. In ten of the languages, only the planner and main screens are translated.
- Market ranges are rounded from historical returns, and trip costs are estimates.

## More

[Deployment guide](docs/deploy.md) · [Maintenance](docs/maintenance.md) · [Maths references](docs/maths-references.md) · [Build log](docs/progress.md)

## Author

**Ayub Khan**, Data Analyst & AI Engineer · [Portfolio](https://ayubkhan04.github.io) · [GitHub](https://github.com/AyubKhan04)
