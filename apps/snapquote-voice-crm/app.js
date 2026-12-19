import { createMonetizationEngine } from '../../shared/monetization-sdk.js';
import { renderScannableQrSvg } from '../../shared/qr-encoder.js';
import { initNativeShell, showNativeToast, animateMetric, renderBrandIconSvg, renderHeroGaugeSvg, escapeHtml } from '../../shared/apple-pixel-ui.js';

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
    name: 'Pure Sun Studio',
    gstin: 'Unregistered',
    upiId: DEFAULT_UPI,
    stripeUrl: DEFAULT_USD_URL
  },
  quotes: []
};

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!raw) return structuredClone(DEFAULT_STATE);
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
let lineItems = [{ desc: 'AC Service & Gas Refill', amount: 3200 }];

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function nextWeekdayIso(dayName) {
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const target = days.indexOf(dayName.toLowerCase());
  const d = new Date();
  if (target === -1) {
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  }
  const diff = (target - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

function buildPayUri(currencyCode, amount, note) {
  const upiId = state.business.upiId || DEFAULT_UPI;
  if (currencyCode === 'INR' || currencyCode === '₹') {
    return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(state.business.name)}&am=${Number(amount || 0).toFixed(2)}&cu=INR&tn=${encodeURIComponent(note || 'Payment')}`;
  }
  return state.business.stripeUrl || DEFAULT_USD_URL;
}

function updateQuickPosQr() {
  const curr = document.getElementById('quick-currency').value;
  const amt = Number(document.getElementById('quick-amount').value || 0);
  const note = document.getElementById('quick-note').value.trim() || 'Service Payment';
  const symbol = curr === 'USD' ? '$' : '₹';

  const payUri = buildPayUri(curr, amt, note);
  document.getElementById('quick-display-amt').textContent = `${symbol}${amt.toLocaleString('en-IN')}`;
  document.getElementById('quick-vpa-pill').textContent = curr === 'INR' ? `UPI: ${state.business.upiId}` : 'USD Card Checkout';
  document.getElementById('quick-upi-launch').href = payUri;
  document.getElementById('quick-upi-launch').textContent = curr === 'INR' ? '📲 Open GPay / UPI' : '🌐 Open USD Checkout';

  try {
    document.getElementById('quick-qr-box').innerHTML = renderScannableQrSvg(payUri, {
      sizePx: 112,
      label: `Pay ${symbol}${amt}`
    });
  } catch {
    document.getElementById('quick-qr-box').textContent = 'QR Ready';
  }
}

function parseNaturalQuote(text) {
  const input = String(text || '').trim();
  if (!input) return;

  let currency = '₹';
  if (input.includes('$') || /\busd\b/i.test(input)) currency = '$';
  else if (input.includes('€') || /\beur\b/i.test(input)) currency = '€';
  document.getElementById('currency-select').value = currency;

  const clientMatch = input.match(/\bfor\s+([A-Z][a-zA-Z.]*(?:\s+[A-Z][a-zA-Z.]*)?)/i);
  if (clientMatch) document.getElementById('client-name').value = clientMatch[1].trim();

  const phoneMatch = input.match(/(?:\+?\d[\d\s-]{8,14}\d)/);
  if (phoneMatch) {
    const cleanPhone = phoneMatch[0].replace(/[^\d]/g, '');
    document.getElementById('client-phone').value = cleanPhone.length === 10 ? '91' + cleanPhone : cleanPhone;
  }

  const taxMatch = input.match(/(\d+(?:\.\d+)?)\s*%\s*(?:gst|tax|vat)?/i);
  if (taxMatch) document.getElementById('tax-rate').value = Number(taxMatch[1]);
  else if (/\bgst\b/i.test(input)) document.getElementById('tax-rate').value = 18;

  const advMatch = input.match(/(?:[$₹€]?\s*(\d[\d,]*)\s*advance|advance\s*(?:of\s*)?[$₹€]?\s*(\d[\d,]*))/i);
  document.getElementById('advance-amt').value = advMatch ? Number((advMatch[1] || advMatch[2]).replace(/,/g, '')) : 0;

  const dayMatch = input.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
  document.getElementById('followup-date').value = nextWeekdayIso(dayMatch ? dayMatch[1] : '');

  const descPart = input.split(/\bfor\b/i)[0].trim() || 'Service / Project Delivery';
  const cleanedForPrice = input
    .replace(/(?:\+?\d[\d\s-]{8,14}\d)/g, ' ')
    .replace(/\d+(?:\.\d+)?\s*%/g, ' ')
    .replace(/(?:[$₹€]?\s*\d[\d,]*\s*advance|advance\s*(?:of\s*)?[$₹€]?\s*\d[\d,]*)/gi, ' ');
  const priceMatch = cleanedForPrice.match(/(?:[$₹€]\s*(\d[\d,]*)|(\d[\d,]*)\s*(?:rupees|rs|inr|usd|dollars)?)/i);
  const parsedAmount = priceMatch ? Number((priceMatch[1] || priceMatch[2]).replace(/,/g, '')) : 2500;

  const subItems = descPart.split(/\s+(?:and|\+)\s+|,\s*/i).filter(Boolean);
  if (subItems.length > 1) {
    const share = Math.round(parsedAmount / subItems.length);
    lineItems = subItems.map((label, idx) => ({
      desc: label.charAt(0).toUpperCase() + label.slice(1),
      amount: idx === subItems.length - 1 ? parsedAmount - share * (subItems.length - 1) : share
    }));
  } else {
    lineItems = [{ desc: descPart.charAt(0).toUpperCase() + descPart.slice(1), amount: parsedAmount }];
  }

  renderLineItems();
  updateInvoicePreview();
  showNativeToast('Parsed quote & generated scannable UPI QR');
}

function renderLineItems() {
  const container = document.getElementById('line-items-list');
  container.innerHTML = '';
  lineItems.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'line-item-row';
    row.innerHTML = `
      <input class="ap-input" type="text" value="${item.desc.replace(/"/g, '&quot;')}" data-idx="${idx}" data-field="desc" placeholder="Service description" />
      <input class="ap-input" type="number" value="${item.amount}" data-idx="${idx}" data-field="amount" min="0" />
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
  const currency = document.getElementById('currency-select').value;
  const taxRate = Number(document.getElementById('tax-rate').value || 0);
  const discount = Number(document.getElementById('discount-amt').value || 0);
  const advance = Number(document.getElementById('advance-amt').value || 0);

  const subtotal = lineItems.reduce((sum, x) => sum + Number(x.amount || 0), 0);
  const taxable = Math.max(0, subtotal - discount);
  const taxAmt = Number(((taxable * taxRate) / 100).toFixed(2));
  const total = Number((taxable + taxAmt).toFixed(2));
  const balance = Math.max(0, Number((total - advance).toFixed(2)));
  return { currency, taxRate, discount, advance, subtotal, taxAmt, total, balance };
}

