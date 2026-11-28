# Putting RupeeRoute online

RupeeRoute has two parts:

- **The API** (`backend/`): Python. It keeps rates, plan codes and feedback in one SQLite file, so it needs a host with a disk that survives restarts. This guide uses **Render**, which has a ready-made file for it (`render.yaml`, about US$7 a month for the smallest plan with a disk).
- **The website** (`frontend/`): Next.js. **Vercel**'s free plan is enough. Visitors only ever talk to the website, and it passes `/api` and `/admin` on to the API.

No secret goes into GitHub. You type each one into the host's settings page.

## 1. The API on Render (about 10 minutes)

1. Sign in at render.com with your GitHub account.
2. Choose **New → Blueprint**, then pick the `RupeeRoute` repository. Render reads `render.yaml`.
3. It asks for these values:
   - `ALLOWED_ORIGINS`: leave it as `https://example.com` for now; you change it in step 3.
   - `ADMIN_PASSWORD`: a long password (12+ characters) for the `/admin` pages. Keep it in a password manager.
   - `ANTHROPIC_API_KEY`, `SARVAM_API_KEY`: optional. Leave empty and the site uses its rules and the browser's own speech.
4. Press **Apply**. When the deploy is green, open `https://<your-api>.onrender.com/api/health`. It should say `{"ok":true}`. Copy this address.

## 2. The website on Vercel (about 5 minutes)

1. Sign in at vercel.com with your GitHub account and choose **Add New → Project → RupeeRoute**.
2. Set **Root Directory** to `frontend`. The framework shows as Next.js by itself.
3. Under **Environment Variables**, add `API_URL` = the Render address from step 1 (no `/` at the end).
4. Press **Deploy**. You get an address like `https://rupeeroute.vercel.app`.

## 3. Connect the two

1. On Render, set `ALLOWED_ORIGINS` to the Vercel address from step 2, then save (Render restarts the API).
2. Open the website, make a plan, and check that the three plans appear.
3. Open `/admin` on the website address and sign in with `ADMIN_PASSWORD`. Check that the rates sheet shows today's numbers.

## 4. Your own domain (optional)

Once you own `rupeeroute.in` (or another name), add it under **Vercel → Project → Settings → Domains** and follow the DNS steps shown there. Then add the new address to `ALLOWED_ORIGINS` on Render as well (comma-separated).

## After launch

- Every push to `main` redeploys both parts. Only push when GitHub's checks are green.
- Back up the database monthly: on Render, open **Shell** and run `cp /var/data/rupeeroute.db /var/data/backup-$(date +%F).db`, or download it with the **Disk** tab.
- Routine updates (rates, gold price, inflation, travel prices) are in [maintenance.md](maintenance.md).

## Before launch

These need your accounts or people outside the project. The site works without any of them; each feature stays off until its key is set.

1. **Hosting:** a Render account for the API and a Vercel account for the site (steps above).
2. **Gold price:** a goldapi.io key in `GOLD_API_KEY`. After the first fetch, compare the price with IBJA and adjust `GOLD_PRICE_ADJUST_PCT` if needed.
3. **WhatsApp bot:** a Meta WhatsApp Business app. Set the four `WHATSAPP_*` values and point the webhook at `https://<api>/api/whatsapp/webhook`.
4. **Phone login and reminders:** an MSG91 account with DLT-approved OTP and reminder templates (`MSG91_*`). Set `SMS_PROVIDER=msg91`.
5. **Live flight prices:** a Duffel access token in `DUFFEL_ACCESS_TOKEN`.
6. **Language review:** a native speaker for each language, most of all Bodo, Kashmiri, Manipuri and Santali, and for the pages that stage 4 languages still show in English.
7. **Legal:** a SEBI and legal review of the disclaimer, privacy and terms pages.
8. **Real users:** test with about 10 people from the target audience.
9. **Name:** check the domain and the RupeeRoute trademark.
