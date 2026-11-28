# Maths references

Every formula in `backend/app/engine/instruments.py` follows the method the
issuer's own calculator uses. The tests in `backend/tests/test_instruments.py`
pin the results, so a change to any formula fails CI before it can go live.

| Product | Method | Example pinned in tests | Cross-check status |
|---|---|---|---|
| Bank FD | Quarterly compounding | ₹1,00,000 at 7% for 5 years → ₹1,41,478 | Matches the SBI FD calculator method |
| Bank / Post Office RD | Each instalment compounds quarterly | ₹1,000 a month at 7% for 12 months → ₹12,462 | Checked against the closed-form RD formula banks publish; confirm on SBI and India Post calculators |
| PPF | Yearly deposit at start of year, yearly compounding | ₹1,50,000 a year at 7.1% for 15 years → ₹40,68,209 | Matches widely used PPF calculators |
| NSC | Yearly compounding | ₹1,000 at 7.7% for 5 years → ₹1,449 | Confirm against India Post's NSC table |
| SCSS | Simple interest paid quarterly | ₹10,00,000 at 8.2% → ₹20,500 a quarter | Matches India Post's published payout |
| Mutual fund SIP | Monthly rate = yearly ÷ 12, start-of-month | ₹10,000 a month at 12% for 10 years → ₹23,23,391 | Matches common SIP calculators |

## Before launch (Week 8)

Enter each example above into the official calculators (SBI, a second large
bank, India Post) and note the result and the date here. Any difference of
more than ₹1 means the method needs another look.

## Market ranges

Market products show a **bad / normal / good** range, not one number. The
ranges in `backend/data/rates.seed.json` are rounded from historical rolling
returns and are **starting values to review**: update them from NSE index data
and AMFI category returns through the admin page before launch.