function fmtMoney(currency, val) {
  return `${currency}${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function updateInvoicePreview() {
  const t = computeTotals();
  const clientName = document.getElementById('client-name').value.trim() || 'Walk-in Client';
  const clientPhone = document.getElementById('client-phone').value.trim();
  const docType = document.getElementById('quote-type').value;

  document.getElementById('prev-doc-type').textContent = docType;
  document.getElementById('prev-biz-name').textContent = state.business.name;
  document.getElementById('prev-biz-meta').textContent = `GSTIN: ${state.business.gstin || 'N/A'} • Verified Merchant`;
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
  document.getElementById('prev-upi-text').textContent = t.currency === '₹' ? `UPI: ${state.business.upiId}` : 'USD Card Checkout Ready';
  document.getElementById('pay-now-link').href = payUrl;
  try {
    document.getElementById('qr-container').innerHTML = renderScannableQrSvg(payUrl, { sizePx: 78, label: `Pay ${fmtMoney(t.currency, t.balance)}` });
  } catch {}
  document.getElementById('invoice-watermark').style.display = monetization.isPro() ? 'none' : 'block';
}

function commitQuote(status) {
  const gate = monetization.consumeActionOrPrompt(
    state.quotesCreated,
    1,
    'Preview quote used! Activate SnapQuote Pro Pass (₹99 Day Pass or ₹1,499/yr) via UPI / Card to generate unlimited commercial invoices.'
  );
  if (!gate.allowed) return null;
  if (gate.source === 'free_quota') state.quotesCreated += 1;

  const t = computeTotals();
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
    status,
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
  return [
    `*${q.docType} #${q.id}* from *${state.business.name}*`,
    `Hi ${q.clientName}, here are your invoice details:`,
    itemLines,
    `Tax (${q.taxRate}%): ${fmtMoney(q.currency, q.taxAmt)}`,
    `*Total: ${fmtMoney(q.currency, q.total)}* | *Balance Due: ${fmtMoney(q.currency, q.balance)}*`,
    q.currency === '₹'
      ? `Pay instantly via UPI: ${buildPayUri('INR', q.balance, `Invoice ${q.id}`)}`
      : `Pay online: ${state.business.stripeUrl || DEFAULT_USD_URL}`,
    `Thank you!`
  ].join('\n');
}

