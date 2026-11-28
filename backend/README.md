# RupeeRoute backend

FastAPI app with the calculation engine, the rates database and the admin page.

- `GET /api/health`: health check
- `GET /api/rates`: current rates and their sources and dates
- `POST /api/plan`: three plans for a set of answers
- `/admin`: rates admin (needs `ADMIN_PASSWORD`)

The engine returns only numbers and short codes; the website turns codes into
words in the visitor's language, so the maths is identical in every language.

Tests: `python -m pytest -q`
