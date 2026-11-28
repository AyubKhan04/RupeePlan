# Keeping RupeeRoute correct

Most of this is done on the admin pages (`/admin`, needs `ADMIN_PASSWORD`), with no code changes. Every save keeps the old version, so a mistake can be undone with Restore.

## Routine

| How often | Task | Where |
|---|---|---|
| Monthly (1st week) | Check FD and RD rates at 3 to 4 big banks; enter the typical rate | `/admin` rates sheet |
| Monthly | Update the gold price (24 carat, 10 g) from IBJA | `/admin` rates sheet |
| Monthly | Update inflation from the latest CPI release (MoSPI) | `/admin` rates sheet |
| Monthly | Check travel estimates for the busiest places (hotel, fares) | `/admin/travel` |
| Monthly | Read 👍/👎 feedback and comments | `/admin/insights` |
| Quarterly (end of Mar, Jun, Sep, Dec) | Government announces PPF, NSC, SCSS, POMIS, Post Office RD rates; update them | `/admin` rates sheet |
| Yearly (after the Budget, Feb) | Check tax slabs, LTCG/STCG rates and limits; ask a developer to update `backend/app/engine/tax.py` if they change | Code |
| Yearly | Review market return ranges against index history | `/admin` rates sheet |
| Every code change | GitHub runs the maths tests, website tests and the page check in Chrome, Firefox and Safari's engine. Only release when all are green | GitHub, Actions |

The "rates last updated" date on every plan comes from these entries, so updating them also refreshes that date.

## Before launch (needs a person)

- Native-speaker review of every language file in `frontend/messages/` (finance terms, the disclaimer, legal pages). All non-English files are drafts.
- 10 real users in at least 3 languages: can they finish a plan in under 2 minutes without help?
- Name check: `rupeeroute.in` / `.com` availability and no clashing trademark in finance or travel.
- Review by someone who knows SEBI rules, plus a legal read of the disclaimer, privacy and terms pages.
- Choose hosting. The website suits Vercel or Netlify; the API needs a host with a persistent disk for its SQLite file (for example Render, Railway or a small VPS).
- Optional services: set `ANTHROPIC_API_KEY` (scam checker second opinion) and `SARVAM_API_KEY` (speech in Indian languages). The site works without them.

## Checking pages yourself

With the API and website running locally:

```
cd frontend
npm run check:pages                 # Chromium
BROWSER=firefox npm run check:pages # needs: npx playwright install firefox
```