function renderMonetizationUi() {
  const st = monetization.getState();
  const ledger = monetization.getRevenueLedger();
  const proBtn = document.getElementById('pro-badge-btn');
  const quotaPill = document.getElementById('quota-pill');
  const merchantBadge = document.getElementById('merchant-pro-status');

  proBtn.textContent = st.isPro ? 'PRO VIP' : 'UNLOCK PRO';
  proBtn.classList.toggle('is-pro', st.isPro);
  merchantBadge.textContent = st.isPro ? 'PRO VIP Active' : 'Preview Mode (1 Free Quote)';

  const previewsLeft = Math.max(0, 1 - state.quotesCreated);
  quotaPill.textContent = st.isPro ? 'Unlimited Commercial Pro' : `${previewsLeft} preview left • Credits: ${st.bonusCredits}`;

  const totalCollectedInr = ledger.totalInr;
  document.getElementById('hero-collected-title').textContent = `₹${totalCollectedInr.toLocaleString('en-IN')} Collected`;

  document.getElementById('hero-gauge').innerHTML = renderHeroGaugeSvg({
    percent: st.isPro ? 100 : Math.min(100, Math.max(15, totalCollectedInr > 0 ? 85 : 35)),
    label: st.isPro ? 'PRO' : 'POS',
    accentColor: '#fbbf24'
  });

  document.getElementById('invoice-watermark').style.display = st.isPro ? 'none' : 'block';
  monetization.renderRevenuePulseStrip(document.getElementById('revenue-pulse-slot'));
  monetization.renderPartnerOfferCard(document.getElementById('partner-offer-slot'));
  monetization.renderNativeAdBanner(document.getElementById('native-ad-slot'));
  renderPipeline();
}

