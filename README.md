# Free Invoice Generator + Quarterly Tax Reserve (2026–2027)

A free, no-sign-up, no-watermark invoice generator that runs entirely in the browser, with a live federal tax reserve panel. Edit the printable invoice, save history in `localStorage`, share the invoice via a link encoded in the URL, download a PNG summary card — and see the federal income tax + self-employment tax this invoice causes, with the 1040-ES due date it belongs to.

Live: https://loodatools.com/invoice-tax-reserve/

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

---

## Live tool & hubs

**https://loodatools.com/invoice-tax-reserve/** — free, no sign-up, no watermark. The invoice, the history and the tax figures live in your browser (`localStorage`); nothing is uploaded to a server.

Part of [LoodaTools](https://loodatools.com/) — free, browser-local calculators and file tools. [English hub](https://loodatools.com/en/) · [한국어 허브](https://loodatools.com/) · [About](https://loodatools.com/about.html) · [Privacy](https://loodatools.com/privacy.html)

## Related calculators

| Calculator | Live | What it pairs with |
|---|---|---|
| LLC vs S-Corp (SCorpSwitch) | https://loodatools.com/scorpswitch/ | whether to keep billing as a sole proprietor |
| W-2 vs 1099 true cost | https://loodatools.com/w2-vs-1099-cost/ | the client's side of the same rate |
| Schedule 1-A + W-4 translator | https://loodatools.com/schedule-1a-w4/ | the same tax, from the employee's paycheck |
| DOL worker classification checker | https://loodatools.com/dol-worker-classification/ | whether the work may be billed as a 1099 at all |
| QBI × bonus depreciation | https://loodatools.com/qbi-bonus-depreciation/ | the equipment purchase that cuts this year's profit |

## Keywords

**English:** free invoice generator no sign-up, invoice generator no watermark, freelancer tax reserve calculator, 1040-ES quarterly payment, self-employment tax calculator, invoice with tax set-aside, 1099 freelancer invoice, printable invoice browser, no-account invoice maker

**한국어:** 무료 청구서 생성기, 워터마크 없는 인보이스, 프리랜서 세금 적립, 1040-ES 분기 세금, 자영업세 계산, 무가입 인보이스, 미국 프리랜서 청구서
