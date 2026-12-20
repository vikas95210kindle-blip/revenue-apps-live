import { createMonetizationEngine } from '../../shared/monetization-sdk.js';
import { renderScannableQrSvg } from '../../shared/qr-encoder.js';
import { initNativeShell, showNativeToast, renderBrandIconSvg, escapeHtml } from '../../shared/apple-pixel-ui.js';

import { totals, paymentLink, parseQuote, outstanding, recentPayments } from './quote.js';

const STORAGE_KEY = 'rev_snapquote_crm_v1';
const DEFAULT_UPI = 'fourseasonsateliers@okaxis';
const DEFAULT_USD_URL = 'https://vikas95210kindle-blip.github.io/puresun-global-live/studio/';

const monetization = createMonetizationEngine({
  appId: 'snapquote-voice-crm',
  appName: 'SnapQuote Pro',
  upiVpa: DEFAULT_UPI,
  merchantName: 'Pure Sun Studio',
  trialDays: 3,
  rewardCredits: 1,
  maxDailyAdUnlocks: 2,
  freeCoreArbitrage: {
    competitorPriceLabel: 'Commercial Revenue Closer • UPI + Card + Play Billing',
    freeForeverFeatures: [
      '1 live quote preview included -> ₹99 Day Pass or ₹1,499/yr Pro unlocks unlimited GST invoices',
      'Instant Scannable UPI QR POS Terminal'
    ]
  },
  features: [
    'Unlimited Voice GST / USD Invoices & Watermark Removal',
    'Instant Mobile UPI QR POS + 1-Tap WhatsApp Reminders',
    'Real-Time Revenue Vault & Accountant Payout CSV'
  ],
  pricing: {
    USD: { dayPass: 4.99, monthly: 9.99, annual: 49.99, lifetime: 89, checkoutUrl: DEFAULT_USD_URL },
    INR: { dayPass: 99, monthly: 299, annual: 1499, lifetime: 2999 }
  }
});

