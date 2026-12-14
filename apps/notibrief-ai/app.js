import { createMonetizationEngine } from '../../shared/monetization-sdk.js';
import { initNativeShell, showNativeToast, renderBrandIconSvg, renderHeroGaugeSvg } from '../../shared/apple-pixel-ui.js';

const APP_CONFIG = {
  "slug": "notibrief-ai",
  "appId": "com.revenueapps.notibrief",
  "appName": "NotiBrief AI",
  "accentColor": "#3b82f6",
  "iconVariant": "notification",
  "rewardCredits": 1,
  "features": [
    "Custom B2B team routing & webhook forwarding",
    "Remove contextual partner cards",
    "Priority scheduled summary packs"
  ],
  "pricing": {
    "USD": {
      "monthly": 4.99,
      "annual": 29.99,
      "lifetime": 49.99
    },
    "INR": {
      "monthly": 149,
      "annual": 999,
      "lifetime": 1999
    }
  },
  "freeCoreArbitrage": {
    "competitorPriceLabel": "Rivals charge weekly subs for summaries",
    "freeForeverFeatures": [
      "Unlimited on-device Focus Briefings & spam filter",
      "Instant OTP/Payment extraction & CSV export"
    ],
    "competitorPriceRange": "$1.49 - $7.99 per item",
    "whatCompetitorsChargeFor": "Limiting daily AI summaries and VIP keyword filters behind weekly paywalls ($1.49 - $7.99 per item).",
    "whatWeGiveFreeForever": [
      "Unlimited on-device Focus Briefings & promo noise mute",
      "Instant OTP & payment amount extraction",
      "Local notification history vault & CSV export"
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
      "label": "Morning Mix (OTP + VIP + Spam)",
      "text": "[HDFC Bank] OTP 492817 for Rs 2,450 at Amazon Pay\n[WhatsApp - Priya Sen] Urgent: Need revised quote by 3 PM\n[MegaMall] 60% OFF Weekend Sale! Tap now\n[Slack - Dev] Production build #42 passed checks"
    },
    {
      "label": "Client & Payment Alerts",
      "text": "[WhatsApp - Sharma Clinic] Paid Rs 4,999 via GPay ref 612994\n[Unknown] Win a free iPhone today!\n[Gmail - US Client] Signed contract attached, schedule call Friday"
    }
  ],
  "actions": [
    {
      "id": "digest",
      "label": "⚡ Focus Briefing"
    },
    {
      "id": "vip_only",
      "label": "⭐ VIP & Client Actions"
    },
    {
      "id": "otp_finance",
      "label": "🔐 OTPs & Payments"
    },
    {
      "id": "mute_spam",
      "label": "🧹 Mute Promo Noise"
    }
  ]
};
const STORAGE_KEY = 'rev_app_data_' + APP_CONFIG.slug;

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

function loadAppData() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (parsed && Array.isArray(parsed.history)) return parsed;
  } catch {}
  return { runsTotal: 0, history: [] };
}

let appData = loadAppData();
let latestOutputText = '';
let latestActionLabel = 'Digest';

function saveAppData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
}

function classifyLines(raw) {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const otps = [], amounts = [], vip = [], spam = [], general = [];

  for (const line of lines) {
    const otpMatch = line.match(/\b(\d{4,8})\b/g);
    if (/\b(otp|code|pin|verification)\b/i.test(line) && otpMatch) otps.push(line + ' -> Code: ' + otpMatch[0]);
    if (/(?:rs\.?|inr|₹|\$|usd)\s*[\d,]+/i.test(line)) amounts.push(line);
    if (/\b(sale|off|promo|flash|win|free iphone|craving|discount|offer|ignore)\b/i.test(line)) spam.push(line);
    else if (/\b(urgent|client|invoice|quote|paid|contract|whatsapp|call|meeting|due)\b/i.test(line)) vip.push(line);
    else general.push(line);
  }
  return { lines, otps, amounts, vip, spam, general };
}

function runProcessor(actionId, rawText) {
  const { lines, otps, amounts, vip, spam, general } = classifyLines(rawText);
  if (!lines.length) return 'Paste text or load a sample batch first.';

  if (actionId === 'otp_finance') {
    return [
      '🔐 DETECTED OTPs & CODES (' + otps.length + '):',
      otps.length ? otps.map((x) => '• ' + x).join('\n') : '• None detected',
      '\n💰 PAYMENT SIGNALS (' + amounts.length + '):',
      amounts.length ? amounts.map((x) => '• ' + x).join('\n') : '• None detected'
    ].join('\n');
  }
  if (actionId === 'vip_only') {
    const unique = [...new Set([...vip, ...amounts])];
    return '⭐ VIP & CLIENT ACTIONS (' + unique.length + '):\n' +
      (unique.length ? unique.map((x, i) => (i + 1) + '. ' + x).join('\n') : 'No urgent items found.');
  }
  if (actionId === 'mute_spam') {
    const clean = lines.filter((l) => !spam.includes(l));
    return '🧹 CLEANED FEED (' + clean.length + ' kept, ' + spam.length + ' noise muted):\n' +
      clean.map((x) => '• ' + x).join('\n');
  }
  return [
    '⚡ FOCUS BRIEFING (' + lines.length + ' inputs, ' + spam.length + ' noise muted)',
    '',
    '1. Urgent / VIP (' + vip.length + '):',
    ...(vip.length ? vip.map((x) => '   • ' + x) : ['   • No urgent blockers']),
    '',
    '2. OTP & Payments (' + (otps.length + amounts.length) + '):',
    ...(otps.length || amounts.length ? [...new Set([...otps, ...amounts])].map((x) => '   • ' + x) : ['   • None']),
    '',
    '3. Updates (' + general.length + '):',
    ...(general.length ? general.map((x) => '   • ' + x) : ['   • None'])
  ].join('\n');
}

