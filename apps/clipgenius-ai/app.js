import { createMonetizationEngine } from '../../shared/monetization-sdk.js';
import { initNativeShell, showNativeToast, renderBrandIconSvg, renderHeroGaugeSvg, escapeHtml } from '../../shared/apple-pixel-ui.js';

const STORAGE_KEY = 'rev_clipgenius_v1';

const monetization = createMonetizationEngine({
  appId: 'clipgenius-ai',
  appName: 'ClipGenius Pro',
  upiVpa: 'fourseasonsateliers@okaxis',
  trialDays: 3,
  rewardCredits: 1,
  maxDailyAdUnlocks: 2,
  freeCoreArbitrage: {
    competitorPriceLabel: 'Commercial Productivity Suite • ₹99 Pass / ₹899 yr',
    freeForeverFeatures: [
      '1 transform preview included -> Paid Pass unlocks all 8 transforms & snippet vault',
      'Instant 1-tap UPI & USD Checkout'
    ]
  },
  features: [
    'Unlimited 8-in-1 AI Text, UTM & Hinglish Transforms',
    'Unlimited Variable Reply Templates & 15m OTP Vault',
    'Zero sponsor cards & priority Cloud AI'
  ],
  pricing: {
    USD: { dayPass: 2.99, monthly: 3.99, annual: 24.99, lifetime: 39.99 },
    INR: { dayPass: 99, monthly: 149, annual: 899, lifetime: 1499 }
  }
});

const DEFAULT_SNIPPETS = [
  {
    id: 'snp-1',
    title: 'Quote Follow-up',
    body: 'Hi {name}, sharing the quote of {amount}. You can complete payment anytime via {link}. Thank you!'
  },
  {
    id: 'snp-2',
    title: 'Payment Confirmation',
    body: 'Received {amount} from {name}. Thank you! Your invoice receipt is attached.'
  },
  {
    id: 'snp-3',
    title: 'Quick Intro & Booking',
    body: 'Hi {name}, thanks for reaching out! Book a 15-min slot or review details here: {link}'
  }
];

function loadState() {
  const fallback = {
    transformsTotal: 0,
    geminiKey: '',
    snippets: DEFAULT_SNIPPETS,
    vault: []
  };
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!raw) return fallback;
    return { ...fallback, ...raw };
  } catch {
    return fallback;
  }
}

let state = loadState();
let latestOutput = '';

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function purgeExpiredClips() {
  const now = Date.now();
  state.vault = state.vault.filter((c) => !c.expiresAt || c.expiresAt > now);
  saveState();
}

function stripUtmParams(text) {
  return text.replace(/https?:\/\/[^\s]+/gi, (rawUrl) => {
    try {
      const u = new URL(rawUrl);
      const dropPrefixes = ['utm_', 'fbclid', 'gclid', 'mc_cid', 'mc_eid', 'igsh', 'si', 'ref_'];
      for (const key of [...u.searchParams.keys()]) {
        if (dropPrefixes.some((p) => key.toLowerCase().startsWith(p))) u.searchParams.delete(key);
      }
      return u.toString();
    } catch {
      return rawUrl;
    }
  });
}

function translateHinglish(text) {
  const replacements = [
    [/\bkal\b/gi, 'tomorrow'],
    [/\baaj\b/gi, 'today'],
    [/\bbaje tak\b/gi, 'PM'],
    [/\bbhej denge\b/gi, 'we will send'],
    [/\bfinal hai\b/gi, 'is confirmed'],
    [/\bkar do\b/gi, 'please complete'],
    [/\bkrdo\b/gi, 'please complete'],
    [/\bsir\b/gi, ''],
    [/\bbhai\b/gi, '']
  ];
  let clean = text;
  for (const [rx, rep] of replacements) clean = clean.replace(rx, rep);
  return `Polished Business Version:\n${clean.replace(/\s{2,}/g, ' ').trim()}`;
}

function formatJsonOrCsv(text) {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try { return JSON.stringify(JSON.parse(trimmed), null, 2); } catch {}
  }
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const csv = lines.map((l, idx) => `${idx + 1},"${l.replace(/"/g, '""')}"`).join('\n');
  return `Index,Line\n${csv}`;
}