const DEFAULT_STATE = {
  quotesCreated: 0,
  nextSeq: 1001,
  business: {
    name: '', gstin: '', upiId: '', stripeUrl: ''
  },
  quotes: []
};

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!raw) return structuredClone(DEFAULT_STATE);
    // Old builds prefilled app publisher accounts for merchant collections.
    if (raw.business && !raw.business.savedByMerchant) {
      if (raw.business.upiId === DEFAULT_UPI) raw.business.upiId = '';
      if (raw.business.stripeUrl === DEFAULT_USD_URL) raw.business.stripeUrl = '';
      if (raw.business.name === 'Pure Sun Studio') raw.business.name = '';
    }
    return {
      ...DEFAULT_STATE,
      ...raw,
      business: { ...DEFAULT_STATE.business, ...(raw.business || {}) },
      quotes: Array.isArray(raw.quotes) ? raw.quotes : []
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

let state = loadState();
let lineItems = [{ desc: '', amount: '' }];

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function localDay(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function nextWeekdayIso(dayName) {
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const target = days.indexOf(dayName.toLowerCase());
  const d = new Date();
  if (target === -1) {
    d.setDate(d.getDate() + 2);
    return localDay(d);
  }
  const diff = (target - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + diff);
  return localDay(d);
}

function buildPayUri(currency, amount, note) {
  return paymentLink(state.business, currency, amount, note);
}

function updateQuickPosQr() {
  const curr = document.getElementById('quick-currency').value;
  const amt = Number(document.getElementById('quick-amount').value || 0);
  const note = document.getElementById('quick-note').value.trim() || 'Service Payment';
  const symbol = curr === 'USD' ? '$' : '₹';

  const payUri = buildPayUri(curr, amt, note);
  const configured = Boolean(buildPayUri(curr, 1, note));
  document.getElementById('setup-merchant').hidden = configured;
  document.getElementById('quick-display-amt').textContent = `${symbol}${amt.toLocaleString('en-IN')}`;
  const launch = document.getElementById('quick-upi-launch');
  launch.hidden = !payUri;
  document.getElementById('quick-wa-pay').disabled = !payUri;
  document.getElementById('quick-qr-box').replaceChildren();
  document.getElementById('quick-qr-box').hidden = !payUri;
  document.getElementById('quick-hint').textContent = !payUri
    ? (configured ? 'Enter a positive charge with up to two decimal places.' : 'Add your receiving account to enable payment links.')
    : curr === 'INR' ? 'Check the receiving account before collecting.' : 'Check the amount on your USD checkout page.';
  if (!payUri) {
    launch.removeAttribute('href');
    document.getElementById('quick-vpa-pill').textContent = 'Collection link unavailable';
    return;
  }
  document.getElementById('quick-vpa-pill').textContent = curr === 'INR' ? `UPI: ${state.business.upiId}` : 'USD Card Checkout';
  document.getElementById('quick-upi-launch').href = payUri;
  document.getElementById('quick-upi-launch').textContent = curr === 'INR' ? '📲 Open GPay / UPI' : '🌐 Open USD Checkout';

  try {
    document.getElementById('quick-qr-box').innerHTML = renderScannableQrSvg(payUri, {
      sizePx: 112,
      label: `Pay ${symbol}${amt}`
    });
  } catch {
    document.getElementById('quick-qr-box').textContent = 'QR unavailable';
  }
}

function parseNaturalQuote(text) {
  let q;
  try {
    q = parseQuote(text);
  } catch (error) {
    document.getElementById('mic-status').textContent = error.message;
    showNativeToast(error.message, 'warn');
    return;
  }
  document.getElementById('currency-select').value = q.currency;
  document.getElementById('client-name').value = q.client;
  document.getElementById('client-phone').value = q.phone;
  document.getElementById('tax-rate').value = q.taxRate;
  document.getElementById('advance-amt').value = q.advance;
  document.getElementById('discount-amt').value = 0;
  document.getElementById('followup-date').value = nextWeekdayIso(q.day);
  document.getElementById('mic-status').textContent = 'Review the amount, client and tax rate. Unspecified tax is set to 0%.';
  lineItems = q.items;
  renderLineItems();
  updateInvoicePreview();
  showNativeToast('Review your draft quote.');
}

function renderLineItems() {
  const container = document.getElementById('line-items-list');
  container.innerHTML = '';
  lineItems.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'line-item-row';
    row.innerHTML = `
      <input class="ap-input" type="text" value="${escapeHtml(item.desc)}" data-idx="${idx}" data-field="desc" placeholder="Service description" />
      <input class="ap-input" type="number" value="${item.amount}" data-idx="${idx}" data-field="amount" min="0.01" step="0.01" aria-label="Item price" />
      <button type="button" class="btn-del" data-del="${idx}" title="Remove">&times;</button>
    `;
    container.appendChild(row);
  });

  container.querySelectorAll('input').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.idx);
      const field = e.target.dataset.field;
      lineItems[idx][field] = field === 'amount' ? Number(e.target.value || 0) : e.target.value;
      updateInvoicePreview();
    });
  });

  container.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (lineItems.length <= 1) return;
      lineItems.splice(Number(e.target.dataset.del), 1);
      renderLineItems();
      updateInvoicePreview();
    });
  });
}

function computeTotals() {
  return totals(lineItems, {
    currency: document.getElementById('currency-select').value,
    taxRate: document.getElementById('tax-rate').value,
    discount: document.getElementById('discount-amt').value,
    advance: document.getElementById('advance-amt').value
  });
}