function renderPipeline() {
  const ledger = monetization.getRevenueLedger();
  document.getElementById('pipeline-count').textContent = String(state.quotes.length + ledger.transactions.length);

  // Single source of truth: ledger.totalInr avoids double-counting paid invoices
  const totalInr = ledger.totalInr;
  const totalUsdCombined = Number((ledger.totalUsd + (ledger.estimatedYieldUsd || 0)).toFixed(2));
  const pipelineVal = state.quotes.filter((q) => q.status !== 'Paid').reduce((s, q) => s + q.balance, 0);

  animateMetric(document.getElementById('kpi-paid'), totalInr, '₹');
  document.getElementById('kpi-usd').textContent = `$${totalUsdCombined.toFixed(2)}`;
  animateMetric(document.getElementById('kpi-pipeline'), pipelineVal, '₹');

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
        <button type="button" class="ap-btn ap-btn-mini ap-btn-primary" data-mark-paid="${i}">${q.status === 'Paid' ? '✅ Paid' : '💰 Mark Paid'}</button>
        <button type="button" class="ap-btn ap-btn-mini" data-remind="${i}">💬 Remind</button>
      </div>
    </div>`
    )
    .join('');

  list.querySelectorAll('[data-mark-paid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.markPaid);
      const q = state.quotes[idx];
      if (q.status === 'Paid') return;
      q.status = 'Paid';
      saveState();
      monetization.logCollectedRevenue({
        amount: q.total,
        currency: q.currency === '$' ? 'USD' : 'INR',
        channel: 'invoice_paid',
        reference: q.id,
        note: `${q.clientName} (#${q.id})`
      });
      showNativeToast(`Collected ${fmtMoney(q.currency, q.total)} from ${q.clientName}!`);
    });
  });

  list.querySelectorAll('[data-remind]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = state.quotes[Number(btn.dataset.remind)];
      const msg = `Hi ${q.clientName}, reminder for ${q.docType} #${q.id} (Balance: ${fmtMoney(q.currency, q.balance)}). Pay via UPI: ${buildPayUri('INR', q.balance, `Invoice ${q.id}`)}`;
      window.open(`https://wa.me/${q.clientPhone || ''}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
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
    recognition.start();
  });
  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    document.getElementById('voice-input').value = transcript;
    parseNaturalQuote(transcript);
  };
  recognition.onerror = () => showNativeToast('Mic permission needed; type or use samples', 'warn');
  recognition.onend = () => {
    micBtn.classList.remove('listening');
    micBtn.textContent = '🎤 Tap to Speak';
  };
}

function init() {
  initNativeShell({ appId: 'snapquote-voice-crm', accentColor: '#10b981' });
  document.getElementById('brand-icon-host').innerHTML = renderBrandIconSvg('voice', '#10b981');

  document.getElementById('biz-name').value = state.business.name;
  document.getElementById('biz-gstin').value = state.business.gstin;
  document.getElementById('biz-upi').value = state.business.upiId || DEFAULT_UPI;
  document.getElementById('biz-stripe').value = state.business.stripeUrl || DEFAULT_USD_URL;
  document.getElementById('followup-date').value = nextWeekdayIso('thursday');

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
    const msg = `Hi ${client}, please complete payment of ${curr === 'USD' ? '$' : '₹'}${amt} for *${note}* via ${curr === 'INR' ? `UPI (${state.business.upiId}): ` : ''}${payUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  });

  document.getElementById('record-cash-btn').addEventListener('click', () => {
    const curr = document.getElementById('quick-currency').value;
    const amt = Number(document.getElementById('quick-amount').value || 0);
    if (!amt || amt <= 0) return showNativeToast('Enter a valid amount', 'warn');
    const client = document.getElementById('quick-client').value.trim() || 'Client';
    const note = document.getElementById('quick-note').value.trim() || 'Direct Sale';
    const utr = document.getElementById('quick-utr-input').value.trim() || `UPI-${Date.now().toString().slice(-6)}`;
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
    lineItems.push({ desc: 'Additional Service', amount: 500 });
    renderLineItems();
    updateInvoicePreview();
  });
  ['currency-select', 'client-name', 'client-phone', 'tax-rate', 'discount-amt', 'advance-amt', 'quote-type'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateInvoicePreview);
  });

  document.getElementById('save-quote-btn').addEventListener('click', () => commitQuote('Draft'));
  document.getElementById('wa-send-btn').addEventListener('click', () => {
    const quote = commitQuote('Sent');
    if (!quote) return;
    window.open(`https://wa.me/${quote.clientPhone || ''}?text=${encodeURIComponent(buildWhatsAppText(quote))}`, '_blank', 'noopener');
  });
  document.getElementById('print-pdf-btn').addEventListener('click', () => {
    const gate = monetization.consumeActionOrPrompt(state.quotesCreated, 1, 'Activate Pro Pass to print unwatermarked commercial PDFs.');
    if (!gate.allowed) return;
    window.print();
  });

  document.getElementById('save-settings-btn').addEventListener('click', () => {
    state.business.name = document.getElementById('biz-name').value.trim() || 'Pure Sun Studio';
    state.business.gstin = document.getElementById('biz-gstin').value.trim() || 'Unregistered';
    state.business.upiId = document.getElementById('biz-upi').value.trim() || DEFAULT_UPI;
    state.business.stripeUrl = document.getElementById('biz-stripe').value.trim() || DEFAULT_USD_URL;
    saveState();
    updateQuickPosQr();
    updateInvoicePreview();
    showNativeToast('Merchant payment rails saved');
  });

  document.getElementById('export-ledger-btn').addEventListener('click', () => {
    const ledger = monetization.getRevenueLedger();
    const rows = [['TxID', 'Date', 'App', 'Channel', 'Currency', 'Amount', 'Reference', 'Note']].concat(
      ledger.transactions.map((tx) => [tx.id, tx.timestamp, tx.appName, tx.channel, tx.currency, tx.amount, tx.reference, tx.note])
    );
    const csv = rows.map((r) => r.map((c) => `"${String(c || '').replace(/"/g, '""')}"`).join(',')).join('\n');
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
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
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

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

init();
