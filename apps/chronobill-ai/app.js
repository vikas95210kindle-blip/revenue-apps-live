import { createMonetizationEngine } from '../../shared/monetization-sdk.js';
import { renderScannableQrSvg } from '../../shared/qr-encoder.js';
import { initNativeShell, showNativeToast, animateMetric, renderBrandIconSvg, renderHeroGaugeSvg, escapeHtml } from '../../shared/apple-pixel-ui.js';

const STORAGE_KEY = 'rev_chronobill_v4';

const monetization = createMonetizationEngine({
  appId: 'chronobill-ai',
  appName: 'ChronoBill Pro',
  upiVpa: 'fourseasonsateliers@okaxis',
  trialDays: 3,
  rewardCredits: 1,
  maxDailyAdUnlocks: 2,
  features: [
    'Unlimited live freelance billable timers & client vaults',
    'Instant scannable UPI QR & WhatsApp timesheet invoices',
    'Accountant CSV exports & zero ads'
  ],
  pricing: {
    USD: { dayPass: 2.99, monthly: 4.99, annual: 29.99, lifetime: 49.99 },
    INR: { dayPass: 99, monthly: 149, annual: 999, lifetime: 1799 }
  }
});

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (parsed && Array.isArray(parsed.sessions)) return parsed;
  } catch {}
  return { sessions: [], elapsedSeconds: 0, running: false, startedAt: null };
}

let state = loadState();
let tickTimer = null;

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getCurrentSeconds() {
  if (!state.running || !state.startedAt) return state.elapsedSeconds;
  return state.elapsedSeconds + Math.max(0, Math.floor((Date.now() - state.startedAt) / 1000));
}