async function runTransform(op, rawText) {
  const text = String(rawText || '').trim();
  if (!text) return 'Paste or load sample text first.';

  if (state.geminiKey && (op === 'email' || op === 'hinglish' || op === 'summary')) {
    try {
      const promptMap = {
        email: `Rewrite into a crisp professional business email:\n\n${text}`,
        hinglish: `Convert this Hinglish/casual note into clear professional business English:\n\n${text}`,
        summary: `Summarize into 3 crisp executive bullet points:\n\n${text}`
      };
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(state.geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: promptMap[op] }] }] })
        }
      );
      if (res.ok) {
        const data = await res.json();
        const aiText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (aiText) return aiText.trim();
      }
    } catch {}
  }

  switch (op) {
    case 'extract': {
      const phones = text.match(/(?:\+?\d[\d\s-]{8,14}\d)/g) || [];
      const emails = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
      const otps = text.match(/\b\d{4,8}\b/g) || [];
      const amounts = text.match(/(?:rs\.?|inr|₹|\$|usd)\s*[\d,]+(?:\.\d+)?/gi) || [];
      const urls = text.match(/https?:\/\/[^\s]+/gi) || [];
      return [
        `📞 Phones (${phones.length}): ${phones.join(', ') || 'None'}`,
        `✉️ Emails (${emails.length}): ${emails.join(', ') || 'None'}`,
        `🔐 Codes/OTPs: ${otps.filter((o) => o.length <= 6).join(', ') || 'None'}`,
        `💰 Amounts: ${amounts.join(', ') || 'None'}`,
        `🔗 Clean Links: ${urls.map((u) => stripUtmParams(u)).join('\n') || 'None'}`
      ].join('\n');
    }
    case 'summary': {
      const chunks = text.split(/[.!?\n]+/).map((s) => s.trim()).filter((s) => s.length > 4).slice(0, 3);
      return `⚡ Executive 3-Bullet Summary:\n` + chunks.map((c) => `• ${c}`).join('\n');
    }
    case 'whatsapp': {
      const clean = stripUtmParams(text).replace(/\s+/g, ' ').trim();
      return `Hi! Thank you for the update.\n\nRegarding: "${clean.slice(0, 140)}${clean.length > 140 ? '...' : ''}"\n\nI've noted the details and will share the next update shortly. Let me know if you need anything urgent!`;
    }
    case 'email':
      return `Subject: Quick Follow-Up & Next Steps\n\nHello,\n\nSharing a brief confirmation regarding our discussion:\n\n${stripUtmParams(text)}\n\nPlease let me know if any adjustments are needed.\n\nBest regards,\n[Your Name]`;
    case 'utm':
      return `🔗 Tracking-Free Clean Text:\n\n${stripUtmParams(text)}`;
    case 'checklist': {
      const parts = text.split(/(?:,|\band\b|\n|\.)+/i).map((s) => s.replace(/^meeting notes:\s*/i, '').trim()).filter((s) => s.length > 3);
      return `✅ Action Checklist:\n` + parts.map((p) => `[ ] ${p.charAt(0).toUpperCase() + p.slice(1)}`).join('\n');
    }
    case 'jsoncsv':
      return formatJsonOrCsv(text);
    case 'hinglish':
      return translateHinglish(stripUtmParams(text));
    default:
      return text;
  }
}

function renderStatus() {
  const st = monetization.getState();
  const proBtn = document.getElementById('pro-btn');
  const quotaEl = document.getElementById('quota-badge');
  const modeEl = document.getElementById('engine-mode-lbl');

  modeEl.textContent = state.geminiKey ? 'Gemini AI + Offline Ready' : 'High-Gloss Local Engine';
  proBtn.textContent = st.isPro ? 'PRO VIP' : 'GO PRO';
  proBtn.classList.toggle('is-pro', st.isPro);
  quotaEl.textContent = st.isPro ? 'Commercial Pro Active' : `${Math.max(0, 1 - state.transformsTotal)} preview left • Credits: ${st.bonusCredits}`;
  document.getElementById('hero-gauge').innerHTML = renderHeroGaugeSvg({
    percent: st.isPro ? 100 : 35,
    label: st.isPro ? 'PRO' : '₹99+',
    accentColor: '#6366f1'
  });

  monetization.renderRevenuePulseStrip(document.getElementById('free-arbitrage-slot'));
  monetization.renderPartnerOfferCard(document.getElementById('partner-offer-slot'));
  monetization.renderNativeAdBanner(document.getElementById('native-ad-slot'));
}

