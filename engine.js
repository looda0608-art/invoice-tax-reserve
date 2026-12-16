/* Free Invoice Generator + Quarterly Tax Reserve — calculation engine (2026–2027)
 * Pure calculation, no DOM. Runs in the browser (window.TaxReserveEngine) and in Node (module.exports).
 *
 * Verified facts (IRS / SSA, checked 2026-12-16):
 *  - Self-employment tax (Schedule SE): 15.3% = 12.4% Social Security + 2.9% Medicare on 92.35% of net
 *    earnings from self-employment; no SE tax when net earnings are under $400. The 12.4% Social Security
 *    part applies only up to the combined wage base after W-2 wages (Schedule SE line 8a is W-2 boxes 3+7).
 *  - Social Security wage base: 2026 $184,500 (2026 Schedule SE line 7; SSA); 2027 $192,300 (SSA Oct 14, 2026;
 *    91 FR 67380, Oct 26, 2026). OASDI self-employment rate 12.4%.
 *  - Additional Medicare Tax: 0.9% on wages + self-employment income over $200,000 single / $250,000 MFJ /
 *    $125,000 MFS (Form 8959; IRS self-employment tax page). Self-employment income for Form 8959 is the
 *    Schedule SE line 6 amount (net earnings after the 92.35% factor).
 *  - Deduction for one-half of self-employment tax (Schedule SE line 13 → Schedule 1 line 15) — 50% above the line.
 *  - QBI deduction §199A (permanent under OBBBA): 20% of qualified business income, limited to 20% of taxable
 *    income before the QBI deduction; OBBBA added a minimum deduction of $400 (2026) for active QBI of at
 *    least $1,000, and $415 (2027) for at least $1,030 (Rev. Proc. 2025-32 §4.12, §4.26; Rev. Proc. 2026-35
 *    §3.28). Form 8995 thresholds (taxable income before QBI): 2026 $201,750 single / $403,500 MFJ;
 *    2027 $208,300 single / $416,600 MFJ. Above those thresholds Form 8995-A wage/UBIA and SSTB limits apply
 *    — NOT modeled here (flagged in the result).
 *  - 2026 tax brackets and standard deduction ($16,100 single / $32,200 MFJ) — Rev. Proc. 2025-32 §4.01, §4.14.
 *    2027 brackets and standard deduction ($16,600 / $33,200) — Rev. Proc. 2026-35 §3.01, §3.15.
 *  - Form 1099-NEC / 1099-MISC reporting threshold: $2,000 for payments made in 2026 (up from $600; OBBBA
 *    §70433), $2,100 for 2027 (inflation-adjusted; 2027 draft Pub. 1099; Instructions for 1099-MISC/NEC 12/2026).
 *  - Form 1040-ES due dates 2026 tax year: Apr 15, Jun 15, Sep 15, 2026; Jan 15, 2027 (2026 Form 1040-ES).
 *    2027 tax year: Apr 15, Jun 15, Sep 15, 2027; Jan 18, 2028 (Jan 15, 2028 is a Saturday and Jan 17 is
 *    Martin Luther King Jr. Day). Payment periods: Jan 1–Mar 31, Apr 1–May 31, Jun 1–Aug 31, Sep 1–Dec 31.
 *  - Estimated tax safe harbor: owe under $1,000, or pay the smaller of 90% of current-year tax or 100% of
 *    prior-year tax (110% if prior-year AGI exceeded $150,000; $75,000 MFS) — IRC §6654(d).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TaxReserveEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var INF = Infinity;
  function br(upper, rate, base, start) { return { upper: upper, rate: rate, base: base, start: start }; }

  var CFG = {
    2026: {
      std: { Single: 16100, MFJ: 32200 },
      brackets: {
        MFJ: [br(24800, 0.10, 0, 0), br(100800, 0.12, 2480, 24800), br(211400, 0.22, 11600, 100800),
              br(403550, 0.24, 35932, 211400), br(512450, 0.32, 82048, 403550), br(768700, 0.35, 116896, 512450),
              br(INF, 0.37, 206583.50, 768700)],
        Single: [br(12400, 0.10, 0, 0), br(50400, 0.12, 1240, 12400), br(105700, 0.22, 5800, 50400),
                 br(201775, 0.24, 17966, 105700), br(256225, 0.32, 41024, 201775), br(640600, 0.35, 58448, 256225),
                 br(INF, 0.37, 192979.25, 640600)]
      },
      ssBase: 184500,
      addlThreshold: { Single: 200000, MFJ: 250000 },
      qbiThreshold: { Single: 201750, MFJ: 403500 },
      qbiMinDed: 400,
      qbiMinQBI: 1000,
      threshold1099: 2000,
      esDue: ['2026-04-15', '2026-06-15', '2026-09-15', '2027-01-15']
    },
    2027: {
      std: { Single: 16600, MFJ: 33200 },
      brackets: {
        MFJ: [br(25600, 0.10, 0, 0), br(104050, 0.12, 2560, 25600), br(218250, 0.22, 11974, 104050),
              br(416650, 0.24, 37098, 218250), br(529100, 0.32, 84714, 416650), br(793650, 0.35, 120698, 529100),
              br(INF, 0.37, 213290.50, 793650)],
        Single: [br(12800, 0.10, 0, 0), br(52025, 0.12, 1280, 12800), br(109125, 0.22, 5987, 52025),
                 br(208325, 0.24, 18549, 109125), br(264550, 0.32, 42357, 208325), br(661375, 0.35, 60349, 264550),
                 br(INF, 0.37, 199237.75, 661375)]
      },
      ssBase: 192300,
      addlThreshold: { Single: 200000, MFJ: 250000 },
      qbiThreshold: { Single: 208300, MFJ: 416600 },
      qbiMinDed: 415,
      qbiMinQBI: 1030,
      threshold1099: 2100,
      esDue: ['2027-04-15', '2027-06-15', '2027-09-15', '2028-01-18']
    }
  };

  var FILING_LABEL = { Single: 'Single', MFJ: 'Married filing jointly' };
  var PERIODS = ['Jan 1 – Mar 31', 'Apr 1 – May 31', 'Jun 1 – Aug 31', 'Sep 1 – Dec 31'];
  var SS_RATE = 0.124, MEDICARE_RATE = 0.029, ADDL_RATE = 0.009, NET_EARNINGS_FACTOR = 0.9235;

  function bracketTax(year, status, taxable) {
    if (!(taxable > 0)) return 0;
    var t = CFG[year].brackets[status];
    for (var i = 0; i < t.length; i++) {
      if (taxable <= t[i].upper) return t[i].base + (taxable - t[i].start) * t[i].rate;
    }
    return 0;
  }

  function marginalRate(year, status, taxable) {
    if (!(taxable > 0)) return 0;
    var t = CFG[year].brackets[status];
    for (var i = 0; i < t.length; i++) {
      if (taxable <= t[i].upper) return t[i].rate;
    }
    return t[t.length - 1].rate;
  }

  function toNum(v) { var n = Number(v); return isFinite(n) && n > 0 ? n : 0; }

  function isDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
  function dateUTC(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  function daysBetween(fromISO, toISO) {
    var a = dateUTC(fromISO), b = dateUTC(toISO);
    if (a == null || b == null) return null;
    return Math.round((b - a) / 86400000);
  }

  function quarterForMonth(month) {
    if (month <= 3) return 1;
    if (month <= 5) return 2;
    if (month <= 8) return 3;
    return 4;
  }

  function esSchedule(year) {
    var cfg = CFG[year];
    var out = [];
    for (var i = 0; i < 4; i++) {
      out.push({ n: i + 1, covers: PERIODS[i], due: cfg.esDue[i] });
    }
    return out;
  }

  function defaults() {
    return { year: 2026, status: 'Single', invoiceIncome: 2000, expenses: 0, wages: 60000, otherBizProfit: 0, issueDate: '2026-12-16', today: '2026-12-16' };
  }

  function finalize(raw) {
    raw = raw || {};
    var year = Number(raw.year) === 2027 ? 2027 : 2026;
    var status = raw.status === 'MFJ' ? 'MFJ' : 'Single';
    return {
      year: year,
      status: status,
      invoiceIncome: toNum(raw.invoiceIncome),
      expenses: toNum(raw.expenses),
      wages: toNum(raw.wages),
      otherBizProfit: toNum(raw.otherBizProfit),
      issueDate: isDate(raw.issueDate) ? raw.issueDate : '2026-12-16',
      today: isDate(raw.today) ? raw.today : '2026-12-16'
    };
  }

  /* Self-employment tax (Schedule SE, 2026/2027 rules). */
  function seTax(year, status, netProfit, wages) {
    var cfg = CFG[year];
    var net = Math.max(0, netProfit);
    var w = Math.max(0, wages);
    var netEarnings = net * NET_EARNINGS_FACTOR;
    if (netEarnings < 400) {
      return { netEarnings: netEarnings, ssTaxable: 0, ss: 0, medicare: 0, addl: 0, total: 0 };
    }
    var wagesSS = Math.min(w, cfg.ssBase);
    var ssRoom = Math.max(0, cfg.ssBase - wagesSS);
    var ssTaxable = Math.min(netEarnings, ssRoom);
    var ss = ssTaxable * SS_RATE;
    var medicare = netEarnings * MEDICARE_RATE;
    var addl = Math.max(0, netEarnings + w - cfg.addlThreshold[status]) * ADDL_RATE;
    return { netEarnings: netEarnings, ssTaxable: ssTaxable, ss: ss, medicare: medicare, addl: addl, total: ss + medicare + addl };
  }

  /* Annual federal income tax (incl. SE tax and simplified QBI) on business profit + W-2 wages. */
  function annualTax(year, status, netProfit, wages) {
    var cfg = CFG[year];
    var net = Math.max(0, netProfit), w = Math.max(0, wages);
    var se = seTax(year, status, net, w);
    var halfSE = se.total * 0.5;
    var agi = w + net - halfSE;
    var std = cfg.std[status];
    var taxableBeforeQBI = Math.max(0, agi - std);
    var qbi = Math.max(0, net - halfSE);
    var twentyQbi = 0.20 * qbi;
    var twentyTaxable = 0.20 * taxableBeforeQBI;
    var qbiBase = Math.min(twentyQbi, twentyTaxable);
    var qbiMin = (qbi >= cfg.qbiMinQBI) ? cfg.qbiMinDed : 0;
    var qbiDed = Math.max(qbiBase, qbiMin);
    if (qbiDed > taxableBeforeQBI) qbiDed = taxableBeforeQBI;
    var taxable = Math.max(0, taxableBeforeQBI - qbiDed);
    var incomeTax = bracketTax(year, status, taxable);
    var aboveQbiThreshold = taxableBeforeQBI > cfg.qbiThreshold[status];
    return {
      se: se, halfSE: halfSE, agi: agi, std: std,
      taxableBeforeQBI: taxableBeforeQBI, qbi: qbi, qbiBase: qbiBase, qbiMin: qbiMin, qbiDed: qbiDed,
      taxable: taxable, incomeTax: incomeTax, total: incomeTax + se.total,
      aboveQbiThreshold: aboveQbiThreshold
    };
  }

  function analyzeInvoice(inp) {
    var year = inp.year, status = inp.status;
    var invoiceIncome = inp.invoiceIncome;
    var expenses = Math.min(inp.expenses, invoiceIncome);
    var invoiceNet = Math.max(0, invoiceIncome - expenses);
    var base = annualTax(year, status, inp.otherBizProfit, inp.wages);
    var withInv = annualTax(year, status, inp.otherBizProfit + invoiceNet, inp.wages);
    var reserve = Math.max(0, withInv.total - base.total);

    var breakdown = {
      incomeTax: withInv.incomeTax - base.incomeTax,
      socialSecurity: withInv.se.ss - base.se.ss,
      medicare: withInv.se.medicare - base.se.medicare,
      addlMedicare: withInv.se.addl - base.se.addl
    };

    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(inp.issueDate);
    var month = m ? Number(m[2]) : 12;
    var qn = quarterForMonth(month);
    var sched = esSchedule(year);
    var q = sched[qn - 1];
    var days = daysBetween(inp.today, q.due);
    var qStatus = days == null ? 'unknown' : (days > 0 ? 'upcoming' : (days === 0 ? 'due-today' : 'past'));

    var cfg = CFG[year];
    var warnings = [];
    if (withInv.aboveQbiThreshold || base.aboveQbiThreshold) warnings.push('qbi_threshold');
    if (reserve > 0 && invoiceNet >= 400 && withInv.se.netEarnings >= 400 && withInv.se.total - base.se.total === 0 && inp.wages >= cfg.ssBase) warnings.push('ss_base_reached');

    return {
      year: year, status: status,
      invoiceIncome: invoiceIncome, expenses: expenses, invoiceNet: invoiceNet,
      wages: inp.wages, otherBizProfit: inp.otherBizProfit,
      base: base, withInvoice: withInv,
      reserve: reserve,
      breakdown: breakdown,
      effectiveRate: invoiceIncome > 0 ? reserve / invoiceIncome : 0,
      quarter: { n: qn, covers: q.covers, due: q.due, daysToDue: days, status: qStatus },
      es: sched,
      threshold1099: cfg.threshold1099,
      form1099: invoiceIncome >= cfg.threshold1099,
      warnings: warnings
    };
  }

  return {
    CFG: CFG, FILING_LABEL: FILING_LABEL, PERIODS: PERIODS,
    SS_RATE: SS_RATE, MEDICARE_RATE: MEDICARE_RATE, ADDL_RATE: ADDL_RATE, NET_EARNINGS_FACTOR: NET_EARNINGS_FACTOR,
    defaults: defaults, finalize: finalize,
    bracketTax: bracketTax, marginalRate: marginalRate,
    seTax: seTax, annualTax: annualTax, analyzeInvoice: analyzeInvoice,
    esSchedule: esSchedule, quarterForMonth: quarterForMonth, daysBetween: daysBetween
  };
});