function fmtMoney(currency, val) {
  return `${currency}${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function updateInvoicePreview() {
  let t;
  try {
    t = computeTotals();
    document.getElementById('quote-error').textContent = '';
  } catch (error) {
    document.getElementById('quote-error').textContent = error.message;
  }
  if (lineItems.length === 1 && !lineItems[0].desc && !lineItems[0].amount) {
    document.getElementById('quote-error').textContent = '';
  }
  document.getElementById('invoice-preview-card').hidden = !t;
  for (const id of ['save-quote-btn', 'wa-send-btn', 'print-pdf-btn']) {
    document.getElementById(id).disabled = !t;
  }
  if (!t) return;
  const clientName = document.getElementById('client-name').value.trim() || 'Walk-in Client';
  const clientPhone = document.getElementById('client-phone').value.trim();
  const docType = document.getElementById('quote-type').value;

  document.getElementById('prev-doc-type').textContent = docType;
  document.getElementById('prev-biz-name').textContent = state.business.name || 'Your business';
  document.getElementById('prev-biz-meta').textContent = `GSTIN: ${state.business.gstin || 'N/A'}`;
  document.getElementById('prev-quote-id').textContent = `#SQ-${state.nextSeq}`;
  document.getElementById('prev-date').textContent = new Date().toLocaleDateString();
  document.getElementById('prev-client').textContent = clientName;
  document.getElementById('prev-phone').textContent = clientPhone ? ` (${clientPhone})` : '';

  document.getElementById('prev-items-body').innerHTML = lineItems
    .map((item) => `<tr><td>${escapeHtml(item.desc || 'Item')}</td><td style="text-align:right;">${escapeHtml(fmtMoney(t.currency, item.amount))}</td></tr>`)
    .join('');

  document.getElementById('prev-subtotal').textContent = fmtMoney(t.currency, t.subtotal);
  document.getElementById('prev-discount-row').style.display = t.discount > 0 ? 'flex' : 'none';
  document.getElementById('prev-discount').textContent = '-' + fmtMoney(t.currency, t.discount);
  document.getElementById('prev-tax-pct').textContent = String(t.taxRate);
  document.getElementById('prev-tax-amt').textContent = fmtMoney(t.currency, t.taxAmt);
  document.getElementById('prev-total').textContent = fmtMoney(t.currency, t.total);
  document.getElementById('prev-advance-row').style.display = t.advance > 0 ? 'flex' : 'none';
  document.getElementById('prev-advance').textContent = '-' + fmtMoney(t.currency, t.advance);
  document.getElementById('prev-balance').textContent = fmtMoney(t.currency, t.balance);

  const payUrl = buildPayUri(t.currency, t.balance, `Invoice SQ-${state.nextSeq}`);
  document.querySelector('.inv-paybox').hidden = !payUrl;
  document.getElementById('qr-container').replaceChildren();
  document.getElementById('prev-upi-text').textContent = t.currency === '₹' ? `UPI: ${state.business.upiId}` : 'USD Card Checkout Ready';
  const payLink = document.getElementById('pay-now-link');
  if (payUrl) payLink.href = payUrl;
  else payLink.removeAttribute('href');
  if (payUrl) {
    try {
      document.getElementById('qr-container').innerHTML = renderScannableQrSvg(payUrl, { sizePx: 78, label: `Pay ${fmtMoney(t.currency, t.balance)}` });
    } catch { document.getElementById('qr-container').textContent = 'Use link'; }
  }
  document.getElementById('invoice-watermark').style.display = monetization.isPro() ? 'none' : 'block';
}

function commitQuote(status) {
  const t = computeTotals();
  const gate = monetization.consumeActionOrPrompt(
    state.quotesCreated,
    1,
    'Your free quote has been used. Choose a credit or an available store plan to continue.'
  );
  if (!gate.allowed) return null;
  if (gate.source === 'free_quota') state.quotesCreated += 1;

  const quote = {
    id: `SQ-${state.nextSeq}`,
    docType: document.getElementById('quote-type').value,
    clientName: document.getElementById('client-name').value.trim() || 'Walk-in Client',
    clientPhone: document.getElementById('client-phone').value.trim(),
    followUpDate: document.getElementById('followup-date').value || nextWeekdayIso(''),
    currency: t.currency,
    items: structuredClone(lineItems),
    subtotal: t.subtotal,
    taxRate: t.taxRate,
    taxAmt: t.taxAmt,
    discount: t.discount,
    total: t.total,
    advance: t.advance,
    balance: t.balance,
    status: t.balance === 0 ? 'Paid' : status,
    createdAt: new Date().toISOString()
  };
  state.nextSeq += 1;
  state.quotes.unshift(quote);
  saveState();
  renderMonetizationUi();
  renderPipeline();
  updateInvoicePreview();
  showNativeToast(`Saved #${quote.id} to Revenue Vault`);
  return quote;
}