function fillSnippetSlots(body) {
  const name = document.getElementById('slot-name').value || 'Client';
  const amount = document.getElementById('slot-amount').value || '₹0';
  const link = document.getElementById('slot-link').value || '';
  return body.replace(/\{name\}/g, name).replace(/\{amount\}/g, amount).replace(/\{link\}/g, link);
}

function renderSnippetsAndVault() {
  purgeExpiredClips();
  const sList = document.getElementById('snippets-list');
  sList.innerHTML = state.snippets
    .map((s, idx) => {
      const filled = fillSnippetSlots(s.body);
      return `
        <div class="vault-item">
          <div class="vault-meta"><strong>${escapeHtml(s.title)}</strong><span>Slot-ready</span></div>
          <div style="margin-bottom:6px;">${escapeHtml(filled)}</div>
          <div class="mini-row">
            <button type="button" class="ap-btn ap-btn-mini ap-btn-primary" data-copy-snp="${idx}">Copy Filled</button>
            <button type="button" class="ap-btn ap-btn-mini" data-wa-snp="${idx}">WhatsApp</button>
          </div>
        </div>
      `;
    })
    .join('');

  sList.querySelectorAll('[data-copy-snp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const txt = fillSnippetSlots(state.snippets[Number(btn.dataset.copySnp)].body);
      navigator.clipboard?.writeText(txt).catch(() => {});
      showNativeToast('Copied filled snippet');
    });
  });
  sList.querySelectorAll('[data-wa-snp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const txt = fillSnippetSlots(state.snippets[Number(btn.dataset.waSnp)].body);
      window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noopener');
    });
  });

  const vList = document.getElementById('vault-list');
  if (!state.vault.length) {
    vList.innerHTML = '<div class="vault-item">No saved clips yet. Transform text and tap Save.</div>';
    return;
  }
  vList.innerHTML = state.vault
    .map((c, idx) => {
      const expTag = c.expiresAt
        ? `🔥 Auto-burns in ${Math.max(1, Math.round((c.expiresAt - Date.now()) / 60000))}m`
        : 'Permanent';
      return `
        <div class="vault-item">
          <div class="vault-meta"><span>${c.createdAt.slice(0, 16).replace('T', ' ')}</span><span>${expTag}</span></div>
          <div style="white-space:pre-wrap;margin-bottom:6px;">${c.text.replace(/</g, '&lt;').slice(0, 220)}</div>
          <button type="button" class="ap-btn ap-btn-mini" data-copy-vault="${idx}">Copy</button>
        </div>
      `;
    })
    .join('');

  vList.querySelectorAll('[data-copy-vault]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const txt = state.vault[Number(btn.dataset.copyVault)].text;
      navigator.clipboard?.writeText(txt).catch(() => {});
      showNativeToast('Copied vault item');
    });
  });
}

