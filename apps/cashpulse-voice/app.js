import { createMonetizationEngine } from '../../shared/monetization-sdk.js';
import { initNativeShell, showNativeToast, animateMetric, renderBrandIconSvg, renderHeroGaugeSvg } from '../../shared/apple-pixel-ui.js';

const APP_CONFIG = {
  "slug": "cashpulse-voice",
  "appId": "com.revenueapps.cashpulse",
  "appName": "CashPulse Voice",
  "accentColor": "#10b981",
  "iconVariant": "cashpulse",
  "features": [
    "Multi-shop team books & branded PDF closing sheets",
    "Zero contextual partner offers",
    "Cloud team backup & reconciliation pack"
  ],
  "pricing": {
    "USD": {
      "monthly": 5.99,
      "annual": 34.99,
      "lifetime": 59.99
    },
    "INR": {
      "monthly": 149,
      "annual": 999,
      "lifetime": 1999
    }
  },
  "freeCoreArbitrage": {
    "competitorPriceLabel": "Expense apps charge $4.99–$99/yr for exports",
    "freeForeverFeatures": [
      "Unlimited voice/text daily income & expense cashbook",
      "Live net profit margin gauge & free Accountant CSV"
    ],
    "competitorPriceRange": "$1.00 - $30.00 per item",
    "whatCompetitorsChargeFor": "Paywalling multi-book cashbooks, voice expense entry, and CSV/PDF P&L exports ($1.00 - $30.00 per item).",
    "whatWeGiveFreeForever": [
      "Unlimited offline voice/text income & expense ledger",
      "Real-time net cashflow & profit margin dial",
      "Unlimited CSV/WhatsApp daily closing summaries"
    ],
    "alternateRevenueStreams": [
      "1. Opt-In 5s Rewarded Sponsor Boosts (AdMob/MAX) for optional cloud AI & theme packs",
      "2. Contextual Fintech / B2B Partner Bounties ($15–$80 CPA affiliate cards matched to niche)",
      "3. B2B Team & White-Label Studio Tier (custom logos, multi-staff sync, zero sponsor cards)",
      "4. Zero-Fee Founder Supporter Pass via direct UPI (upi://pay) & Stripe Web Checkout"
    ]
  },
  "sampleInputs": [
    {
      "label": "Shop Day (Sales + Expenses)",
      "text": "Sold 3 retainers 15000 rupees UPI, spent 1200 meta ads and 450 coffee meeting"
    },
    {
      "label": "USD Freelance Sprint",
      "text": "Received $950 landing page client payment, spent $45 hosting and $120 design assets"
    }
  ]
};
const STORAGE_KEY = 'rev_cashbook_v2_' + APP_CONFIG.slug;

const monetization = createMonetizationEngine({
  appId: APP_CONFIG.slug,
  appName: APP_CONFIG.appName,
  upiVpa: 'fourseasonsateliers@okaxis',
  trialDays: 3,
  maxDailyAdUnlocks: 2,
  features: APP_CONFIG.features,
  pricing: APP_CONFIG.pricing,
  freeCoreArbitrage: APP_CONFIG.freeCoreArbitrage,
  rewardCredits: 1
});

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (parsed && Array.isArray(parsed.entries)) return parsed;
  } catch {}
  return { entries: [], currency: '₹' };
}

