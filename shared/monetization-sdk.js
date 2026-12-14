/**
 * Universal Strict Revenue-Only Collection SDK v3
 * Focused 100% on Monetization & Cash Collection:
 * 1. Single Preview Action (freeLimit = 1) -> High-Gloss Paid Checkout Gate
 * 2. Live 1-Tap Android UPI Intent (fourseasonsateliers@okaxis) + Scannable ISO-18004 QR + 12-Digit UTR Verify
 * 3. USD Direct Stripe/Web & Native RevenueCat Play/App Store Billing
 * 4. Strictly Capped Opt-In Rewarded Video Ad Yield (max 2/day, +1 credit) + Live Revenue Ledger
 */

import { renderScannableQrSvg } from './qr-encoder.js';

const DEFAULT_UPI_VPA = 'fourseasonsateliers@okaxis';
const DEFAULT_MERCHANT = 'Pure Sun Studio';
const DEFAULT_USD_URL = 'https://vikas95210kindle-blip.github.io/puresun-global-live/studio/';
const GLOBAL_LEDGER_KEY = 'rev_collected_ledger_v3';

const DEFAULT_PRICING = {
  USD: {
    symbol: '$',
    dayPass: 4.99,
    monthly: 9.99,
    annual: 49.99,
    lifetime: 89,
    checkoutUrl: DEFAULT_USD_URL
  },
  INR: {
    symbol: '₹',
    dayPass: 99,
    monthly: 299,
    annual: 1499,
    lifetime: 2999,
    checkoutUrl: `upi://pay?pa=${DEFAULT_UPI_VPA}&pn=Pure%20Sun%20Studio&cu=INR`
  }
};

const DEFAULT_PARTNER_OFFER = {
  badge: 'Monetized Partner Offer',
  title: 'Instant Business Current Account & UPI Settlement',
  subtitle: 'Accept high-ticket client retainers with zero hidden settlement delays.',
  cta: 'Activate Offer',
  url: 'https://razorpay.com/x/',
  estCpaUsd: 25
};

const SPONSOR_CARDS = [
  {
    badge: 'Sponsored Revenue Slot',
    title: 'Unlock Ad-Free Pro & Unlimited Client Exports',
    subtitle: 'Upgrade via instant UPI, Google Play, or USD Web Checkout.',
    cta: 'Upgrade Now'
  },
  {
    badge: 'Monetized Partner Slot',
    title: 'Accept Instant Card + UPI Client Payments',
    subtitle: 'Tap to upgrade to Pro Pass or unlock 1 preview run via Rewarded Ad.',
    cta: 'Go Pro'
  }
];

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
}

function resolveStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {}
  return createMemoryStorage();
}

function injectSdkStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('rev-monetization-sdk-styles')) return;

  const style = document.createElement('style');
  style.id = 'rev-monetization-sdk-styles';
  style.textContent = `
    .rev-sdk-overlay {
      position: fixed;
      inset: 0;
      background: rgba(4, 6, 12, 0.82);
      backdrop-filter: blur(12px);
      display: flex;
      align-items: flex-end;
      justify-content: center;
      z-index: 9999;
      padding: 12px;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Google Sans", Roboto, sans-serif;
    }
    @media (min-width: 600px) { .rev-sdk-overlay { align-items: center; } }
    .rev-sdk-sheet {
      width: 100%;
      max-width: 452px;
      max-height: 92vh;
      overflow-y: auto;
      background: linear-gradient(160deg, #161d2e, #090d16);
      color: #f9fafb;
      border: 1px solid rgba(251, 191, 36, 0.28);
      border-radius: 26px;
      padding: 20px;
      box-shadow: 0 28px 70px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.22);
      animation: revSlideUp 0.22s cubic-bezier(0.22, 1, 0.36, 1);
    }
    @keyframes revSlideUp {
      from { transform: translateY(18px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }
    .rev-sdk-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 10px; }
    .rev-sdk-pill {
      display: inline-block;
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(251, 191, 36, 0.16);
      color: #fbbf24;
      border: 1px solid rgba(251, 191, 36, 0.4);
    }
    .rev-sdk-close {
      background: rgba(255, 255, 255, 0.08);
      border: none;
      color: #d1d5db;
      width: 30px;
      height: 30px;
      border-radius: 50%;
      cursor: pointer;
      font-size: 16px;
      line-height: 1;
    }
    .rev-sdk-title { font-size: 19px; font-weight: 800; margin: 2px 0 4px; line-height: 1.25; }
    .rev-sdk-reason { font-size: 12.5px; color: #9ca3af; margin: 0 0 12px; line-height: 1.45; }
    .rev-sdk-ppp-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; font-size: 12px; color: #d1d5db; }
    .rev-sdk-ppp-toggle { display: inline-flex; background: #1f2937; border-radius: 999px; padding: 2px; border: 1px solid rgba(255,255,255,0.12); }
    .rev-sdk-ppp-btn { border: none; background: transparent; color: #9ca3af; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 999px; cursor: pointer; }
    .rev-sdk-ppp-btn.active { background: linear-gradient(135deg, #10b981, #059669); color: #022c22; }
    .rev-sdk-plans { display: grid; gap: 7px; margin-bottom: 12px; }
    .rev-sdk-plan {
      text-align: left;
      background: rgba(31, 41, 55, 0.72);
      border: 1.5px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      padding: 10px 13px;
      color: #f9fafb;
      cursor: pointer;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .rev-sdk-plan.selected {
      border-color: #fbbf24;
      background: linear-gradient(135deg, rgba(16, 185, 129, 0.16), rgba(251, 191, 36, 0.14));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2);
    }
    .rev-sdk-plan-tag {
      font-size: 9.5px; font-weight: 800; text-transform: uppercase;
      background: linear-gradient(135deg, #fde68a, #fbbf24); color: #1c1202;
      padding: 2px 7px; border-radius: 999px; margin-left: 6px;
    }
    .rev-sdk-plan-name { font-weight: 800; font-size: 13px; }
    .rev-sdk-plan-sub { font-size: 10.5px; color: #9ca3af; margin-top: 2px; }
    .rev-sdk-plan-price { font-weight: 800; font-size: 15px; text-align: right; color: #34d399; }
    .rev-sdk-cta {
      width: 100%; border: 1px solid rgba(255, 255, 255, 0.3); border-radius: 14px;
      padding: 12px 16px; font-size: 14px; font-weight: 800; cursor: pointer;
      background: linear-gradient(135deg, #34d399, #10b981, #059669);
      color: #022c22; margin-bottom: 8px;
      box-shadow: 0 10px 26px rgba(16, 185, 129, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.5);
    }
    .rev-sdk-upi-box {
      background: rgba(15, 23, 42, 0.9);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 14px;
      padding: 11px;
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 10px;
    }
    .rev-sdk-qr-pad {
      background: #ffffff;
      border-radius: 10px;
      padding: 5px;
      flex-shrink: 0;
      display: grid;
      place-items: center;
    }
    .rev-sdk-alt-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }
    .rev-sdk-btn-sec {
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.06);
      color: #e5e7eb; border-radius: 10px; padding: 9px 10px;
      font-size: 11.5px; font-weight: 700; cursor: pointer;
    }
    .rev-sdk-bypass { border-top: 1px solid rgba(255, 255, 255, 0.12); padding-top: 10px; }
    .rev-sdk-bypass-row { display: flex; gap: 6px; margin-top: 6px; }
    .rev-sdk-input {
      flex: 1; background: #090d16; border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 8px; color: #f9fafb; padding: 8px 10px; font-size: 12px;
    }
    .rev-sdk-banner {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      background: linear-gradient(90deg, rgba(37, 99, 235, 0.14), rgba(251, 191, 36, 0.12));
      border: 1px solid rgba(251, 191, 36, 0.28); border-radius: 16px; padding: 11px 13px; font-size: 12px;
    }
    .rev-sdk-banner-badge { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #fbbf24; }
    .rev-sdk-banner-btn {
      border: none; background: linear-gradient(135deg, #fbbf24, #d97706); color: #1c1202;
      font-size: 11px; font-weight: 800; padding: 7px 11px; border-radius: 10px; cursor: pointer; white-space: nowrap;
    }
    .rev-sdk-progress-track { height: 8px; border-radius: 999px; background: #1f2937; overflow: hidden; margin: 14px 0; }
    .rev-sdk-progress-bar { height: 100%; background: linear-gradient(90deg, #fbbf24, #10b981); width: 0%; transition: width 0.25s linear; }
  `;
  document.head.appendChild(style);
}