function init() {
  initNativeShell({
    appId: 'clipgenius-ai',
    accentColor: '#6366f1',
    accentInk: '#ffffff',
    onTabChange: (tab) => { if (tab === 'snippets') renderSnippetsAndVault(); }
  });
  document.getElementById('brand-icon-host').innerHTML = renderBrandIconSvg('clipboard', '#6366f1');

  const params = new URLSearchParams(window.location.search);
  const sharedText = [params.get('title'), params.get('text'), params.get('url')].filter(Boolean).join('\n');
  if (sharedText) document.getElementById('clip-input').value = sharedText;

  document.getElementById('gemini-key').value = state.geminiKey || '';

  document.querySelectorAll('[data-sample]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('clip-input').value = btn.getAttribute('data-sample');
    });
  });

  document.getElementById('paste-btn').addEventListener('click', async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        document.getElementById('clip-input').value = clip;
        showNativeToast('Pasted from clipboard');
      }
    } catch {
      showNativeToast('Paste directly into the box below', 'info');
    }
  });

  document.querySelectorAll('.t-btn[data-op]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const gate = monetization.consumeActionOrPrompt(
        state.transformsTotal,
        1,
        '1 preview transform included. Activate ClipGenius Pro (₹99 Day Pass or ₹899/yr) via UPI / Card to unlock unlimited transforms.'
      );
      if (!gate.allowed) return;
      if (gate.source === 'free_quota') {
        state.transformsTotal += 1;
        saveState();
      }
      const raw = document.getElementById('clip-input').value;
      latestOutput = await runTransform(btn.dataset.op, raw);
      document.getElementById('clip-output').textContent = latestOutput;
      showNativeToast('Transformed cleanly');
      renderStatus();
    });
  });

  document.getElementById('copy-out-btn').addEventListener('click', () => {
    if (!latestOutput) return;
    navigator.clipboard?.writeText(latestOutput).catch(() => {});
    showNativeToast('Copied transformed result');
  });

  document.getElementById('wa-out-btn').addEventListener('click', () => {
    if (!latestOutput) return;
    window.open(`https://wa.me/?text=${encodeURIComponent(latestOutput)}`, '_blank', 'noopener');
  });

  document.getElementById('save-clip-btn').addEventListener('click', () => {
    const content = latestOutput || document.getElementById('clip-input').value.trim();
    if (!content) return;
    const isSensitive = document.getElementById('burn-toggle').checked;
    state.vault.unshift({
      id: Date.now(),
      text: content,
      createdAt: new Date().toISOString(),
      expiresAt: isSensitive ? Date.now() + 15 * 60 * 1000 : null
    });
    state.vault = state.vault.slice(0, 60);
    saveState();
    renderSnippetsAndVault();
    showNativeToast(isSensitive ? 'Saved with 15-min auto-burn' : 'Saved to Clip Vault');
  });

  ['slot-name', 'slot-amount', 'slot-link'].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderSnippetsAndVault);
  });

  const addForm = document.getElementById('add-snp-form');
  document.getElementById('toggle-add-snp').addEventListener('click', () => {
    addForm.style.display = addForm.style.display === 'none' ? 'grid' : 'none';
  });
  document.getElementById('save-new-snp').addEventListener('click', () => {
    const title = document.getElementById('new-snp-title').value.trim();
    const body = document.getElementById('new-snp-body').value.trim();
    if (!title || !body) return showNativeToast('Enter both title and template text', 'warn');
    state.snippets.unshift({ id: `snp-${Date.now()}`, title, body });
    saveState();
    document.getElementById('new-snp-title').value = '';
    document.getElementById('new-snp-body').value = '';
    addForm.style.display = 'none';
    renderSnippetsAndVault();
    showNativeToast('Pinned new template');
  });

  document.getElementById('purge-expired-btn').addEventListener('click', () => {
    purgeExpiredClips();
    renderSnippetsAndVault();
    showNativeToast('Purged expired sensitive clips');
  });

  document.getElementById('save-ai-btn').addEventListener('click', () => {
    state.geminiKey = document.getElementById('gemini-key').value.trim();
    saveState();
    renderStatus();
    showNativeToast('Saved AI settings locally');
  });

  document.getElementById('boost-ad-btn').addEventListener('click', async () => {
    await monetization.watchRewardedAd(1);
    showNativeToast('+1 Action Credit added');
  });

  document.getElementById('restore-purchases-btn')?.addEventListener('click', async () => {
    const res = await monetization.restorePurchases();
    showNativeToast(res.message, res.ok ? 'success' : 'info');
  });

  document.getElementById('pro-btn').addEventListener('click', () => monetization.triggerPaywall());

  monetization.onChange(renderStatus);
  renderStatus();
  renderSnippetsAndVault();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

init();