function buildWhatsAppText(q) {
  const itemLines = q.items.map((x) => `• ${x.desc}: ${fmtMoney(q.currency, x.amount)}`).join('\n');
  const url = buildPayUri(q.currency, q.balance, q.id);
  return [
    `*${q.docType} #${q.id}*` + (state.business.name ? ' from ' + state.business.name : ''),
    `Hi ${q.clientName}, here are your invoice details:`,
    itemLines,
    q.discount > 0 && 'Discount ' + fmtMoney(q.currency, q.discount),
    q.advance > 0 && 'Advance paid ' + fmtMoney(q.currency, q.advance),
    `Tax (${q.taxRate}%): ${fmtMoney(q.currency, q.taxAmt)}`,
    `*Total: ${fmtMoney(q.currency, q.total)}* | *Balance Due: ${fmtMoney(q.currency, q.balance)}*`,
    url && 'Payment link ' + url,
    'Thank you!'
  ].filter(Boolean).join('\n');
}

function renderMonetizationUi() {
  const st = monetization.getState();
  const ledger = recentPayments(monetization.getRevenueLedger().transactions);
  const proBtn = document.getElementById('pro-badge-btn');
  const quotaPill = document.getElementById('quota-pill');
  const merchantBadge = document.getElementById('merchant-pro-status');

  proBtn.textContent = st.isPro ? 'Pro' : monetization.isStoreManagedBilling ? 'Get Pro' : 'Credits';
  proBtn.classList.toggle('is-pro', st.isPro);
  merchantBadge.textContent = st.isPro ? 'Pro' : 'Preview';

  const previewsLeft = Math.max(0, 1 - state.quotesCreated);
  quotaPill.textContent = st.isPro ? 'Unlimited Commercial Pro' : `${previewsLeft} preview left • Credits: ${st.bonusCredits}`;

  const totalCollectedInr = ledger.totalInr;
  document.getElementById('hero-collected-title').textContent = `₹${totalCollectedInr.toLocaleString('en-IN')} Collected`;

  document.getElementById('invoice-watermark').style.display = st.isPro ? 'none' : 'block';
  document.getElementById('restore-purchases-btn').hidden = !monetization.isStoreManagedBilling;
  renderPipeline();
}

