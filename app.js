/* Free Invoice Generator + Quarterly Tax Reserve — UI layer */
(function () {
  'use strict';
  var E = window.TaxReserveEngine;
  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var LS_INV = 'itr_invoices_v1';
  var LS_SET = 'itr_settings_v1';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var state = { status: 'draft' };
  var current = null;

  /* ----------------------------------------------------------- helpers */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function num(id) { var v = Number($(id).value); return isFinite(v) ? v : 0; }
  function nv(v) { var n = Number(v); return isFinite(n) && n > 0 ? n : 0; }
  function round2(n) { return Math.round(n * 100) / 100; }
  function fmtMoney(n) {
    if (!isFinite(n)) n = 0;
    var neg = n < 0; var v = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (neg ? '-$' : '$') + v;
  }
  function fmt0(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function pct1(r) { return (Math.round(r * 1000) / 10) + '%'; }
  function localISO(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function addDaysISO(iso, days) {
    var p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!p) return iso;
    var d = new Date(Number(p[1]), Number(p[2]) - 1, Number(p[3]));
    d.setDate(d.getDate() + days);
    return localISO(d);
  }
  function prettyDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return iso || '';
    return MONTHS[Number(m[2]) - 1] + ' ' + Number(m[3]) + ', ' + m[1];
  }
  function todayISO() { return localISO(new Date()); }

  /* ----------------------------------------------------------- storage */
  function loadSaved() { try { var a = JSON.parse(localStorage.getItem(LS_INV) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function persistSaved(arr) { try { localStorage.setItem(LS_INV, JSON.stringify(arr)); } catch (e) { /* ignore */ } }
  function loadSettings() { try { return JSON.parse(localStorage.getItem(LS_SET) || 'null'); } catch (e) { return null; } }
  function saveSettings() { try { localStorage.setItem(LS_SET, JSON.stringify(readTaxSettings())); } catch (e) { /* ignore */ } }

  /* ----------------------------------------------------------- URL codec */
  function b64encode(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64decode(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function encodeState() {
    return b64encode(JSON.stringify({ v: 1, inv: currentData(), tax: readTaxSettings() }));
  }

  /* ----------------------------------------------------------- invoice model */
  function defaultInvoice() {
    var t = todayISO();
    var yr = Number(t.slice(0, 4));
    var taxYear = (yr === 2027) ? 2027 : 2026;
    return {
      invNo: 'INV-' + taxYear + '-0001',
      issueDate: t, dueDate: addDaysISO(t, 14),
      fromName: 'Your Studio LLC', fromEmail: 'hello@yourstudio.com', fromPhone: '',
      fromAddr: '123 Main St\nAustin, TX 78701',
      toName: 'Acme Studio LLC', toEmail: 'ap@acmestudio.com',
      toAddr: '500 Market St\nSan Francisco, CA 94105',
      items: [
        { desc: 'Brand identity design — logo & style guide', qty: 1, rate: 1500 },
        { desc: 'Social media template pack', qty: 1, rate: 500 }
      ],
      taxRate: 0,
      notes: 'Thank you for your business!',
      terms: 'Payment due within 14 days by bank transfer or card.',
      expenses: 0, status: 'draft'
    };
  }

  function defaultTaxSettings() {
    var yr = Number(todayISO().slice(0, 4));
    return { year: yr === 2027 ? 2027 : 2026, status: 'Single', wages: 60000, otherBizProfit: 0 };
  }

  function nextInvoiceNo(year) {
    var max = 0;
    loadSaved().forEach(function (s) {
      var m = /^INV-(\d{4})-(\d+)$/.exec(s.invNo || (s.data && s.data.invNo) || '');
      if (m && Number(m[1]) === Number(year)) max = Math.max(max, Number(m[2]));
    });
    return 'INV-' + year + '-' + ('000' + (max + 1)).slice(-4);
  }

  function itemAmt(it) { return round2(nv(it.qty) * nv(it.rate)); }

  function escAttr(s) { return esc(s).replace(/\n/g, '&#10;'); }

  function renderItems(items) {
    if (!items || !items.length) items = [{ desc: '', qty: 1, rate: 0 }];
    $('itemRows').innerHTML = items.map(function (it, i) {
      return '<div class="item-row" data-i="' + i + '">' +
        '<input class="item-desc" type="text" value="' + escAttr(it.desc) + '" placeholder="Item description" aria-label="Item ' + (i + 1) + ' description">' +
        '<div class="cell item-qty-cell"><span class="cell-lab">Qty</span><input class="item-qty" type="number" min="0" step="0.01" value="' + escAttr(it.qty) + '" placeholder="Qty" aria-label="Item ' + (i + 1) + ' quantity"></div>' +
        '<div class="cell item-rate-cell"><span class="cell-lab">Rate</span><input class="item-rate" type="number" min="0" step="0.01" value="' + escAttr(it.rate) + '" placeholder="Rate" aria-label="Item ' + (i + 1) + ' rate"></div>' +
        '<div class="cell item-amt-cell"><span class="cell-lab">Amount</span><div class="item-amt">' + fmtMoney(itemAmt(it)) + '</div></div>' +
        '<button class="item-del" type="button" aria-label="Remove line item ' + (i + 1) + '" title="Remove line item">×</button>' +
        '</div>';
    }).join('');
  }

  function readItems() {
    return $$('#itemRows .item-row').map(function (row) {
      return {
        desc: row.querySelector('.item-desc').value,
        qty: nv(row.querySelector('.item-qty').value),
        rate: nv(row.querySelector('.item-rate').value)
      };
    });
  }

  function readInvoice() {
    return {
      invNo: $('invNo').value.trim() || 'INV-0000',
      issueDate: $('issueDate').value || todayISO(),
      dueDate: $('dueDate').value || '',
      fromName: $('fromName').value, fromEmail: $('fromEmail').value, fromPhone: $('fromPhone').value, fromAddr: $('fromAddr').value,
      toName: $('toName').value, toEmail: $('toEmail').value, toAddr: $('toAddr').value,
      items: readItems(),
      taxRate: nv($('taxRate').value),
      notes: $('notes').value, terms: $('terms').value,
      expenses: nv($('expenses').value),
      status: state.status
    };
  }

  function currentData() {
    var d = readInvoice();
    if (current) { d.subtotal = current.subtotal; d.taxAmt = current.taxAmt; d.total = current.total; }
    return d;
  }

  function setInvoice(data) {
    data = data || defaultInvoice();
    $('invNo').value = data.invNo || '';
    $('issueDate').value = data.issueDate || todayISO();
    $('dueDate').value = data.dueDate || addDaysISO($('issueDate').value, 14);
    $('fromName').value = data.fromName || '';
    $('fromEmail').value = data.fromEmail || '';
    $('fromPhone').value = data.fromPhone || '';
    $('fromAddr').value = data.fromAddr || '';
    $('toName').value = data.toName || '';
    $('toEmail').value = data.toEmail || '';
    $('toAddr').value = data.toAddr || '';
    $('taxRate').value = (data.taxRate == null ? 0 : data.taxRate);
    $('notes').value = data.notes || '';
    $('terms').value = data.terms || '';
    $('expenses').value = (data.expenses == null ? 0 : data.expenses);
    state.status = (data.status === 'sent' || data.status === 'paid') ? data.status : 'draft';
    renderItems(data.items || []);
  }

  function readTaxSettings() {
    return {
      year: Number($('taxYear').value) === 2027 ? 2027 : 2026,
      status: $('taxStatus').value === 'MFJ' ? 'MFJ' : 'Single',
      wages: nv($('wages').value),
      otherBizProfit: nv($('otherBizProfit').value)
    };
  }
  function applyTaxSettings(t) {
    t = t || {};
    $('taxYear').value = String(Number(t.year) === 2027 ? 2027 : 2026);
    $('taxStatus').value = t.status === 'MFJ' ? 'MFJ' : 'Single';
    $('wages').value = t.wages == null ? 0 : t.wages;
    $('otherBizProfit').value = t.otherBizProfit == null ? 0 : t.otherBizProfit;
  }

  /* ----------------------------------------------------------- rendering */
  function brow(k, v, cls) {
    return '<div class="brow ' + (cls || '') + '"><span class="k">' + k + '</span><span class="v">' + v + '</span></div>';
  }

  function renderPanel(r, data) {
    $('reserveBig').textContent = fmtMoney(r.reserve);
    var rateMsg;
    if (r.reserve <= 0 && r.invoiceIncome > 0) rateMsg = 'No federal income or SE tax on this invoice at the income entered';
    else if (r.reserve <= 0) rateMsg = 'Enter an invoice amount to see the reserve';
    else rateMsg = pct1(r.effectiveRate) + ' of the invoice — set this aside now';
    $('reserveRate').textContent = rateMsg;
    $('invoiceIncomeVal').textContent = fmtMoney(r.invoiceIncome);
    $('invoiceNetVal').textContent = fmtMoney(r.invoiceNet);

    var b = r.breakdown;
    var seTotal = b.socialSecurity + b.medicare + b.addlMedicare;
    $('breakdownBody').innerHTML =
      brow('Federal income tax', fmtMoney(b.incomeTax)) +
      brow('Self-employment tax — Social Security (12.4%)', fmtMoney(b.socialSecurity), 'indent') +
      brow('Medicare (2.9%)', fmtMoney(b.medicare), 'indent') +
      brow('Additional Medicare (0.9%)', fmtMoney(b.addlMedicare), 'indent') +
      brow('SE tax subtotal', fmtMoney(seTotal), 'indent') +
      brow('Total reserve for this invoice', fmtMoney(r.reserve), 'total');

    $('baselineNote').innerHTML = '<strong>How this is figured:</strong> the extra federal tax this invoice causes. ' +
      'Without it, your total federal tax is ' + fmtMoney(r.base.total) + ' (income tax ' + fmtMoney(r.base.incomeTax) + ' · SE tax ' + fmtMoney(r.base.se.total) + '); ' +
      'with this invoice it is ' + fmtMoney(r.withInvoice.total) + ' (income tax ' + fmtMoney(r.withInvoice.incomeTax) + ' · SE tax ' + fmtMoney(r.withInvoice.se.total) + '). ' +
      'Difference: <strong>' + fmtMoney(r.reserve) + '</strong>.';

    // Deadline
    var q = r.quarter;
    $('deadlineBox').className = 'deadline ' + (q.status === 'past' ? 'past' : (q.status === 'due-today' ? 'due-today' : ''));
    $('deadlinePeriod').textContent = 'Q' + q.n + ' ' + r.year + ' · ' + q.covers;
    $('deadlineDue').textContent = 'Due ' + prettyDate(q.due);
    var daysTxt;
    if (q.daysToDue > 0) daysTxt = 'in ' + q.daysToDue + ' day' + (q.daysToDue === 1 ? '' : 's') + ' (from today)';
    else if (q.daysToDue === 0) daysTxt = 'Due today';
    else daysTxt = Math.abs(q.daysToDue) + ' days past due — pay promptly';
    $('deadlineDays').textContent = daysTxt;

    $('esBody').innerHTML = r.es.map(function (x) {
      return '<tr class="' + (x.n === q.n ? 'current' : '') + '"><td>Q' + x.n + ' · ' + x.covers + '</td><td>' + prettyDate(x.due) + '</td></tr>';
    }).join('');

    // Notes
    if (r.form1099) {
      $('t1099Note').innerHTML = '<strong>1099-NEC:</strong> this invoice alone is at or above the ' + fmt0(r.threshold1099) + ' threshold — your client must file Form 1099-NEC for ' + r.year + ' (2026 threshold $2,000; 2027 $2,100).';
    } else {
      $('t1099Note').innerHTML = '<strong>1099-NEC:</strong> the ' + r.year + ' reporting threshold is ' + fmt0(r.threshold1099) + ' (2026: $2,000; 2027: $2,100). This invoice alone is below it — but all business income is taxable even if no 1099 arrives.';
    }
    var qbi = $('qbiWarn');
    if (r.warnings.indexOf('qbi_threshold') >= 0) {
      qbi.innerHTML = '<strong>QBI limitation not modeled.</strong> Your taxable income before the QBI deduction is above the Form 8995 threshold (' + (r.year === 2027 ? '$208,300 single / $416,600 MFJ' : '$201,750 single / $403,500 MFJ') + '). Above it, §199A wage/UBIA limits and the SSTB phase-out apply — the simplified 20% QBI deduction used here may be too high, so the real reserve could be higher. Confirm with a tax professional.';
      qbi.classList.remove('hidden');
    } else {
      qbi.classList.add('hidden');
      qbi.textContent = '';
    }
  }

  function renderBadge() {
    var badge = $('statusBadge');
    badge.textContent = state.status.toUpperCase();
    badge.className = 'inv-badge ' + state.status;
  }

  function updateSavedList() {
    var saved = loadSaved();
    var listEl = $('savedList');
    var tax = readTaxSettings();
    if (!saved.length) {
      $('savedSum').textContent = 'Saved invoices stay in this browser (localStorage) — no account, nothing uploaded.';
      listEl.innerHTML = '<div class="saved-empty">No saved invoices yet. Click “Save invoice” to keep a copy in this browser.</div>';
      return;
    }
    var yrSaved = saved.filter(function (s) { return String((s.data && s.data.issueDate) || '').slice(0, 4) === String(tax.year); });
    var yrSub = yrSaved.reduce(function (a, s) { return a + nv(s.data && s.data.subtotal); }, 0);
    var yrNet = yrSaved.reduce(function (a, s) { return a + Math.max(0, nv(s.data && s.data.subtotal) - nv(s.data && s.data.expenses)); }, 0);
    var ledgerRes = 0;
    if (yrNet > 0) {
      var base = E.annualTax(tax.year, tax.status, tax.otherBizProfit, tax.wages).total;
      var wi = E.annualTax(tax.year, tax.status, tax.otherBizProfit + yrNet, tax.wages).total;
      ledgerRes = Math.max(0, wi - base);
    }
    var sum = saved.length + ' saved invoice' + (saved.length === 1 ? '' : 's');
    if (yrSaved.length) sum += ' · ' + yrSaved.length + ' from ' + tax.year + ': ' + fmtMoney(yrSub) + ' invoiced · about ' + fmtMoney(ledgerRes) + ' combined reserve at current settings';
    sum += '. Stored in this browser only.';
    $('savedSum').textContent = sum;

    listEl.innerHTML = saved.map(function (s) {
      var d = s.data || {};
      var st = s.status || d.status || 'draft';
      var pillCls = st === 'paid' ? 'ok' : (st === 'sent' ? 'warn' : 'off');
      var id = esc(s.invNo || d.invNo || '');
      return '<div class="saved-item" data-inv="' + id + '">' +
        '<div class="si-main">' +
          '<div class="si-title"><span>' + esc(s.invNo || d.invNo || 'INV') + '</span><span class="pill ' + pillCls + '">' + esc(st.toUpperCase()) + '</span></div>' +
          '<div class="si-sub">' + esc(d.toName || 'No client') + ' · ' + esc(prettyDate(d.issueDate)) + ' · ' + fmtMoney(nv(d.total != null ? d.total : d.subtotal)) + '</div>' +
        '</div>' +
        '<div class="btns" style="display:flex;gap:6px;flex-wrap:wrap">' +
          '<button class="btn small" type="button" data-act="load" data-inv="' + id + '">Load</button>' +
          '<button class="btn small" type="button" data-act="paid" data-inv="' + id + '">' + (st === 'paid' ? 'Mark unpaid' : 'Mark paid') + '</button>' +
          '<button class="btn small danger" type="button" data-act="del" data-inv="' + id + '">Delete</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function flash(msg) {
    var el = $('copyMsg');
    el.textContent = msg;
    setTimeout(function () { if (el.textContent === msg) el.textContent = ''; }, 2400);
  }

  /* ----------------------------------------------------------- recalc */
  function recalc(sync) {
    var data = readInvoice();
    // live item amounts + subtotal
    var subtotal = 0;
    $$('#itemRows .item-row').forEach(function (row, i) {
      var it = { desc: row.querySelector('.item-desc').value, qty: nv(row.querySelector('.item-qty').value), rate: nv(row.querySelector('.item-rate').value) };
      var amt = itemAmt(it);
      row.querySelector('.item-amt').textContent = fmtMoney(amt);
      subtotal += amt;
    });
    subtotal = round2(subtotal);
    var taxAmt = round2(subtotal * data.taxRate / 100);
    var total = round2(subtotal + taxAmt);
    $('subTotal').textContent = fmtMoney(subtotal);
    $('taxAmount').textContent = fmtMoney(taxAmt);
    $('totalDue').textContent = fmtMoney(total);

    var tax = readTaxSettings();
    var inp = E.finalize({
      year: tax.year, status: tax.status,
      invoiceIncome: subtotal, expenses: data.expenses,
      wages: tax.wages, otherBizProfit: tax.otherBizProfit,
      issueDate: data.issueDate, today: todayISO()
    });
    var r = E.analyzeInvoice(inp);
    current = { data: data, tax: tax, inp: inp, r: r, subtotal: subtotal, taxAmt: taxAmt, total: total };

    renderBadge();
    renderPanel(r, data);
    updateSavedList();
    if (sync !== false) {
      try { history.replaceState(null, '', location.pathname + '?d=' + encodeState()); } catch (e) { /* ignore */ }
    }
  }

  /* ----------------------------------------------------------- summary / share */
  function summaryText(cur) {
    var r = cur.r, d = cur.data, tax = cur.tax;
    var q = r.quarter;
    var L = [];
    L.push('Invoice ' + d.invNo + ' · ' + (d.toName || 'Client'));
    L.push('Subtotal ' + fmtMoney(cur.subtotal) + ' · sales tax ' + fmtMoney(cur.taxAmt) + ' · total due ' + fmtMoney(cur.total) + (d.dueDate ? ' (due ' + prettyDate(d.dueDate) + ')' : ''));
    L.push('Tax reserve (' + tax.year + ', ' + E.FILING_LABEL[tax.status] + '): ' + fmtMoney(r.reserve) + ' = ' + pct1(r.effectiveRate) + ' of invoice income');
    L.push('  Federal income tax ' + fmtMoney(r.breakdown.incomeTax) + ' + Social Security ' + fmtMoney(r.breakdown.socialSecurity) + ' + Medicare ' + fmtMoney(r.breakdown.medicare) + ' + Additional Medicare ' + fmtMoney(r.breakdown.addlMedicare));
    L.push('1040-ES: Q' + q.n + ' ' + r.year + ' (' + q.covers + ') due ' + prettyDate(q.due) + ' — ' + (q.daysToDue > 0 ? 'in ' + q.daysToDue + ' days' : (q.daysToDue === 0 ? 'due today' : Math.abs(q.daysToDue) + ' days past due')));
    L.push('Estimate only, not tax advice · ' + location.origin + '/invoice-tax-reserve/');
    return L.join('\n');
  }

  function copyText(text, label) {
    function done() { flash(label || 'Copied!'); }
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(fallback);
    else fallback();
  }

  /* ----------------------------------------------------------- canvas card */
  function fitText(ctx, text, maxWidth, size, weight) {
    var s = size;
    ctx.font = (weight || 700) + ' ' + s + 'px Arial, sans-serif';
    while (s > 12 && ctx.measureText(text).width > maxWidth) { s -= 1; ctx.font = (weight || 700) + ' ' + s + 'px Arial, sans-serif'; }
    return s;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y + r, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function wrapLines(ctx, text, x, y, maxW, lh) {
    var words = text.split(' '), line = '', yy = y;
    for (var i = 0; i < words.length; i++) {
      var t = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, yy); line = words[i]; yy += lh; }
      else line = t;
    }
    if (line) ctx.fillText(line, x, yy);
  }

  function drawCard(cur) {
    var r = cur.r, d = cur.data, tax = cur.tax, q = r.quarter;
    var cv = document.createElement('canvas'); cv.width = 1200; cv.height = 675;
    var ctx = cv.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 1200, 675); g.addColorStop(0, '#071322'); g.addColorStop(1, '#0c2233');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1200, 675);
    ctx.fillStyle = '#4fd1c5'; ctx.font = '700 21px Arial, sans-serif';
    ctx.fillText('INVOICE + QUARTERLY TAX RESERVE · ' + r.year, 56, 60);
    ctx.fillStyle = '#e7eef8';
    var title = d.invNo + ' · ' + fmtMoney(cur.total) + ' → set aside ' + fmtMoney(r.reserve);
    fitText(ctx, title, 1088, 40, 800); ctx.fillText(title, 56, 116);

    function panel(x, k, v, sub, accent) {
      roundRect(ctx, x, 160, 256, 232, 20); ctx.fillStyle = '#0f1c2f'; ctx.fill();
      ctx.strokeStyle = '#22344f'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = accent; ctx.font = '700 15px Arial, sans-serif'; ctx.fillText(k, x + 22, 198);
      ctx.fillStyle = '#e7eef8'; fitText(ctx, v, 212, 36, 800); ctx.fillText(v, x + 22, 260);
      ctx.fillStyle = '#93a4bd'; ctx.font = '400 14px Arial, sans-serif';
      ctx.fillText(sub[0] || '', x + 22, 298);
      ctx.fillText(sub[1] || '', x + 22, 320);
      ctx.fillText(sub[2] || '', x + 22, 342);
    }
    var seTotal = r.breakdown.socialSecurity + r.breakdown.medicare + r.breakdown.addlMedicare;
    panel(56, 'TAX RESERVE', fmtMoney(r.reserve), [pct1(r.effectiveRate) + ' of invoice income', 'set aside from this invoice', 'invoice net ' + fmtMoney(r.invoiceNet)], '#4fd1c5');
    panel(330, 'FEDERAL INCOME TAX', fmtMoney(r.breakdown.incomeTax), [r.year + ' brackets · standard deduction', 'half SE-tax & QBI included', E.FILING_LABEL[tax.status]], '#60a5fa');
    panel(604, 'SELF-EMPLOYMENT TAX', fmtMoney(seTotal), ['Social Security 12.4%', 'Medicare 2.9% + 0.9%', 'on 92.35% of net earnings'], '#34d399');
    panel(878, '1040-ES DEADLINE', prettyDate(q.due), ['Q' + q.n + ' ' + r.year + ' · ' + q.covers, q.daysToDue > 0 ? 'in ' + q.daysToDue + ' days' : (q.daysToDue === 0 ? 'due today' : Math.abs(q.daysToDue) + ' days past due'), 'send this reserve'], '#fbbf24');

    ctx.fillStyle = '#e7eef8'; ctx.font = '700 19px Arial, sans-serif';
    var line1 = 'Invoice ' + d.invNo + ' · ' + (d.toName || 'Client') + ' · subtotal ' + fmtMoney(cur.subtotal) + ' · sales tax ' + fmtMoney(cur.taxAmt) + ' · total due ' + fmtMoney(cur.total);
    fitText(ctx, line1, 1088, 19, 700); ctx.fillText(line1, 56, 442);
    ctx.fillStyle = '#93a4bd'; ctx.font = '400 16px Arial, sans-serif';
    wrapLines(ctx, 'Reserve = extra federal tax this invoice causes (with vs. without its net profit), given W-2 wages ' + fmt00safe(tax.wages) + ' and other business profit ' + fmt00safe(tax.otherBizProfit) + '. No state tax, credits or itemized deductions. QBI simplified; above Form 8995 threshold the real §199A limits may raise the tax.', 56, 476, 1088, 24);
    ctx.fillText('1099-NEC threshold: $2,000 (2026) / $2,100 (2027) · not tax advice', 56, 590);
    ctx.fillStyle = '#4fd1c5'; ctx.font = '700 19px Arial, sans-serif';
    ctx.fillText('looda0608-art.github.io/invoice-tax-reserve/', 56, 640);
    return cv;
  }
  function fmt00safe(n) { return '$' + Math.round(n).toLocaleString('en-US'); }

  function downloadUrl(url, revoke) {
    var a = document.createElement('a'); a.href = url; a.download = 'invoice-tax-reserve-card.png';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    if (revoke) setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    if (window.gtag) { try { window.gtag('event', 'card_download', { source: 'invoice_tax_reserve' }); } catch (e) { /* ignore */ } }
  }

  /* ----------------------------------------------------------- events */
  function bind() {
    $('statusBadge').title = 'Click to change status: draft → sent → paid';
    $('statusBadge').addEventListener('click', function () {
      state.status = state.status === 'draft' ? 'sent' : (state.status === 'sent' ? 'paid' : 'draft');
      recalc();
    });

    $$('#invoiceSheet input, #invoiceSheet textarea').forEach(function (el) {
      el.addEventListener('input', function () { recalc(); });
      el.addEventListener('change', function () { recalc(); });
    });
    $('issueDate').addEventListener('change', function () {
      var y = Number(String($('issueDate').value).slice(0, 4));
      if (y === 2026 || y === 2027) { $('taxYear').value = String(y); recalc(); }
    });
    $('taxRate').addEventListener('input', recalc);

    $('itemRows').addEventListener('input', function (e) {
      if (e.target.classList.contains('item-desc') || e.target.classList.contains('item-qty') || e.target.classList.contains('item-rate')) recalc();
    });
    $('itemRows').addEventListener('click', function (e) {
      var btn = e.target.closest('.item-del');
      if (!btn) return;
      var row = btn.closest('.item-row');
      var items = readItems();
      var idx = $$('#itemRows .item-row').indexOf(row);
      if (idx >= 0) items.splice(idx, 1);
      renderItems(items);
      recalc();
    });
    $('addItemBtn').addEventListener('click', function () {
      var items = readItems();
      items.push({ desc: '', qty: 1, rate: 0 });
      renderItems(items);
      recalc();
      var rows = $$('#itemRows .item-row');
      var last = rows[rows.length - 1];
      if (last) last.querySelector('.item-desc').focus();
    });

    $$('#taxYear, #taxStatus, #wages, #otherBizProfit, #expenses').forEach(function (el) {
      el.addEventListener('input', function () { saveSettings(); recalc(); });
      el.addEventListener('change', function () { saveSettings(); recalc(); });
    });

    $('saveBtn').addEventListener('click', function () {
      var d = currentData();
      var saved = loadSaved();
      var idx = saved.findIndex(function (s) { return (s.invNo || (s.data && s.data.invNo)) === d.invNo; });
      var entry = { invNo: d.invNo, savedAt: new Date().toISOString(), status: d.status || 'draft', data: JSON.parse(JSON.stringify(d)) };
      if (idx >= 0) saved[idx] = entry; else saved.unshift(entry);
      persistSaved(saved);
      updateSavedList();
      flash('Invoice saved!');
    });

    $('newBtn').addEventListener('click', function () {
      var tax = readTaxSettings();
      var fresh = defaultInvoice();
      var yr = Number(String(fresh.issueDate).slice(0, 4));
      var invYear = (yr === 2027) ? 2027 : 2026;
      fresh.invNo = nextInvoiceNo(invYear);
      fresh.issueDate = todayISO();
      fresh.dueDate = addDaysISO(fresh.issueDate, 14);
      setInvoice(fresh);
      applyTaxSettings(tax);
      recalc();
    });

    $('printBtn').addEventListener('click', function () { window.print(); });

    $('copyBtn').addEventListener('click', function () { if (current) copyText(summaryText(current), 'Summary copied!'); });
    $('linkBtn').addEventListener('click', function () {
      var url = location.origin + location.pathname + '?d=' + encodeState();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () { flash('Link copied!'); }).catch(function () { prompt('Copy this link', url); });
      } else prompt('Copy this link', url);
    });
    $('pngBtn').addEventListener('click', function () {
      if (!current) return;
      var cv = drawCard(current);
      if (cv.toBlob) cv.toBlob(function (blob) { if (blob) downloadUrl(URL.createObjectURL(blob), true); else downloadUrl(cv.toDataURL('image/png'), false); }, 'image/png');
      else downloadUrl(cv.toDataURL('image/png'), false);
    });

    $('savedList').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var inv = btn.getAttribute('data-inv');
      var act = btn.getAttribute('data-act');
      var saved = loadSaved();
      var idx = saved.findIndex(function (s) { return (s.invNo || (s.data && s.data.invNo)) === inv; });
      if (idx < 0) return;
      if (act === 'load') {
        setInvoice(saved[idx].data || saved[idx]);
        recalc();
        flash('Loaded ' + inv);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (act === 'del') {
        saved.splice(idx, 1);
        persistSaved(saved);
        updateSavedList();
        flash('Deleted ' + inv);
      } else if (act === 'paid') {
        var cur = saved[idx].status || (saved[idx].data && saved[idx].data.status) || 'draft';
        var next = cur === 'paid' ? 'draft' : 'paid';
        saved[idx].status = next;
        if (saved[idx].data) saved[idx].data.status = next;
        persistSaved(saved);
        if (($('invNo').value.trim()) === inv) state.status = next;
        recalc();
      }
    });
  }

  function init() {
    // 1) URL payload (?d=) wins, then saved settings, then defaults.
    var params = new URLSearchParams(location.search);
    var payload = null;
    if (params.get('d')) {
      try { payload = JSON.parse(b64decode(params.get('d'))); } catch (e) { payload = null; }
    }
    if (payload && payload.inv) {
      applyTaxSettings(payload.tax || defaultTaxSettings());
      setInvoice(payload.inv);
    } else {
      applyTaxSettings(loadSettings() || defaultTaxSettings());
      setInvoice(defaultInvoice());
    }
    bind();
    recalc(false);
    // If URL had no payload, put the encoded state into the URL (share/reload friendly).
    try { history.replaceState(null, '', location.pathname + '?d=' + encodeState()); } catch (e) { /* ignore */ }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