function formatHms(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = String(Math.floor(s / 3600)).padStart(2, '0');
  const mins = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const secs = String(s % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

function computeLiveBill() {
  const sec = getCurrentSeconds();
  const rate = Number(document.getElementById('hourly-rate').value || 0);
  const currency = document.getElementById('currency-select').value || '₹';
  const amount = Number(((sec / 3600) * rate).toFixed(2));
  return { sec, rate, currency, amount };
}

function updateClockUi() {
  const { sec, currency, amount } = computeLiveBill();
  document.getElementById('timer-display').textContent = formatHms(sec);
  document.getElementById('timer-live-earn').textContent = `${currency}${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} earned this session`;
  document.getElementById('bill-amt-pill').textContent = `${currency}${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

  const client = document.getElementById('client-name').value.trim() || 'Client';
  const billAmt = Math.max(amount, 1);
  const upiUrl = monetization.buildUpiUri(billAmt, `ChronoBill ${client}`);
  document.getElementById('upi-bill-link').href = upiUrl;

  const qrHost = document.getElementById('session-qr-box');
  if (qrHost.dataset.lastUri !== upiUrl) {
    qrHost.dataset.lastUri = upiUrl;
    try {
      qrHost.innerHTML = renderScannableQrSvg(upiUrl, { sizePx: 92, label: `UPI QR ${currency}${billAmt}` });
    } catch {}
  }

  const toggleBtn = document.getElementById('timer-toggle-btn');
  toggleBtn.textContent = state.running ? '⏸ Pause Timer' : '▶ Start Timer';
}

function renderStatus() {
  const st = monetization.getState();
  const pill = document.getElementById('pro-pill');
  pill.textContent = st.isPro ? 'PRO VIP' : 'UNLOCK PRO';
  pill.classList.toggle('is-pro', st.isPro);
  document.getElementById('quota-badge').textContent = st.isPro
    ? 'Commercial Pro'
    : `${Math.max(0, 1 - state.sessions.length)} preview • Credits: ${st.bonusCredits}`;

  const totalLogged = state.sessions.reduce((s, x) => s + Number(x.amount || 0), 0);
  document.getElementById('hero-billable-total').textContent = `₹${Math.round(totalLogged).toLocaleString('en-IN')} Billable Logged`;
  document.getElementById('hero-gauge').innerHTML = renderHeroGaugeSvg({
    percent: st.isPro ? 100 : Math.min(100, Math.max(25, state.sessions.length * 40)),
    label: st.isPro ? 'PRO' : 'LIVE',
    accentColor: '#10b981'
  });

  monetization.renderRevenuePulseStrip(document.getElementById('revenue-pulse-slot'));
  monetization.renderPartnerOfferCard(document.getElementById('partner-offer-slot'));
  monetization.renderNativeAdBanner(document.getElementById('native-ad-slot'));
}

function renderSessions() {
  document.getElementById('session-count').textContent = String(state.sessions.length);
  const totalHours = state.sessions.reduce((s, x) => s + x.seconds / 3600, 0);
  const unbilled = state.sessions.filter((x) => !x.paid).reduce((s, x) => s + x.amount, 0);
  const paid = state.sessions.filter((x) => x.paid).reduce((s, x) => s + x.amount, 0);

  document.getElementById('kpi-hours').textContent = `${totalHours.toFixed(1)}h`;
  animateMetric(document.getElementById('kpi-unbilled'), Math.round(unbilled), '₹');
  animateMetric(document.getElementById('kpi-paid'), Math.round(paid), '₹');

  const list = document.getElementById('sessions-list');
  if (!state.sessions.length) {
    list.innerHTML = '<div class="session-item" style="color:var(--ap-muted);font-size:12.5px;">No billable sessions logged yet. Start the timer or tap +30m and hit Log Session!</div>';
    return;
  }

  list.innerHTML = state.sessions
    .map(
      (s, idx) => `
    <div class="session-item">
      <div class="session-top">
        <span>${escapeHtml(s.client)}</span>
        <span style="color:${s.paid ? '#34d399' : '#fbbf24'};">${escapeHtml(s.currency)}${Number(s.amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
      </div>
      <div class="session-meta">
        ${escapeHtml(s.note)} &bull; ${formatHms(s.seconds)} @ ${escapeHtml(s.currency)}${s.rate}/hr &bull; <strong>${s.paid ? 'Paid' : 'Unbilled'}</strong>
      </div>
      <div class="session-actions">
        <button type="button" class="ap-btn ap-btn-mini ap-btn-primary" data-mark-paid="${idx}">${s.paid ? '✅ Paid' : '💰 Mark Paid'}</button>
        <button type="button" class="ap-btn ap-btn-mini" data-wa-sess="${idx}">💬 Bill Client</button>
        <button type="button" class="ap-btn ap-btn-mini" data-del-sess="${idx}">🗑️</button>
      </div>
    </div>`
    )
    .join('');

  list.querySelectorAll('[data-mark-paid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = state.sessions[Number(btn.dataset.markPaid)];
      if (!s || s.paid) return;
      s.paid = true;
      saveState();
      monetization.logCollectedRevenue({
        amount: s.amount,
        currency: s.currency === '$' ? 'USD' : 'INR',
        channel: 'chronobill_paid',
        reference: s.id,
        note: `${s.client} (${formatHms(s.seconds)})`
      });
      renderSessions();
      renderStatus();
      showNativeToast(`Collected ${s.currency}${s.amount} from ${s.client}!`);
    });
  });

  list.querySelectorAll('[data-wa-sess]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = state.sessions[Number(btn.dataset.waSess)];
      const payLink = monetization.buildUpiUri(s.amount, `ChronoBill ${s.client}`);
      const msg = `*Billable Timesheet — ${s.client}*\nTask: ${s.note}\nDuration: ${formatHms(s.seconds)} @ ${s.currency}${s.rate}/hr\n*Amount Due: ${s.currency}${s.amount}*\nPay via UPI: ${payLink}`;
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    });
  });

  list.querySelectorAll('[data-del-sess]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.sessions.splice(Number(btn.dataset.delSess), 1);
      saveState();
      renderSessions();
      renderStatus();
    });
  });
}

function init() {
  initNativeShell({ appId: 'chronobill-ai', accentColor: '#10b981' });
  document.getElementById('brand-icon-host').innerHTML = renderBrandIconSvg('timer', '#10b981');

  document.getElementById('timer-toggle-btn').addEventListener('click', () => {
    if (state.running) {
      state.elapsedSeconds = getCurrentSeconds();
      state.running = false;
      state.startedAt = null;
      showNativeToast('Timer paused', 'info');
    } else {
      state.running = true;
      state.startedAt = Date.now();
      showNativeToast('Live billable clock started');
    }
    saveState();
    updateClockUi();
  });

  document.getElementById('timer-reset-btn').addEventListener('click', () => {
    state.running = false;
    state.startedAt = null;
    state.elapsedSeconds = 0;
    saveState();
    updateClockUi();
    showNativeToast('Clock reset', 'info');
  });

  document.querySelectorAll('[data-add-mins]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const mins = Number(chip.dataset.addMins || 0);
      state.elapsedSeconds += mins * 60;
      saveState();
      updateClockUi();
      showNativeToast(`Added +${mins}m to active session`);
    });
  });

  document.getElementById('timer-log-btn').addEventListener('click', () => {
    const { sec, rate, currency, amount } = computeLiveBill();
    if (sec < 60) {
      showNativeToast('Track at least 1 min (or tap +30m) before logging', 'warn');
      return;
    }
    const gate = monetization.consumeActionOrPrompt(
      state.sessions.length,
      1,
      '1 billable session preview included. Activate ChronoBill Pro for unlimited sessions & Accountant CSV exports.'
    );
    if (!gate.allowed) return;

    state.sessions.unshift({
      id: `CB-${Date.now().toString().slice(-5)}`,
      client: document.getElementById('client-name').value.trim() || 'Client',
      note: document.getElementById('task-note').value.trim() || 'Consulting Work',
      seconds: sec,
      rate,
      currency,
      amount,
      paid: false,
      createdAt: new Date().toISOString()
    });
    state.running = false;
    state.startedAt = null;
    state.elapsedSeconds = 0;
    saveState();
    updateClockUi();
    renderSessions();
    renderStatus();
    showNativeToast(`Logged ${currency}${amount} billable session!`);
  });

  ['hourly-rate', 'currency-select', 'client-name'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateClockUi);
  });

  document.getElementById('wa-bill-btn').addEventListener('click', () => {
    const { sec, rate, currency, amount } = computeLiveBill();
    const client = document.getElementById('client-name').value.trim() || 'Client';
    const note = document.getElementById('task-note').value.trim() || 'Consulting';
    const payUrl = monetization.buildUpiUri(Math.max(amount, 1), `ChronoBill ${client}`);
    const msg = `*Billable Session — ${client}*\nWork: ${note}\nTime: ${formatHms(sec)} @ ${currency}${rate}/hr\n*Total: ${currency}${amount}*\nPay via UPI: ${payUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  });

  document.getElementById('export-csv-btn').addEventListener('click', () => {
    const rows = [['SessionID', 'Date', 'Client', 'Task', 'Seconds', 'Hours', 'Rate', 'Currency', 'Amount', 'Status']].concat(
      state.sessions.map((s) => [s.id, s.createdAt.slice(0, 10), s.client, s.note, s.seconds, (s.seconds / 3600).toFixed(2), s.rate, s.currency, s.amount, s.paid ? 'Paid' : 'Unbilled'])
    );
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'chronobill-timesheet.csv';
    a.click();
    showNativeToast('Exported Timesheet CSV');
  });

  document.getElementById('pro-pill').addEventListener('click', () => monetization.triggerPaywall());
  document.getElementById('open-pro-btn').addEventListener('click', () => monetization.triggerPaywall());
  document.getElementById('boost-ad-btn').addEventListener('click', async () => {
    await monetization.watchRewardedAd(1);
    showNativeToast('+1 Action Credit earned');
  });
  document.getElementById('restore-purchases-btn').addEventListener('click', async () => {
    const res = await monetization.restorePurchases();
    showNativeToast(res.message, res.ok ? 'success' : 'info');
  });

  monetization.onChange(renderStatus);
  tickTimer = setInterval(updateClockUi, 1000);
  updateClockUi();
  renderSessions();
  renderStatus();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

init();