let state = loadState();
function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function parseVoiceEntries(raw) {
  const text = String(raw || '').trim();
  if (!text) return [];
  const currency = text.includes('$') ? '$' : '₹';
  state.currency = currency;

  const segments = text.split(/,|\band\b|\n/i).map((s) => s.trim()).filter(Boolean);
  const parsed = [];
  for (const seg of segments) {
    const amtMatch = seg.match(/(?:[$₹]\s*(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s*(?:rupees|rs|inr|usd|dollars)?)/i);
    if (!amtMatch) continue;
    const rawNum = Number((amtMatch[1] || amtMatch[2]).replace(/,/g, ''));
    if (!rawNum) continue;
    const isOut = /\b(spent|paid|expense|petrol|coffee|ads|rent|travel|food|assets|hosting|buy|bought)\b/i.test(seg);
    parsed.push({
      id: 'cb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      type: isOut ? 'out' : 'in',
      amount: rawNum,
      currency,
      note: seg.replace(/\s+/g, ' ').slice(0, 72),
      createdAt: new Date().toISOString()
    });
  }
  return parsed;
}

function renderDashboard() {
  let cashIn = 0;
  let cashOut = 0;
  for (const e of state.entries) {
    if (e.type === 'in') cashIn += Number(e.amount || 0);
    else cashOut += Number(e.amount || 0);
  }
  const net = cashIn - cashOut;
  const marginPct = cashIn > 0 ? Math.max(0, Math.min(100, Math.round((net / cashIn) * 100))) : 100;

  animateMetric(document.getElementById('kpi-in'), cashIn, state.currency);
  animateMetric(document.getElementById('kpi-out'), cashOut, state.currency);
  animateMetric(document.getElementById('kpi-net'), net, state.currency);

  document.getElementById('hero-gauge').innerHTML = renderHeroGaugeSvg({
    percent: marginPct,
    label: marginPct + '%',
    accentColor: APP_CONFIG.accentColor
  });

  const list = document.getElementById('vault-list');
  if (!state.entries.length) {
    list.innerHTML = '<div class="ap-card" style="font-size:12.5px;color:var(--ap-muted);">No entries yet. Speak or load a sample batch in Workspace!</div>';
    return;
  }
  list.innerHTML = state.entries.slice(0, 40).map((e) => {
    const color = e.type === 'in' ? '#10b981' : '#f87171';
    const sign = e.type === 'in' ? '+' : '-';
    return '<div class="ap-card" style="padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px;">' +
      '<div><div style="font-size:13px;font-weight:700;">' + e.note.replace(/</g, '&lt;') + '</div>' +
      '<div style="font-size:11px;color:var(--ap-muted);">' + e.createdAt.slice(0, 16).replace('T', ' ') + '</div></div>' +
      '<strong style="font-size:14px;color:' + color + ';">' + sign + e.currency + Number(e.amount).toLocaleString('en-IN') + '</strong>' +
    '</div>';
  }).join('');
}

function renderStatus() {
  const st = monetization.getState();
  const proPill = document.getElementById('pro-pill');
  proPill.textContent = st.isPro ? 'PRO VIP' : 'GO PRO';
  proPill.classList.toggle('is-pro', st.isPro);
  monetization.renderRevenuePulseStrip(document.getElementById('free-arbitrage-slot'));
  monetization.renderPartnerOfferCard(document.getElementById('partner-offer-slot'));
  monetization.renderNativeAdBanner(document.getElementById('native-ad-slot'));
}

function init() {
  initNativeShell({ appId: APP_CONFIG.slug, accentColor: APP_CONFIG.accentColor });
  document.getElementById('brand-icon-host').innerHTML = renderBrandIconSvg(APP_CONFIG.iconVariant, APP_CONFIG.accentColor);

  const sampleHost = document.getElementById('sample-row');
  APP_CONFIG.sampleInputs.forEach((s) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ap-chip';
    btn.textContent = s.label;
    btn.addEventListener('click', () => {
      document.getElementById('raw-input').value = s.text;
    });
    sampleHost.appendChild(btn);
  });

  const micBtn = document.getElementById('mic-btn');
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  micBtn.addEventListener('click', () => {
    if (!SpeechRec) {
      showNativeToast('Type naturally or tap a sample chip below', 'info');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    micBtn.textContent = '🔴 Listening...';
    rec.onresult = (ev) => {
      document.getElementById('raw-input').value = ev.results[0][0].transcript;
      showNativeToast('Voice captured! Tap Log Entry');
    };
    rec.onend = () => { micBtn.textContent = '🎤 Voice Speak'; };
    rec.start();
  });

  document.getElementById('log-entry-btn').addEventListener('click', () => {
    const gate = monetization.consumeActionOrPrompt(
      state.entries.length,
      1,
      '1 preview entry included. Activate ' + APP_CONFIG.appName + ' Pro Pass (₹99+ via UPI or Card) for unlimited entries & CSV exports.'
    );
    if (!gate.allowed) return;
    const raw = document.getElementById('raw-input').value;
    const entries = parseVoiceEntries(raw);
    if (!entries.length) {
      showNativeToast('Include an amount like "1500" to log cashflow', 'warn');
      return;
    }
    state.entries.unshift(...entries);
    saveState();
    renderDashboard();
    renderStatus();
    showNativeToast('Logged ' + entries.length + ' items to Cashbook');
  });

  document.getElementById('export-csv-btn').addEventListener('click', () => {
    const gate = monetization.consumeActionOrPrompt(
      state.entries.length,
      1,
      'Activate Pro Pass to export unlimited Accountant CSV ledgers.'
    );
    if (!gate.allowed) return;
    const rows = [['Date', 'Type', 'Currency', 'Amount', 'Note']].concat(
      state.entries.map((e) => [e.createdAt, e.type, e.currency, e.amount, e.note])
    );
    const csv = rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = APP_CONFIG.slug + '-cashbook.csv';
    a.click();
    showNativeToast('Exported Accountant CSV');
  });

  document.getElementById('wa-share-btn').addEventListener('click', () => {
    const inSum = state.entries.filter((e) => e.type === 'in').reduce((s, e) => s + e.amount, 0);
    const outSum = state.entries.filter((e) => e.type === 'out').reduce((s, e) => s + e.amount, 0);
    const msg = '*' + APP_CONFIG.appName + ' Daily Closing*\nCash In: ' + state.currency + inSum + '\nExpense: ' + state.currency + outSum + '\nNet Margin: ' + state.currency + (inSum - outSum);
    window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener');
  });

  document.getElementById('boost-ad-btn').addEventListener('click', async () => {
    await monetization.watchRewardedAd(5);
    showNativeToast('+5 Studio Boost Credits added');
  });

  document.getElementById('pro-pill').addEventListener('click', () => {
    monetization.triggerPaywall();
  });

  monetization.onChange(renderStatus);
  renderDashboard();
  renderStatus();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
