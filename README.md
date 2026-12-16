# Free Invoice Generator + Quarterly Tax Reserve (2026–2027)

A free, no-sign-up, no-watermark invoice generator that runs entirely in the browser, with a live federal tax reserve panel. Edit the printable invoice, save history in `localStorage`, share the invoice via a link encoded in the URL, download a PNG summary card — and see the federal income tax + self-employment tax this invoice causes, with the 1040-ES due date it belongs to.

Live: https://looda0608-art.github.io/invoice-tax-reserve/

Verified figures (IRS/SSA, 2026-12-16):
- SE tax 15.3% = 12.4% Social Security + 2.9% Medicare on 92.35% of net earnings; no SE tax under $400; Additional Medicare 0.9% over $200,000 single / $250,000 MFJ.
- Social Security wage base $184,500 (2026) / $192,300 (2027).
- 2026 brackets & standard deduction $16,100 / $32,200; 2027 $16,600 / $33,200 (Rev. Proc. 2025-32; 2026-35).
- QBI §199A: 20% (20% of taxable income limit); OBBBA minimum $400 (2026, QBI ≥ $1,000) / $415 (2027, ≥ $1,030); Form 8995 thresholds $201,750 / $403,500 (2026), $208,300 / $416,600 (2027).
- 1099-NEC threshold $2,000 (2026) / $2,100 (2027).
- 1040-ES due dates 2026: Apr 15, Jun 15, Sep 15, 2026; Jan 15, 2027. 2027: Apr 15, Jun 15, Sep 15, 2027; Jan 18, 2028.

Files:
- `index.html` — page, SEO meta, FAQ JSON-LD, GA4 (G-T49T0RE5WC)
- `engine.js` — pure calculation engine (browser + Node)
- `app.js` — UI, invoice model, localStorage, share URL, PNG card
- `style.css` — dark app theme, white invoice sheet, print stylesheet
- `tests/test_engine.js` — 134 engine assertions (Node)
- `tests/crosscheck.py` — independent Python recomputation (12 scenarios)
- `tests/verify_browser.py` — headless Chromium desktop + mobile verification
- `tests/make_og.py` — 1200×675 OG image render

Not tax advice.