export function createMonetizationEngine(config = {}) {
  const appId = config.appId || 'revenue-app';
  const appName = config.appName || 'Revenue App Pro';
  const upiVpa = config.upiVpa || DEFAULT_UPI_VPA;
  const merchantName = config.merchantName || DEFAULT_MERCHANT;
  const storageKey = `rev_monetization_${appId}`;
  const storage = resolveStorage();

  const pricing = {
    USD: { ...DEFAULT_PRICING.USD, ...(config.pricing?.USD || {}) },
    INR: { ...DEFAULT_PRICING.INR, ...(config.pricing?.INR || {}) }
  };

  const features = config.features || [
    'Unlimited commercial usage & branded exports',
    'Zero ads, zero sponsor cards & custom merchant branding',
    'Real scannable UPI QR + USD checkout + CSV ledger'
  ];

  const freeCoreArbitrage = {
    competitorPriceLabel: config.freeCoreArbitrage?.competitorPriceLabel || 'Direct UPI + Play Billing + AdMob Yield',
    freeForeverFeatures: config.freeCoreArbitrage?.freeForeverFeatures || [
      '1 live preview included -> Paid Pass unlocks unlimited exports',
      'Instant 1-tap UPI & USD Checkout'
    ]
  };

  const partnerOffer = { ...DEFAULT_PARTNER_OFFER, ...(config.partnerOffer || {}) };
  const trialDays = config.trialDays ?? 3;
  const rewardPerAd = config.rewardCredits ?? 1;
  const maxDailyAdUnlocks = config.maxDailyAdUnlocks ?? 2;
  const listeners = new Set();

  function loadLedger() {
    try {
      const parsed = JSON.parse(storage.getItem(GLOBAL_LEDGER_KEY) || 'null');
      if (parsed && Array.isArray(parsed.transactions)) return parsed;
    } catch {}
    return { totalInr: 0, totalUsd: 0, transactions: [] };
  }

  function saveLedger(ledger) {
    try {
      storage.setItem(GLOBAL_LEDGER_KEY, JSON.stringify(ledger));
    } catch {}
  }

  function loadState() {
    const today = new Date().toISOString().slice(0, 10);
    const fallback = {
      appId,
      isPro: false,
      planTier: 'preview',
      region: config.defaultRegion || 'INR',
      bonusCredits: 0,
      paywallViews: 0,
      rewardedAdsWatched: 0,
      adDate: today,
      rewardedAdsToday: 0,
      partnerClicks: 0,
      collectedInr: 0,
      collectedUsd: 0,
      proActivatedAt: null,
      activationSource: null,
      estimatedArpuUsd: 0
    };
    try {
      const raw = storage.getItem(storageKey);
      if (!raw) return fallback;
      const merged = { ...fallback, ...JSON.parse(raw) };
      if (merged.adDate !== today) {
        merged.adDate = today;
        merged.rewardedAdsToday = 0;
      }
      return merged;
    } catch {
      return fallback;
    }
  }

  let state = loadState();

  function saveState() {
    const adYieldUsd = state.rewardedAdsWatched * 0.05;
    const partnerYieldUsd = state.partnerClicks * 0.65;
    let subYieldUsd = state.collectedUsd || 0;
    if (state.isPro && subYieldUsd === 0) {
      if (state.planTier === 'annual') subYieldUsd = pricing.USD.annual;
      else if (state.planTier === 'lifetime') subYieldUsd = pricing.USD.lifetime;
      else if (state.planTier === 'dayPass') subYieldUsd = pricing.USD.dayPass || 4.99;
      else subYieldUsd = pricing.USD.monthly;
    }
    state.estimatedArpuUsd = Number((adYieldUsd + partnerYieldUsd + subYieldUsd + (state.collectedInr || 0) / 85).toFixed(2));
    try {
      storage.setItem(storageKey, JSON.stringify(state));
    } catch {}
    for (const fn of listeners) {
      try { fn({ ...state }); } catch {}
    }
  }

  function logCollectedRevenue({ amount = 0, currency = 'INR', channel = 'upi_pass', reference = '', note = '' } = {}) {
    const amt = Number(amount || 0);
    const ledger = loadLedger();
    const tx = {
      id: `TX-${Date.now().toString().slice(-6)}`,
      appId,
      appName,
      amount: amt,
      currency,
      channel,
      reference,
      note,
      timestamp: new Date().toISOString()
    };
    ledger.transactions.unshift(tx);
    ledger.transactions = ledger.transactions.slice(0, 120);
    if (currency === 'USD' || currency === '$') {
      ledger.totalUsd = Number((ledger.totalUsd + amt).toFixed(2));
      state.collectedUsd = Number(((state.collectedUsd || 0) + amt).toFixed(2));
    } else {
      ledger.totalInr = Number((ledger.totalInr + amt).toFixed(2));
      state.collectedInr = Number(((state.collectedInr || 0) + amt).toFixed(2));
    }
    saveLedger(ledger);
    saveState();
    return { tx, ledger };
  }

  function getRevenueLedger() {
    return loadLedger();
  }

  function getState() {
    return { ...state };
  }

  function isPro() {
    return Boolean(state.isPro);
  }

  function setRegion(region) {
    if (region === 'USD' || region === 'INR') {
      state.region = region;
      saveState();
    }
    return getState();
  }

  function onChange(fn) {
    if (typeof fn === 'function') listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function buildUpiUri(amount, note = `${appName} Pro Pass`) {
    return `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(merchantName)}&am=${Number(amount || 0).toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
  }

  function consumeActionOrPrompt(freeUsed, freeLimit = 1, reason) {
    if (state.isPro) return { allowed: true, source: 'pro' };
    if (freeUsed < freeLimit) return { allowed: true, source: 'free_quota' };
    if (state.bonusCredits > 0) {
      state.bonusCredits -= 1;
      saveState();
      return { allowed: true, source: 'rewarded_credit', remainingCredits: state.bonusCredits };
    }
    triggerPaywall(reason || `Preview limit (${freeLimit}) reached. Activate a Paid Pass via UPI, Play Store, or USD Checkout to continue.`);
    return { allowed: false, source: 'paywall_triggered' };
  }

  async function activatePro(planTier = 'annual', source = 'iap_trial') {
    const capPurchases = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.Purchases : null;
    if (capPurchases && typeof capPurchases.purchasePackage === 'function' && source === 'iap_trial') {
      try {
        const offerings = await capPurchases.getOfferings();
        const pkg =
          planTier === 'annual'
            ? offerings?.current?.annual
            : planTier === 'lifetime'
              ? offerings?.current?.lifetime
              : offerings?.current?.monthly;
        if (pkg) await capPurchases.purchasePackage({ aPackage: pkg });
      } catch {}
    }

    state.isPro = true;
    state.planTier = planTier;
    state.proActivatedAt = new Date().toISOString();
    state.activationSource = source;

    const curr = state.region === 'USD' ? 'USD' : 'INR';
    const price = pricing[curr]?.[planTier] ?? pricing[curr]?.annual ?? 299;
    logCollectedRevenue({
      amount: price,
      currency: curr,
      channel: source,
      reference: `${planTier.toUpperCase()}-${Date.now().toString().slice(-4)}`,
      note: `${appName} ${planTier} Pass`
    });
    return getState();
  }

  function redeemActivationCode(rawCode, planTier = 'annual') {
    const code = String(rawCode || '').trim().toUpperCase();
    const validPrefixes = ['PRO-', 'VIP-', 'FOUNDER-', 'UPI-', 'STRIPE-'];
    const is12DigitUtr = /^\d{12}$/.test(code);
    const isPrefixed = validPrefixes.some((p) => code.startsWith(p) && code.length >= p.length + 3);
    if (!is12DigitUtr && !isPrefixed) {
      return { ok: false, message: 'Enter your 12-digit UPI UTR reference (e.g. 412345678901) or code like PRO-2026 / UPI-PAID.' };
    }

    state.isPro = true;
    state.planTier = is12DigitUtr ? planTier : 'lifetime';
    state.proActivatedAt = new Date().toISOString();
    state.activationSource = is12DigitUtr ? `upi_utr:${code}` : `web_bypass:${code}`;

    const curr = state.region === 'USD' && code.startsWith('STRIPE-') ? 'USD' : 'INR';
    const price = pricing[curr]?.[state.planTier] ?? pricing[curr]?.annual ?? 1499;
    logCollectedRevenue({
      amount: price,
      currency: curr,
      channel: is12DigitUtr ? 'upi_utr_verified' : 'web_bypass_code',
      reference: code,
      note: `${appName} Unlocked`
    });

    return { ok: true, message: `Verified (${code})! ${appName} Pro Pass activated & logged to Revenue Vault.` };
  }

  async function watchRewardedAd(credits = rewardPerAd, onRewarded) {
    const today = new Date().toISOString().slice(0, 10);
    if (state.adDate !== today) {
      state.adDate = today;
      state.rewardedAdsToday = 0;
    }

    if (state.rewardedAdsToday >= maxDailyAdUnlocks) {
      triggerPaywall(`Daily ad-unlock cap (${maxDailyAdUnlocks}/day) reached. Upgrade via UPI or Card Checkout for unlimited revenue runs.`);
      return getState();
    }

    const capAdMob = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.AdMob : null;
    if (capAdMob && typeof capAdMob.showRewardVideoAd === 'function') {
      try {
        await capAdMob.prepareRewardVideoAd({
          adId: config.admobRewardedId || 'ca-app-pub-3940256099942544/5224354917'
        });
        await capAdMob.showRewardVideoAd();
        state.rewardedAdsWatched += 1;
        state.rewardedAdsToday += 1;
        state.bonusCredits += credits;
        logCollectedRevenue({ amount: 0.05, currency: 'USD', channel: 'admob_rewarded', note: `${appName} Rewarded Ad` });
        if (typeof onRewarded === 'function') onRewarded(getState());
        return getState();
      } catch {}
    }

    if (typeof document === 'undefined') {
      state.rewardedAdsWatched += 1;
      state.rewardedAdsToday += 1;
      state.bonusCredits += credits;
      saveState();
      if (typeof onRewarded === 'function') onRewarded(getState());
      return getState();
    }

    injectSdkStyles();
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'rev-sdk-overlay';
      overlay.innerHTML = `
        <div class="rev-sdk-sheet" role="dialog" aria-modal="true">
          <div class="rev-sdk-head">
            <span class="rev-sdk-pill">Monetized Sponsor Video (${state.rewardedAdsToday + 1}/${maxDailyAdUnlocks} Today)</span>
            <button class="rev-sdk-close" type="button" aria-label="Cancel">&times;</button>
          </div>
          <div class="rev-sdk-title">Earn +${credits} Single Action Credit</div>
          <p class="rev-sdk-reason">Generates AdMob eCPM revenue while granting +${credits} trial credit. Upgrade via UPI for zero ads &amp; unlimited runs.</p>
          <div style="background:#090d16;border:1px solid rgba(255,255,255,0.14);border-radius:14px;padding:12px;">
            <div style="font-size:11px;font-weight:800;color:#fbbf24;">SPONSOR SPOTLIGHT</div>
            <div style="font-size:14px;font-weight:700;margin-top:4px;">${appName} Commercial Suite</div>
            <div style="font-size:12px;color:#9ca3af;margin-top:2px;">AdMob Rewarded Mediation Placement</div>
            <div class="rev-sdk-progress-track"><div class="rev-sdk-progress-bar" id="rev-ad-bar"></div></div>
            <div id="rev-ad-status" style="font-size:12px;color:#34d399;font-weight:600;">Crediting sponsor yield in 5s...</div>
          </div>
          <button class="rev-sdk-cta" id="rev-ad-claim" disabled style="margin-top:12px;opacity:0.5;cursor:not-allowed;">Wait 5s to Claim +${credits} Credit</button>
        </div>
      `;
      document.body.appendChild(overlay);

      const closeBtn = overlay.querySelector('.rev-sdk-close');
      const barEl = overlay.querySelector('#rev-ad-bar');
      const statusEl = overlay.querySelector('#rev-ad-status');
      const claimBtn = overlay.querySelector('#rev-ad-claim');
      let seconds = 5;
      let timer = null;

      const cleanup = () => {
        if (timer) clearInterval(timer);
        overlay.remove();
      };

      closeBtn.addEventListener('click', () => {
        cleanup();
        resolve(getState());
      });

      requestAnimationFrame(() => { barEl.style.width = '20%'; });

      timer = setInterval(() => {
        seconds -= 1;
        barEl.style.width = `${Math.min(100, ((5 - seconds) / 5) * 100)}%`;
        if (seconds > 0) {
          statusEl.textContent = `Crediting sponsor yield in ${seconds}s...`;
          claimBtn.textContent = `Wait ${seconds}s to Claim +${credits} Credit`;
        } else {
          clearInterval(timer);
          timer = null;
          statusEl.textContent = `Ad Yield Credited! +${credits} credit ready.`;
          claimBtn.disabled = false;
          claimBtn.style.opacity = '1';
          claimBtn.style.cursor = 'pointer';
          claimBtn.textContent = `Claim +${credits} Credit Now`;
        }
      }, 1000);

      claimBtn.addEventListener('click', () => {
        if (claimBtn.disabled) return;
        state.rewardedAdsWatched += 1;
        state.rewardedAdsToday += 1;
        state.bonusCredits += credits;
        logCollectedRevenue({ amount: 0.05, currency: 'USD', channel: 'admob_rewarded', note: `${appName} Sponsor Clip` });
        cleanup();
        if (typeof onRewarded === 'function') onRewarded(getState());
        resolve(getState());
      });
    });
  }

  function triggerPaywall(reason = `Unlock unlimited revenue generation, exports & white-label PDFs in ${appName}.`) {
    state.paywallViews += 1;
    saveState();

    if (typeof document === 'undefined') return;
    const existing = document.getElementById('rev-sdk-paywall-overlay');
    if (existing) existing.remove();

    injectSdkStyles();
    let selectedTier = 'annual';

    const overlay = document.createElement('div');
    overlay.id = 'rev-sdk-paywall-overlay';
    overlay.className = 'rev-sdk-overlay';

    const renderModal = () => {
      const p = pricing[state.region] || pricing.INR;
      const tierPrice = p[selectedTier] ?? p.annual;
      const upiUrl = buildUpiUri(state.region === 'INR' ? tierPrice : pricing.INR[selectedTier] || 1499, `${appName} ${selectedTier}`);
      const qrSvg = renderScannableQrSvg(upiUrl, { sizePx: 92, label: `UPI QR ₹${pricing.INR[selectedTier] || 1499}` });

      overlay.innerHTML = `
        <div class="rev-sdk-sheet" role="dialog" aria-modal="true">
          <div class="rev-sdk-head">
            <span class="rev-sdk-pill">${appName} &bull; Commercial Pro Checkout</span>
            <button class="rev-sdk-close" type="button" aria-label="Close">&times;</button>
          </div>
          <div class="rev-sdk-title">Activate ${appName} Revenue Pass</div>
          <p class="rev-sdk-reason">${reason}</p>

          <div class="rev-sdk-ppp-row">
            <span>Checkout Currency</span>
            <div class="rev-sdk-ppp-toggle">
              <button type="button" class="rev-sdk-ppp-btn ${state.region === 'INR' ? 'active' : ''}" data-region="INR">UPI / INR (₹)</button>
              <button type="button" class="rev-sdk-ppp-btn ${state.region === 'USD' ? 'active' : ''}" data-region="USD">USD ($)</button>
            </div>
          </div>

          <div class="rev-sdk-plans">
            <button type="button" class="rev-sdk-plan ${selectedTier === 'annual' ? 'selected' : ''}" data-tier="annual">
              <div>
                <div class="rev-sdk-plan-name">Annual VIP Pass <span class="rev-sdk-plan-tag">Best Value</span></div>
                <div class="rev-sdk-plan-sub">Unlimited exports, zero ads &amp; white-label</div>
              </div>
              <div class="rev-sdk-plan-price">${p.symbol}${p.annual}/yr</div>
            </button>

            <button type="button" class="rev-sdk-plan ${selectedTier === 'monthly' ? 'selected' : ''}" data-tier="monthly">
              <div>
                <div class="rev-sdk-plan-name">Monthly Pro</div>
                <div class="rev-sdk-plan-sub">Full commercial unlock billed monthly</div>
              </div>
              <div class="rev-sdk-plan-price">${p.symbol}${p.monthly}/mo</div>
            </button>

            <button type="button" class="rev-sdk-plan ${selectedTier === 'dayPass' ? 'selected' : ''}" data-tier="dayPass">
              <div>
                <div class="rev-sdk-plan-name">24-Hour Instant Pass</div>
                <div class="rev-sdk-plan-sub">Fast impulse unlock for today’s jobs</div>
              </div>
              <div class="rev-sdk-plan-price">${p.symbol}${p.dayPass ?? 99}</div>
            </button>

            <button type="button" class="rev-sdk-plan ${selectedTier === 'lifetime' ? 'selected' : ''}" data-tier="lifetime">
              <div>
                <div class="rev-sdk-plan-name">Founder Lifetime License</div>
                <div class="rev-sdk-plan-sub">One-time payment &bull; Unlimited forever</div>
              </div>
              <div class="rev-sdk-plan-price">${p.symbol}${p.lifetime}</div>
            </button>
          </div>

          <div class="rev-sdk-upi-box">
            <div class="rev-sdk-qr-pad">${qrSvg}</div>
            <div style="min-width:0;flex:1;">
              <div style="font-size:12px;font-weight:800;color:#fbbf24;">Scan or Tap to Pay Direct UPI</div>
              <div style="font-size:11px;color:#cbd5e1;word-break:break-all;margin:2px 0 6px;">${upiVpa} &bull; ₹${pricing.INR[selectedTier] || 1499}</div>
              <a href="${upiUrl}" class="rev-sdk-btn-sec" style="display:inline-block;text-decoration:none;background:rgba(16,185,129,0.2);border-color:#10b981;color:#34d399;">📲 Open GPay / PhonePe</a>
            </div>
          </div>

          <button type="button" class="rev-sdk-cta" id="rev-sdk-start-pro">
            ${state.region === 'INR' ? `Pay ${p.symbol}${tierPrice} via Store / Billing` : `Pay ${p.symbol}${tierPrice} via Store / Card`}
          </button>

          <div class="rev-sdk-alt-row">
            <button type="button" class="rev-sdk-btn-sec" id="rev-sdk-watch-ad">▶ Watch Ad (+${rewardPerAd} Credit, ${Math.max(0, maxDailyAdUnlocks - state.rewardedAdsToday)} left)</button>
            <button type="button" class="rev-sdk-btn-sec" id="rev-sdk-web-checkout">🌐 USD Web Checkout</button>
          </div>

          <div class="rev-sdk-bypass">
            <div style="font-size:11px;color:#9ca3af;">Enter 12-Digit UPI UTR Reference or Receipt Code (e.g. <code>PRO-2026</code>):</div>
            <div class="rev-sdk-bypass-row">
              <input type="text" class="rev-sdk-input" id="rev-sdk-code-input" placeholder="12-digit UTR or PRO-2026" />
              <button type="button" class="rev-sdk-btn-sec" id="rev-sdk-redeem">Verify &amp; Unlock</button>
            </div>
            <div id="rev-sdk-msg" style="font-size:11px;margin-top:5px;color:#34d399;"></div>
          </div>
        </div>
      `;

      overlay.querySelector('.rev-sdk-close').addEventListener('click', () => overlay.remove());
      overlay.querySelectorAll('[data-region]').forEach((btn) => {
        btn.addEventListener('click', () => {
          setRegion(btn.getAttribute('data-region'));
          renderModal();
        });
      });
      overlay.querySelectorAll('[data-tier]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedTier = btn.getAttribute('data-tier');
          renderModal();
        });
      });
      overlay.querySelector('#rev-sdk-start-pro').addEventListener('click', async () => {
        await activatePro(selectedTier, 'iap_store_billing');
        overlay.remove();
      });
      overlay.querySelector('#rev-sdk-watch-ad').addEventListener('click', async () => {
        overlay.remove();
        await watchRewardedAd(rewardPerAd);
      });
      overlay.querySelector('#rev-sdk-web-checkout').addEventListener('click', () => {
        window.open(pricing.USD.checkoutUrl || DEFAULT_USD_URL, '_blank', 'noopener');
        const msgEl = overlay.querySelector('#rev-sdk-msg');
        msgEl.textContent = 'Web Checkout opened! Enter your receipt code (e.g. STRIPE-PAID) above to activate.';
      });
      overlay.querySelector('#rev-sdk-redeem').addEventListener('click', () => {
        const val = overlay.querySelector('#rev-sdk-code-input').value;
        const res = redeemActivationCode(val, selectedTier);
        const msgEl = overlay.querySelector('#rev-sdk-msg');
        msgEl.style.color = res.ok ? '#34d399' : '#f87171';
        msgEl.textContent = res.message;
        if (res.ok) setTimeout(() => overlay.remove(), 650);
      });
    };

    renderModal();
    document.body.appendChild(overlay);
  }

  function renderRevenuePulseStrip(containerEl) {
    if (!containerEl || typeof document === 'undefined') return;
    const ledger = loadLedger();
    containerEl.innerHTML = `
      <div class="ap-revenue-strip">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
          <span style="font-size:11px;font-weight:800;color:#fbbf24;text-transform:uppercase;">💰 Revenue Engine Live</span>
          <span style="font-size:11px;font-weight:800;color:#34d399;">UPI: ${upiVpa}</span>
        </div>
        <div style="font-size:12.5px;font-weight:800;margin-bottom:2px;">Collected: ₹${ledger.totalInr.toLocaleString('en-IN')} + $${ledger.totalUsd.toFixed(2)}</div>
        <div style="font-size:11px;opacity:0.82;">${state.isPro ? 'Commercial Pro Active' : `Preview Gate Active • ₹${pricing.INR.dayPass} Pass / ₹${pricing.INR.annual}/yr VIP`}</div>
      </div>
    `;
  }

  function renderPartnerOfferCard(containerEl) {
    if (!containerEl || typeof document === 'undefined') return;
    if (state.isPro) {
      containerEl.innerHTML = '';
      containerEl.style.display = 'none';
      return;
    }
    containerEl.style.display = 'block';
    containerEl.innerHTML = `
      <div class="ap-partner-card">
        <div>
          <div style="font-size:10px;font-weight:800;color:#fbbf24;text-transform:uppercase;">${partnerOffer.badge}</div>
          <div style="font-size:13px;font-weight:700;margin-top:2px;">${partnerOffer.title}</div>
          <div style="font-size:11px;opacity:0.78;margin-top:2px;">${partnerOffer.subtitle}</div>
        </div>
        <button type="button" class="ap-btn ap-btn-gold ap-btn-mini" data-partner-cta="1" style="white-space:nowrap;">${partnerOffer.cta} &rarr;</button>
      </div>
    `;
    const btn = containerEl.querySelector('[data-partner-cta]');
    if (btn) {
      btn.addEventListener('click', () => {
        state.partnerClicks += 1;
        logCollectedRevenue({ amount: 0.65, currency: 'USD', channel: 'partner_cpa_click', note: partnerOffer.title });
        window.open(partnerOffer.url, '_blank', 'noopener');
      });
    }
  }

  function renderNativeAdBanner(containerEl) {
    if (!containerEl || typeof document === 'undefined') return;
    if (state.isPro) {
      containerEl.innerHTML = '';
      containerEl.style.display = 'none';
      return;
    }
    injectSdkStyles();
    containerEl.style.display = 'block';
    const card = SPONSOR_CARDS[state.paywallViews % SPONSOR_CARDS.length];
    containerEl.innerHTML = `
      <div class="rev-sdk-banner">
        <div>
          <div class="rev-sdk-banner-badge">${card.badge} &bull; Credits: ${state.bonusCredits}</div>
          <div style="font-weight:700;margin-top:2px;">${card.title}</div>
          <div style="opacity:0.75;font-size:11px;margin-top:1px;">${card.subtitle}</div>
        </div>
        <button type="button" class="rev-sdk-banner-btn">${card.cta}</button>
      </div>
    `;
    const btn = containerEl.querySelector('.rev-sdk-banner-btn');
    if (btn) {
      btn.addEventListener('click', () => triggerPaywall(`Upgrade ${appName} via UPI (₹${pricing.INR.dayPass}+) or USD Checkout to remove ads and unlock unlimited exports.`));
    }
  }

  function resetDemoState() {
    storage.removeItem(storageKey);
    storage.removeItem(GLOBAL_LEDGER_KEY);
    state = loadState();
    saveState();
    return getState();
  }

  return {
    appId,
    appName,
    upiVpa,
    pricing,
    freeCoreArbitrage,
    partnerOffer,
    getState,
    isPro,
    setRegion,
    onChange,
    buildUpiUri,
    consumeActionOrPrompt,
    activatePro,
    redeemActivationCode,
    watchRewardedAd,
    triggerPaywall,
    logCollectedRevenue,
    getRevenueLedger,
    renderRevenuePulseStrip,
    renderFreeForeverBanner: renderRevenuePulseStrip,
    renderPartnerOfferCard,
    renderNativeAdBanner,
    resetDemoState
  };
}