function renderPipeline() {
  const ledger = recentPayments(monetization.getRevenueLedger().transactions);
  document.getElementById('pipeline-count').textContent = String(state.quotes.length + ledger.transactions.length);

  // Single source of truth: ledger.totalInr avoids double-counting paid invoices
  const totalInr = ledger.totalInr;
  const totalUsd = ledger.totalUsd;

  document.getElementById('kpi-paid').textContent = fmtMoney('₹', totalInr);
  document.getElementById('kpi-usd').textContent = `$${totalUsd.toFixed(2)}`;
  document.getElementById('kpi-pipeline').textContent = outstanding(state.quotes);

  const ledgerList = document.getElementById('ledger-list');
  if (!ledger.transactions.length) {
    ledgerList.innerHTML = '<div class="pipe-item">No collected cash entries recorded yet. Tap Record Cash in the Collect tab!</div>';
  } else {
    ledgerList.innerHTML = ledger.transactions.slice(0, 20).map((tx) => `
      <div class="pipe-item">
        <div class="pipe-top">
          <span>${escapeHtml(tx.id)} &bull; ${escapeHtml(tx.note || tx.channel)}</span>
          <span style="color:#34d399;">${tx.currency === 'USD' ? '$' : '₹'}${Number(tx.amount).toLocaleString('en-IN')}</span>
        </div>
        <div style="font-size:11px;color:var(--ap-muted);margin-top:3px;">
          Channel: ${escapeHtml(tx.channel)} &bull; Ref: ${escapeHtml(tx.reference || 'Direct')} &bull; ${escapeHtml(String(tx.timestamp || '').slice(0, 16).replace('T', ' '))}
        </div>
      </div>
    `).join('');
  }

  const list = document.getElementById('pipeline-list');
  if (!state.quotes.length) {
    list.innerHTML = '<div class="pipe-item">No quotes saved yet. Parse a voice quote in Invoice tab!</div>';
    return;
  }
  list.innerHTML = state.quotes
    .map(
      (q, i) => `
    <div class="pipe-item">
      <div class="pipe-top">
        <span>#${escapeHtml(q.id)} &bull; ${escapeHtml(q.clientName)}</span>
        <span style="color:#10b981;">${escapeHtml(fmtMoney(q.currency, q.total))}</span>
      </div>
      <div style="font-size:11px;color:var(--ap-muted);margin-top:3px;">
        Status: <strong>${escapeHtml(q.status)}</strong> &bull; Follow-up: ${escapeHtml(q.followUpDate)} &bull; Balance: ${escapeHtml(fmtMoney(q.currency, q.balance))}
      </div>
      <div class="pipe-actions">
        <button type="button" class="ap-btn ap-btn-mini ap-btn-primary" data-mark-paid="${i}">${q.status === 'Paid' ? 'Paid' : 'Mark paid'}</button>
        <button type="button" class="ap-btn ap-btn-mini" data-remind="${i}" ${q.status === 'Paid' ? 'disabled' : ''}>💬 Remind</button>
      </div>
    </div>`
    )
    .join('');

  list.querySelectorAll('[data-mark-paid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.markPaid);
      const q = state.quotes[idx];
      if (q.status === 'Paid') return;
      if (q.currency === '€') return showNativeToast('The ledger supports INR and USD only.', 'warn');
      if (!confirm('Record receipt of the remaining ' + fmtMoney(q.currency, q.balance) + '?')) return;
      const amount = q.balance;
      if (!(amount > 0)) return;
      q.balance = 0;
      q.status = 'Paid';
      saveState();
      monetization.logCollectedRevenue({
        amount,
        currency: q.currency === '$' ? 'USD' : 'INR',
        channel: 'invoice_paid',
        reference: q.id,
        note: `${q.clientName} (#${q.id})`
      });
      showNativeToast(`Recorded ${fmtMoney(q.currency, amount)} from ${q.clientName}!`);
    });
  });

  list.querySelectorAll('[data-remind]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = state.quotes[Number(btn.dataset.remind)];
      if (q.status === 'Paid' || !q.balance) return;
      const url = buildPayUri(q.currency, q.balance, q.id);
      const msg = `Hi ${q.clientName}, reminder for ${q.docType} #${q.id} (balance ${fmtMoney(q.currency, q.balance)}).` + (url ? ' ' + url : '');
      window.open(`https://wa.me/${(q.clientPhone || '').replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    });
  });
}

function setupVoiceDictation() {
  const micBtn = document.getElementById('mic-btn');
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRec) {
    micBtn.addEventListener('click', () => showNativeToast('Tap a sample chip or type naturally', 'info'));
    return;
  }

  const recognition = new SpeechRec();
  recognition.lang = 'en-IN';
  recognition.interimResults = false;

  micBtn.addEventListener('click', () => {
    micBtn.classList.add('listening');
    micBtn.textContent = '🔴 Listening...';
    try { recognition.start(); }
    catch { recognition.onend(); showNativeToast('Dictation unavailable. Please type your quote.', 'warn'); }
  });
  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    document.getElementById('voice-input').value = transcript;
    parseNaturalQuote(transcript);
  };
  recognition.onerror = () => showNativeToast('Mic permission needed; type or use samples', 'warn');
  recognition.onend = () => {
    micBtn.classList.remove('listening');
    micBtn.textContent = 'Dictate';
  };
}

function csvRows(rows) {
  return rows.map(row => row.map(cell => {
    const text = String(cell ?? '');
    const safe = /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replace(/"/g, '""') + '"';
  }).join(',')).join('\n');
}

function init() {
  initNativeShell({ appId: 'snapquote-voice-crm', accentColor: '#10b981', onTabChange: () => window.scrollTo(0, 0) });
  document.getElementById('brand-icon-host').innerHTML = renderBrandIconSvg('voice', '#10b981');

  document.getElementById('biz-name').value = state.business.name;
  document.getElementById('biz-gstin').value = state.business.gstin;
  document.getElementById('biz-upi').value = state.business.upiId;
  document.getElementById('biz-stripe').value = state.business.stripeUrl;
  document.getElementById('followup-date').value = nextWeekdayIso('thursday');

  document.getElementById('setup-merchant').onclick = () => document.querySelector('[data-tab="settings"]').click();
  // Quick Collect POS events
  document.querySelectorAll('[data-qamt]').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.getElementById('quick-amount').value = chip.dataset.qamt;
      document.getElementById('quick-currency').value = chip.dataset.qcur;
      updateQuickPosQr();
    });
  });
  ['quick-amount', 'quick-currency', 'quick-note'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateQuickPosQr);
  });

  document.getElementById('quick-wa-pay').addEventListener('click', () => {
    const curr = document.getElementById('quick-currency').value;
    const amt = Number(document.getElementById('quick-amount').value || 0);
    const client = document.getElementById('quick-client').value.trim() || 'there';
    const note = document.getElementById('quick-note').value.trim() || 'Payment';
    const payUrl = buildPayUri(curr, amt, note);
    if (!payUrl) return;
    const msg = `Hi ${client}, please complete payment of ${curr === 'USD' ? '$' : '₹'}${amt} for *${note}* via ${curr === 'INR' ? `UPI (${state.business.upiId}): ` : ''}${payUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  });

  document.getElementById('record-cash-btn').addEventListener('click', () => {
    const curr = document.getElementById('quick-currency').value;
    const amt = Number(document.getElementById('quick-amount').value || 0);
    if (amt <= 0 || !Number.isFinite(amt) || Number(amt.toFixed(2)) !== amt) return showNativeToast('Enter a positive amount with at most two decimal places.', 'warn');
    const client = document.getElementById('quick-client').value.trim() || 'Client';
    const note = document.getElementById('quick-note').value.trim() || 'Direct Sale';
    const utr = document.getElementById('quick-utr-input').value.trim() || `MANUAL-${Date.now()}`;
    if (monetization.getRevenueLedger().usedReferences.includes(utr)) return showNativeToast('That reference has already been recorded.', 'warn');
    if (!confirm('Record ' + fmtMoney(curr === 'INR' ? '₹' : '$', amt) + ' received from ' + client + '?')) return;
    monetization.logCollectedRevenue({
      amount: amt,
      currency: curr,
      channel: curr === 'INR' ? 'direct_upi_pos' : 'direct_usd_pos',
      reference: utr,
      note: `${client} — ${note}`
    });
    document.getElementById('quick-utr-input').value = '';
    showNativeToast(`Cash Logged: ${curr === 'USD' ? '$' : '₹'}${amt.toLocaleString('en-IN')}!`);
  });

  // Voice Quote Builder events
  document.querySelectorAll('.ap-chip[data-sample]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const txt = chip.getAttribute('data-sample');
      document.getElementById('voice-input').value = txt;
      parseNaturalQuote(txt);
    });
  });
  document.getElementById('parse-btn').addEventListener('click', () => parseNaturalQuote(document.getElementById('voice-input').value));
  document.getElementById('add-item-btn').addEventListener('click', () => {
    lineItems.push({ desc: '', amount: '' });
    renderLineItems();
    updateInvoicePreview();
  });
  ['currency-select', 'client-name', 'client-phone', 'tax-rate', 'discount-amt', 'advance-amt', 'quote-type'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateInvoicePreview);
  });

  document.getElementById('save-quote-btn').addEventListener('click', () => commitQuote('Draft'));
  document.getElementById('wa-send-btn').addEventListener('click', () => {
    const quote = commitQuote('Draft');
    if (!quote) return;
    window.open(`https://wa.me/${(quote.clientPhone || '').replace(/\D/g, '')}?text=${encodeURIComponent(buildWhatsAppText(quote))}`, '_blank', 'noopener');
  });
  document.getElementById('print-pdf-btn').addEventListener('click', () => {
    const gate = monetization.consumeActionOrPrompt(state.quotesCreated, 1, 'Activate Pro Pass to print unwatermarked commercial PDFs.');
    if (!gate.allowed) return;
    window.print();
  });

  document.getElementById('save-settings-btn').addEventListener('click', () => {
    const business = {
      name: document.getElementById('biz-name').value.trim(),
      gstin: document.getElementById('biz-gstin').value.trim(),
      upiId: document.getElementById('biz-upi').value.trim(),
      stripeUrl: document.getElementById('biz-stripe').value.trim(),
      savedByMerchant: true
    };
    if (!business.name) return showNativeToast('Enter your business name.', 'warn');
    if (business.upiId && !paymentLink(business, 'INR', 1, '')) return showNativeToast('Check the receiving UPI ID.', 'warn');
    if (business.stripeUrl && !paymentLink(business, 'USD', 1, '')) return showNativeToast('Enter an HTTPS checkout address.', 'warn');
    state.business = business;
    saveState();
    updateQuickPosQr();
    updateInvoicePreview();
    showNativeToast('Payment details saved.', 'success');
  });

  document.getElementById('export-ledger-btn').addEventListener('click', () => {
    const ledger = recentPayments(monetization.getRevenueLedger().transactions);
    const rows = [['TxID', 'Date', 'App', 'Channel', 'Currency', 'Amount', 'Reference', 'Note']].concat(
      ledger.transactions.map((tx) => [tx.id, tx.timestamp, tx.appName, tx.channel, tx.currency, tx.amount, tx.reference, tx.note])
    );
    const csv = csvRows(rows);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'snapquote-revenue-ledger.csv';
    a.click();
    showNativeToast('Exported Collected Revenue CSV');
  });

  document.getElementById('export-csv-btn').addEventListener('click', () => {
    const rows = [['QuoteID', 'Date', 'Type', 'Client', 'Phone', 'Currency', 'Subtotal', 'Tax', 'Total', 'Balance', 'Status']].concat(
      state.quotes.map((q) => [q.id, q.createdAt.slice(0, 10), q.docType, q.clientName, q.clientPhone, q.currency, q.subtotal, q.taxAmt, q.total, q.balance, q.status])
    );
    const csv = csvRows(rows);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'snapquote-tax-ledger.csv';
    a.click();
    showNativeToast('Exported Accountant CSV');
  });

  document.getElementById('pro-badge-btn').addEventListener('click', () => monetization.triggerPaywall());
  document.getElementById('open-pro-checkout-btn').addEventListener('click', () => monetization.triggerPaywall());
  document.getElementById('restore-purchases-btn')?.addEventListener('click', async () => {
    const res = await monetization.restorePurchases();
    showNativeToast(res.message, res.ok ? 'success' : 'info');
  });
  document.getElementById('remove-wm-btn').addEventListener('click', () => monetization.triggerPaywall('Activate Pro Pass to remove watermarks and unlock unlimited commercial invoices.'));

  setupVoiceDictation();
  monetization.onChange(renderMonetizationUi);
  updateQuickPosQr();
  renderLineItems();
  updateInvoicePreview();
  renderMonetizationUi();

  if (location.protocol !== 'file:' && 'serviceWorker' in navigator && !window.Capacitor?.isNativePlatform?.()) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

init();