function renderStatus() {
  const st = monetization.getState();
  const pill = document.getElementById('pro-pill');
  pill.textContent = st.isPro ? 'PRO VIP' : 'GO PRO';
  pill.classList.toggle('is-pro', st.isPro);
  document.getElementById('quota-badge').textContent = st.isPro ? 'Commercial Pro' : Math.max(0, 1 - appData.runsTotal) + ' preview • Credits: ' + st.bonusCredits;
  document.getElementById('hero-gauge').innerHTML = renderHeroGaugeSvg({
    percent: st.isPro ? 100 : 35,
    label: st.isPro ? 'PRO' : '₹99+',
    accentColor: APP_CONFIG.accentColor
  });
  monetization.renderRevenuePulseStrip(document.getElementById('free-arbitrage-slot'));
  monetization.renderPartnerOfferCard(document.getElementById('partner-offer-slot'));
  monetization.renderNativeAdBanner(document.getElementById('native-ad-slot'));
}

function renderHistory() {
  const box = document.getElementById('history-list');
  if (!appData.history.length) {
    box.innerHTML = '<div style="font-size:12.5px;color:var(--ap-muted);">No saved items yet. Run a transform and tap Save.</div>';
    return;
  }
  box.innerHTML = appData.history.slice(0, 20).map((item) => {
    const safePreview = item.output.replace(/</g, '&lt;').slice(0, 200);
    return '<div class="ap-card" style="padding:11px;font-size:12px;">' +
      '<div style="display:flex;justify-content:space-between;color:var(--ap-muted);font-size:10.5px;margin-bottom:4px;">' +
      '<span>' + item.action + '</span><span>' + item.createdAt.slice(0, 16).replace('T', ' ') + '</span></div>' +
      '<div style="white-space:pre-wrap;">' + safePreview + '</div></div>';
  }).join('');
}

function init() {
  initNativeShell({ appId: APP_CONFIG.slug, accentColor: APP_CONFIG.accentColor });
  document.getElementById('brand-icon-host').innerHTML = renderBrandIconSvg(APP_CONFIG.iconVariant, APP_CONFIG.accentColor);

  const inputEl = document.getElementById('raw-input');
  const outputEl = document.getElementById('output-box');
  const sampleRow = document.getElementById('sample-row');
  const actionGrid = document.getElementById('action-grid');

  APP_CONFIG.sampleInputs.forEach((sample) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ap-chip';
    btn.textContent = sample.label;
    btn.addEventListener('click', () => { inputEl.value = sample.text; });
    sampleRow.appendChild(btn);
  });

  APP_CONFIG.actions.forEach((act) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ap-btn';
    btn.style.justifyContent = 'flex-start';
    btn.style.fontSize = '12px';
    btn.textContent = act.label;
    btn.addEventListener('click', () => {
      const gate = monetization.consumeActionOrPrompt(
        appData.runsTotal,
        1,
        '1 preview action included. Activate ' + APP_CONFIG.appName + ' Pro Pass (₹99+ via UPI or Card) for unlimited runs.'
      );
      if (!gate.allowed) return;
      if (gate.source === 'free_quota') {
        appData.runsTotal += 1;
        saveAppData();
      }
      latestActionLabel = act.label;
      latestOutputText = runProcessor(act.id, inputEl.value);
      outputEl.textContent = latestOutputText;
      renderStatus();
      showNativeToast('Processed locally on-device');
    });
    actionGrid.appendChild(btn);
  });

  document.getElementById('pro-pill').addEventListener('click', () => monetization.triggerPaywall());
  document.getElementById('boost-ad-btn').addEventListener('click', async () => {
    await monetization.watchRewardedAd(APP_CONFIG.rewardCredits);
    showNativeToast('+' + APP_CONFIG.rewardCredits + ' Boost Credits earned');
  });

  document.getElementById('copy-output-btn').addEventListener('click', async () => {
    if (!latestOutputText) return;
    await navigator.clipboard?.writeText(latestOutputText).catch(() => {});
    showNativeToast('Copied to clipboard');
  });

  document.getElementById('wa-share-btn').addEventListener('click', () => {
    if (!latestOutputText) return;
    window.open('https://wa.me/?text=' + encodeURIComponent(latestOutputText), '_blank', 'noopener');
  });

  document.getElementById('save-vault-btn').addEventListener('click', () => {
    if (!latestOutputText) return;
    appData.history.unshift({ id: Date.now(), action: latestActionLabel, output: latestOutputText, createdAt: new Date().toISOString() });
    appData.history = appData.history.slice(0, 50);
    saveAppData();
    renderHistory();
    showNativeToast('Saved to offline vault');
  });

  document.getElementById('export-csv-btn').addEventListener('click', () => {
    const rows = [['Date', 'Action', 'Output']].concat(appData.history.map((h) => [h.createdAt, h.action, h.output.replace(/\n/g, ' | ')]));
    const csv = rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = APP_CONFIG.slug + '-vault.csv';
    a.click();
    showNativeToast('Exported CSV');
  });

  monetization.onChange(renderStatus);
  renderStatus();
  renderHistory();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
