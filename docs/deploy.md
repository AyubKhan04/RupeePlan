# Putting RupeePlan online

Everything here runs on free plans. Nothing needs a credit card, and nothing costs money unless you switch on one of the paid extras listed at the end.

RupeePlan has two parts, plus a free database:

- **The API** (`backend/`): Python, on **Render's free plan** (`render.yaml`). The free plan sleeps after 15 minutes without visitors, and the next visitor waits about a minute while it wakes. The website retries quietly while it wakes, and an optional free GitHub job keeps it awake during the day (step 5).
- **The database:** rates, plan codes and feedback live in a free **Turso** database. Render's free plan wipes its disk on every restart, so the data can't live there.
- **The website** (`frontend/`): Next.js on **Vercel's free (Hobby) plan**. Visitors only ever talk to the website, and it passes `/api` and `/admin` on to the API. The Hobby plan is for non-commercial sites, which fits a free public service like this one.

No secret goes into GitHub. You type each one into the host's settings page.

## 1. The free database on Turso (about 5 minutes)

1. Sign up at turso.tech with your GitHub account. Pick the free plan (no card needed).
2. Create a database named `rupeeplan`. Pick the location closest to India (for example Mumbai, if offered).
3. Copy its URL (it starts with `libsql://`) and create a token for it. Keep both for the next step.

The free plan allows 5 GB and millions of reads a month, far more than this site uses. The free plan never charges: if a limit were ever reached, Turso would block the database rather than bill you.

## 2. The API on Render's free plan (about 10 minutes)

1. Sign in at render.com with your GitHub account.
2. Choose **New → Blueprint**, then pick the `RupeePlan` repository. Render reads `render.yaml`, which asks for the free plan.
3. It asks for these values:
   - `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`: from step 1.
   - `ALLOWED_ORIGINS`: leave it as `https://example.com` for now; you change it in step 4.
   - `ADMIN_PASSWORD`: a long password (12+ characters) for the `/admin` pages. Keep it in a password manager.
   - `PUBLIC_SITE_URL`: leave empty for now.
   - Everything else: **leave empty.** Each one switches on an optional extra (see the end of this guide), and the site works fully without them.
4. Press **Apply**. When the deploy is green, open `https://<your-api>.onrender.com/api/health`. It should say `{"ok":true}`. Copy this address.

## 3. The website on Vercel's free plan (about 5 minutes)

1. Sign in at vercel.com with your GitHub account (choose the free Hobby plan) and choose **Add New → Project → RupeePlan**.
2. Set **Root Directory** to `frontend`. The framework shows as Next.js by itself.
3. Under **Environment Variables**, add `API_URL` = the Render address from step 2 (no `/` at the end).
4. Press **Deploy**. You get an address like `https://rupeeplan.vercel.app`.

## 4. Connect the two

1. On Render, set `ALLOWED_ORIGINS` and `PUBLIC_SITE_URL` to the Vercel address from step 3, then save (Render restarts the API).
2. Open the website, make a plan, and check that the three plans appear.
3. Open `/admin` on the website address and sign in with `ADMIN_PASSWORD`. Check that the rates sheet shows today's numbers.

## 5. Keep the API awake (optional, free)

On GitHub, open the repository's **Settings → Secrets and variables → Actions → Variables** and add `API_HEALTH_URL` = `https://<your-api>.onrender.com/api/health`. The "Keep the free API awake" job then pings the API every 10 minutes from early morning to just after midnight India time, so daytime visitors don't wait. GitHub Actions is free for public repositories, and this stays inside Render's 750 free hours a month. Delete the variable to stop it.

## Your own domain (optional, costs money)

The free `https://<name>.vercel.app` address works fine. If you later buy a name such as `rupeeplan.in`, add it under **Vercel → Project → Settings → Domains**, follow the DNS steps shown there, and add it to `ALLOWED_ORIGINS` on Render (comma-separated).

## After launch

- Every push to `main` redeploys both parts. Only push when GitHub's checks are green.
- Turso keeps a 1-day restore point on the free plan. For a monthly copy, install the Turso command line tool and run `turso db shell <your-database-name> .dump > backup-$(date +%F).sql`.
- Routine updates (rates, gold price, inflation, travel prices) are in [maintenance.md](maintenance.md).

## Before launch

**Free sign-ups you need (no card):**

1. **Turso** for the database (step 1).
2. **Render** for the API (step 2).
3. **Vercel** for the website (step 3).

**Free, optional:**

4. **Daily gold price:** a free goldapi.io key in `GOLD_API_KEY`. The site asks for one price a day, which fits the free plan. After the first fetch, compare the price with IBJA and adjust `GOLD_PRICE_ADJUST_PCT` if needed. Without a key, you type the gold price in `/admin`.

5. **Google Search Console:** set `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` in Vercel to the HTML-tag code Search Console gives you, redeploy, verify, then submit `sitemap.xml`. The site already serves `robots.txt`, `sitemap.xml`, page titles and descriptions, and a share preview picture (`frontend/public/og.png`).
6. **Keep the API awake:** `.github/workflows/keep-awake.yml` pings the live API every 10 minutes during Indian daytime. It is on by default; set the repository variable `API_HEALTH_URL` to a new address if the API moves, or to `off` to stop it.

**Not free; leave these empty and they stay off:**

- Phone login and SMS reminders (`SMS_PROVIDER`, `MSG91_*`): every SMS costs money. Saved plans still work on each device, and plan codes still move a plan between devices.
- Live flight prices (`DUFFEL_ACCESS_TOKEN`): the built-in fares are used instead.
- AI help in the scam checker (`ANTHROPIC_API_KEY`) and AI voice input (`SARVAM_API_KEY`): the site uses its own rules and the browser's own speech input.
- WhatsApp bot (`WHATSAPP_*`): needs a verified Meta business account, and Meta's pricing can change. Leave it off unless you are sure it stays free for you.
- Your own domain name.

**People, not accounts (free):**

- **Language review:** a native speaker for each language, most of all Bodo, Kashmiri, Manipuri and Santali, and for the pages that stage 4 languages still show in English.
- **Legal:** a SEBI and legal review of the disclaimer, privacy and terms pages. A volunteer or a law-school clinic can do this without charge.
- **Real users:** test with about 10 people from the target audience.
- **Name:** search the RupeePlan name on the IP India trademark search (free) before you publicise it.
