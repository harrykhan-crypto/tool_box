// ===== Calculators — Loan/EMI, Percentage, Age & Date, Zakat. 100% in the browser. =====
const panel = document.getElementById('calc');
if (panel) init();

function init() {
  const $ = (s, el = panel) => el.querySelector(s);
  const $$ = (s, el = panel) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (el) => { const v = el.value.trim(); return v === '' ? NaN : Number(v); };
  const nf = (x, d = 2) => new Intl.NumberFormat('en-US', { maximumFractionDigits: d }).format(Math.abs(x) < 1e-9 ? 0 : x);
  const plural = (n, w) => `${nf(n, 0)} ${w}${n === 1 ? '' : 's'}`;
  const kv = (rows) => rows.map(([k, v]) => `<div class="kv-item"><b>${esc(k)}</b><span>${esc(v)}</span></div>`).join('');

  const CURRENCIES = [['PKR', 'PKR — Pakistani rupee'], ['USD', 'USD — US dollar'], ['EUR', 'EUR — Euro'], ['GBP', 'GBP — British pound'], ['AED', 'AED — UAE dirham'], ['SAR', 'SAR — Saudi riyal'], ['INR', 'INR — Indian rupee'], ['CAD', 'CAD — Canadian dollar'], ['AUD', 'AUD — Australian dollar']];
  for (const sel of [$('#lnCur'), $('#zkCur')]) sel.innerHTML = CURRENCIES.map(([c, n]) => `<option value="${c}">${n}</option>`).join('');
  const money = (x, cur, d = 2) => {
    if (Math.abs(x) < 0.005) x = 0;
    const whole = Math.abs(Math.round(x * 100) % 100) === 0; // 18,076.20 — but 15,000 (not 15,000.00)
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, currencyDisplay: 'code', maximumFractionDigits: whole ? 0 : d, minimumFractionDigits: whole ? 0 : d }).format(x).replace(/^([A-Z]{3})\s*/, '$1 '); }
    catch { return `${cur} ${nf(x, d)}`; }
  };

  // ---------- Remember inputs marked data-save ----------
  const KEY = 'calc:v1';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  for (const el of $$('[data-save]')) if (saved[el.id] != null) el.value = saved[el.id];
  const save = () => {
    const o = {}; for (const el of $$('[data-save]')) o[el.id] = el.value;
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch {}
  };

  // ---------- Mode tabs (deep-linkable: /tools/calc#zakat) ----------
  const MODES = ['loan', 'percent', 'date', 'zakat'];
  function setMode(m, push) {
    if (!MODES.includes(m)) m = 'loan';
    $$('[data-calc]').forEach((b) => { const on = b.dataset.calc === m; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
    $$('.calc-mode').forEach((p) => { const on = p.dataset.mode === m; p.classList.toggle('active', on); p.hidden = !on; });
    if (push && location.pathname === '/tools/calc') history.replaceState(history.state, '', m === 'loan' ? location.pathname : '#' + m);
  }
  $$('[data-calc]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.calc, true)));
  setMode(location.hash.slice(1));
  addEventListener('hashchange', () => setMode(location.hash.slice(1)));

  // =====================================================================
  // LOAN / EMI
  // =====================================================================
  let sched = [], view = 'year';
  function loan() {
    const P = num($('#lnAmount')), rate = num($('#lnRate')), term = num($('#lnTerm')), cur = $('#lnCur').value;
    const n = Math.round(term * Number($('#lnUnit').value));
    const msg = $('#lnMsg'); msg.textContent = '';
    const clear = (text) => {
      $('#lnEmi').textContent = '—'; $('#lnKv').innerHTML = ''; $('#lnBar').hidden = $('#lnLegend').hidden = $('#lnSchedCard').hidden = true;
      sched = []; msg.textContent = text || '';
    };
    if (!(P > 0)) return clear(Number.isNaN(P) ? 'Enter the loan amount.' : 'The loan amount must be more than 0.');
    if (P > 1e13) return clear('That amount is too large.');
    if (!(rate >= 0) || rate > 100) return clear('Enter an interest rate between 0 and 100%.');
    if (!(term > 0) || !(n >= 1)) return clear('Enter a loan term of at least 1 month.');
    if (n > 600) return clear('The longest term supported is 50 years (600 months).');

    const r = rate / 1200;
    const emi = r === 0 ? P / n : (P * r * (1 + r) ** n) / ((1 + r) ** n - 1);
    sched = []; let bal = P;
    for (let k = 1; k <= n; k++) {
      const interest = bal * r;
      let principal = emi - interest;
      if (k === n) principal = bal; // close the loan exactly
      bal = Math.max(0, bal - principal);
      sched.push({ k, interest, principal, pay: principal + interest, bal });
    }
    const totalInt = sched.reduce((s, x) => s + x.interest, 0), total = P + totalInt;
    $('#lnEmi').textContent = money(emi, cur);
    const pShare = P / total * 100;
    $('#lnBar').hidden = $('#lnLegend').hidden = false;
    $('#lnBar .p').style.width = pShare + '%'; $('#lnBar .r').style.width = (100 - pShare) + '%';
    $('#lnKv').innerHTML = kv([
      ['Loan amount', money(P, cur)],
      ['Total interest', `${money(totalInt, cur)} (${nf(100 - pShare, 1)}%)`],
      ['Total you pay', money(total, cur)],
      ['Installments', `${plural(n, 'month')}${n >= 12 ? ` (${nf(n / 12, 2)} years)` : ''}`],
    ]);
    $('#lnSchedCard').hidden = false;
    table();
  }
  function rows() {
    if (view === 'month') return sched.map((x) => ({ label: x.k, ...x }));
    const out = [];
    for (let i = 0; i < sched.length; i += 12) {
      const part = sched.slice(i, i + 12);
      out.push({ label: i / 12 + 1, interest: part.reduce((s, x) => s + x.interest, 0), principal: part.reduce((s, x) => s + x.principal, 0), pay: part.reduce((s, x) => s + x.pay, 0), bal: part.at(-1).bal });
    }
    return out;
  }
  function table() {
    const cur = $('#lnCur').value, head = view === 'month' ? 'Month' : 'Year';
    $('#lnTable').innerHTML = `<thead><tr><th>${head}</th><th>Payment</th><th>Principal</th><th>Interest</th><th>Balance left</th></tr></thead><tbody>${
      rows().map((x) => `<tr><td>${x.label}</td><td>${money(x.pay, cur)}</td><td>${money(x.principal, cur)}</td><td>${money(x.interest, cur)}</td><td>${money(x.bal, cur)}</td></tr>`).join('')}</tbody>`;
  }
  $$('.calc-view .sub').forEach((b) => b.addEventListener('click', () => {
    view = b.dataset.view; $$('.calc-view .sub').forEach((x) => x.classList.toggle('active', x === b)); table();
  }));
  $('#lnCsv').addEventListener('click', () => {
    if (!sched.length) return;
    const head = view === 'month' ? 'Month' : 'Year';
    const csv = [[head, 'Payment', 'Principal', 'Interest', 'Balance left'].join(','), ...rows().map((x) => [x.label, x.pay, x.principal, x.interest, x.bal].map((v, i) => (i ? v.toFixed(2) : v)).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `loan-schedule-${view}.csv` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  });
  for (const id of ['lnAmount', 'lnRate', 'lnTerm', 'lnUnit', 'lnCur']) $('#' + id).addEventListener('input', () => { loan(); save(); });

  // =====================================================================
  // PERCENTAGE
  // =====================================================================
  const PCT = {
    of: (p, x) => [`${nf(p * x / 100, 4)}`, `${nf(p, 4)}% of ${nf(x, 4)}`],
    what: (a, b) => (b === 0 ? null : [`${nf(a / b * 100, 4)}%`, `${nf(a, 4)} ÷ ${nf(b, 4)} × 100`]),
    change: (a, b) => {
      if (a === 0) return null;
      const c = (b - a) / Math.abs(a) * 100;
      return [`${c > 0 ? '▲ +' : c < 0 ? '▼ ' : ''}${nf(c, 4)}%`, c > 0 ? `an increase of ${nf(b - a, 4)}` : c < 0 ? `a decrease of ${nf(a - b, 4)}` : 'no change'];
    },
    discount: (price, p) => [`${nf(price * (1 - p / 100), 2)}`, `you save ${nf(price * p / 100, 2)}`],
    addtax: (p, x) => [`${nf(x * (1 + p / 100), 2)}`, `tax = ${nf(x * p / 100, 2)}`],
    removetax: (p, total) => (p <= -100 ? null : [`${nf(total / (1 + p / 100), 2)}`, `before tax · tax was ${nf(total - total / (1 + p / 100), 2)}`]),
  };
  function pct(card) {
    const [a, b] = $$('input', card).map(num), out = $('.calc-ans', card);
    const r = Number.isFinite(a) && Number.isFinite(b) ? PCT[card.dataset.pct](a, b) : undefined;
    out.classList.toggle('empty', !r);
    out.innerHTML = r ? `<b>${esc(r[0])}</b><span>${esc(r[1])}</span>` : `<span>${r === null ? 'Can’t divide by zero' : 'Fill in both numbers'}</span>`;
  }
  $$('.calc-q').forEach((card) => { $$('input', card).forEach((i) => i.addEventListener('input', () => pct(card))); pct(card); });

  // =====================================================================
  // AGE & DATE  (all maths in UTC on whole days, so time zones and DST can't shift results)
  // =====================================================================
  const DAY = 864e5;
  const parse = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + 'T00:00:00Z') : null);
  const iso = (d) => d.toISOString().slice(0, 10);
  const todayIso = () => { const t = new Date(); return iso(new Date(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()))); };
  const long = (d) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  const dim = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  // Add months, clamping to the month's last day (Jan 31 + 1 month = Feb 28/29)
  const addMonths = (d, k) => {
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + k;
    const ty = y + Math.floor(m / 12), tm = ((m % 12) + 12) % 12;
    return new Date(Date.UTC(ty, tm, Math.min(d.getUTCDate(), dim(ty, tm))));
  };
  const ymd = (a, b) => { // a <= b
    let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
    if (addMonths(a, months) > b) months--;
    const days = Math.round((b - addMonths(a, months)) / DAY);
    return { y: Math.floor(months / 12), m: months % 12, d: days, months };
  };
  const ymdText = ({ y, m, d }) => [y && plural(y, 'year'), m && plural(m, 'month'), (d || (!y && !m)) && plural(d, 'day')].filter(Boolean).join(', ');
  const workdays = (a, b) => { // Mon–Fri between a and b inclusive
    const total = Math.round((b - a) / DAY) + 1, full = Math.floor(total / 7);
    let n = full * 5;
    for (let i = 0, wd = a.getUTCDay(); i < total % 7; i++) { const w = (wd + i) % 7; if (w !== 0 && w !== 6) n++; }
    return n;
  };
  const ordinal = (n) => { const t = n % 100, u = n % 10; return n + (t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'); };
  const sayDate = (el, text, bad) => { el.textContent = text; el.classList.toggle('bad', !!bad); };

  function age() {
    const dob = parse($('#agDob').value), on = parse($('#agOn').value), out = $('#agOut');
    $('#agKv').innerHTML = '';
    if (!dob || !on) return sayDate(out, 'Pick both dates.', true);
    if (dob > on) return sayDate(out, 'The birth date is after the “age on” date.', true);
    const a = ymd(dob, on), days = Math.round((on - dob) / DAY);
    sayDate(out, ymdText(a));
    let years = a.y + 1, next = addMonths(dob, years * 12);
    if (a.m === 0 && a.d === 0) { years = a.y; next = on; }
    const until = Math.round((next - on) / DAY);
    $('#agKv').innerHTML = kv([
      ['Born on', long(dob)],
      ['Total', `${nf(a.months, 0)} months · ${nf(Math.floor(days / 7), 0)} weeks · ${nf(days, 0)} days`],
      ['Next birthday', until === 0 ? `Today — happy ${ordinal(years)} birthday! 🎉` : `${long(next)} · in ${plural(until, 'day')} (turns ${years})`],
    ]);
  }
  function diff() {
    let a = parse($('#dfFrom').value), b = parse($('#dfTo').value);
    const out = $('#dfOut'); $('#dfKv').innerHTML = '';
    if (!a || !b) return sayDate(out, 'Pick both dates.', true);
    const swapped = a > b; if (swapped) [a, b] = [b, a];
    const incl = $('#dfIncl').checked, end = incl ? new Date(+b + DAY) : b;
    const days = Math.round((end - a) / DAY);
    sayDate(out, plural(days, 'day'));
    const wk = Math.floor(days / 7), rest = days % 7;
    const rows = [
      ['Breakdown', ymdText(ymd(a, end))],
      ['In weeks', `${plural(wk, 'week')}${rest ? `, ${plural(rest, 'day')}` : ''}`],
      ['Weekdays', `${nf(days ? workdays(a, new Date(+end - DAY)) : 0, 0)} (Mon–Fri)`],
    ];
    if (swapped) rows.push(['Note', 'The “To” date is earlier, so the dates were swapped.']);
    $('#dfKv').innerHTML = kv(rows);
  }
  function add() {
    const d = parse($('#adDate').value), k = num($('#adNum')), out = $('#adOut');
    if (!d) return sayDate(out, 'Pick a start date.', true);
    if (!Number.isInteger(k) || k < 0) return sayDate(out, 'Enter a whole number.', true);
    if (k > 100000) return sayDate(out, 'That’s too far — try a smaller number.', true);
    const s = Number($('#adSign').value) * k, u = $('#adUnit').value;
    const r = u === 'd' ? new Date(+d + s * DAY) : u === 'w' ? new Date(+d + s * 7 * DAY) : addMonths(d, u === 'm' ? s : s * 12);
    if (Number.isNaN(+r) || r.getUTCFullYear() < 1 || r.getUTCFullYear() > 9999) return sayDate(out, 'That date is out of range.', true);
    sayDate(out, long(r));
  }
  const today = todayIso();
  $('#agOn').value = today; $('#dfTo').value = today; $('#adDate').value = today;
  const y0 = new Date(); $('#dfFrom').value = `${y0.getFullYear()}-01-01`;
  for (const id of ['agDob', 'agOn']) $('#' + id).addEventListener('input', age);
  for (const id of ['dfFrom', 'dfTo', 'dfIncl']) $('#' + id).addEventListener('input', diff);
  $('#dfIncl').addEventListener('change', diff);
  for (const id of ['adDate', 'adSign', 'adNum', 'adUnit']) $('#' + id).addEventListener('input', add);

  // =====================================================================
  // ZAKAT
  // =====================================================================
  const TOLA = 11.664; // grams — 7.5 tola = 87.48 g gold, 52.5 tola = 612.36 g silver
  const NISAB = { gold: 7.5, silver: 52.5 }; // in tola
  function zakat() {
    const cur = $('#zkCur').value, unit = $('#zkUnit').value, toTola = unit === 'g' ? 1 / TOLA : 1;
    $$('[data-zk-unit]').forEach((s) => { s.textContent = unit === 'g' ? 'gram' : 'tola'; });
    const v = (id) => { const x = num($('#' + id)); return x > 0 ? x : 0; };
    const gp = v('zkGoldPrice') / toTola, sp = v('zkSilverPrice') / toTola; // price per tola
    const goldT = v('zkGold') * toTola, silverT = v('zkSilver') * toTola;
    const goldVal = goldT * gp, silverVal = silverT * sp;
    const assets = v('zkCash') + v('zkInvest') + v('zkStock') + v('zkOwed') + goldVal + silverVal;
    const net = assets - v('zkDebt');
    const basis = $('#zkBasis').value, basisPrice = basis === 'gold' ? gp : sp;
    const out = $('#zkOut'), status = $('#zkStatus');
    const warn = [];
    if (goldT > 0 && !gp) warn.push('Add the gold price so your gold can be valued.');
    if (silverT > 0 && !sp) warn.push('Add the silver price so your silver can be valued.');

    const rows = [['Total assets', money(assets, cur)], ['Debts deducted', money(v('zkDebt'), cur)], ['Net zakatable wealth', money(net, cur)]];
    if (goldVal) rows.splice(1, 0, ['Gold value', money(goldVal, cur)]);
    if (silverVal) rows.splice(goldVal ? 2 : 1, 0, ['Silver value', money(silverVal, cur)]);

    status.className = 'calc-status';
    if (!basisPrice) {
      out.textContent = '—';
      status.textContent = `Enter today’s ${basis} price to check the nisab.`;
      status.classList.add('warn');
    } else {
      const nisab = NISAB[basis] * basisPrice;
      rows.push([`Nisab (${basis})`, money(nisab, cur)]);
      if (net >= nisab && net > 0) {
        out.textContent = money(net * 0.025, cur);
        status.textContent = '✓ Your wealth is above the nisab, so Zakat is due.';
        status.classList.add('ok');
      } else {
        out.textContent = money(0, cur);
        status.textContent = net > 0 ? `Below the nisab by ${money(nisab - net, cur)} — no Zakat is due.` : 'No zakatable wealth yet — add what you own on the left.';
      }
    }
    if (warn.length) { status.textContent += ' ' + warn.join(' '); status.classList.add('warn'); }
    $('#zkKv').innerHTML = kv(rows);
  }
  // Switching tola <-> grams converts what was typed, so the totals stay the same
  let zkUnit = $('#zkUnit').value;
  $('#zkUnit').addEventListener('change', () => {
    const now = $('#zkUnit').value; if (now === zkUnit) return;
    const f = now === 'g' ? TOLA : 1 / TOLA; // weight factor; prices get the inverse
    const conv = (id, k) => { const el = $('#' + id), x = num(el); if (x > 0) el.value = +(x * k).toFixed(id.endsWith('Price') ? 2 : 4); };
    conv('zkGold', f); conv('zkSilver', f); conv('zkGoldPrice', 1 / f); conv('zkSilverPrice', 1 / f);
    zkUnit = now; zakat(); save();
  });
  $$('[data-mode="zakat"] input, [data-mode="zakat"] select').forEach((el) => el.addEventListener('input', () => { zakat(); save(); }));

  loan(); age(); diff(); add(); zakat();
}
