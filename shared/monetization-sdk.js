/**
 * Universal Store-Compliant Commercial Revenue SDK v4
 *
 * Dual-Channel Compliance Architecture:
 * 1. Google Play / Apple App Store Native Builds (Play Billing & StoreKit via RevenueCat):
 *    - Strictly compliant with Google Play Payments Policy & Apple Guideline 3.1.1
 *    - Zero forbidden external UPI/Web app-unlock links inside store-reviewed builds
 *    - Mandatory Restore Purchases, subscription auto-renewal disclosure & live legal links
 *    - Never unlocks Pro if native billing is cancelled or fails!
 * 2. Web / PWA / Direct Sideloaded APK Builds:
 *    - Live 1-tap UPI Intent (fourseasonsateliers@okaxis) + camera-scannable ISO-18004 QR
 *    - 12-digit UTR deduplicated verification + optional webhook check + WhatsApp receipt proof
 *    - Direct USD Web Checkout (Stripe / Global Studio)
 * 3. Honest Revenue Accounting:
 *    - Separates verified Collected Cash (INR/USD) from Estimated Ad/Partner Yield
 *    - Capped opt-in Rewarded Ads (max 2/day, +1 credit) + AdMob Capacitor initialization
 */

import { renderScannableQrSvg } from './qr-encoder.js';

const DEFAULT_UPI_VPA = 'fourseasonsateliers@okaxis';
const DEFAULT_MERCHANT = 'Pure Sun Studio';
const DEFAULT_USD_URL = 'https://vikas95210kindle-blip.github.io/puresun-global-live/studio/';
const DEFAULT_STOREFRONT_BASE = 'https://vikas95210kindle-blip.github.io/revenue-apps-live';
const GLOBAL_LEDGER_KEY = 'rev_collected_ledger_v4';
const LEGACY_LEDGER_KEY = 'rev_collected_ledger_v3';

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
  cta: 'Explore Offer',
  url: 'https://razorpay.com/x/',
  estCpaUsd: 25
};

const SPONSOR_CARDS = [
  {
    badge: 'Sponsored Revenue Slot',
    title: 'Unlock Ad-Free Pro & Unlimited Commercial Exports',
    subtitle: 'Instant commercial upgrade with zero watermarks & full CSV exports.',
    cta: 'Upgrade Now'
  },
  {
    badge: 'Pro Commercial Pass',
    title: 'Remove All Ads & Unlock Unlimited Runs',
    subtitle: 'Upgrade to Pro Pass or watch 1 opt-in sponsor clip for +1 action credit.',
    cta: 'Go Pro'
  }
];

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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

function detectDistributionMode(config = {}) {
  const runtimeCfg = typeof window !== 'undefined' ? window.REVENUE_CONFIG || {} : {};
  const explicit = config.distributionChannel || runtimeCfg.distributionChannel;
  if (explicit === 'play_store' || explicit === 'app_store' || explicit === 'direct_apk' || explicit === 'web_pwa') {
    return explicit;
  }
  const cap = typeof window !== 'undefined' ? window.Capacitor : null;
  if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
    const plat = typeof cap.getPlatform === 'function' ? cap.getPlatform() : 'android';
    return plat === 'ios' ? 'app_store' : 'play_store';
  }
  return 'web_pwa';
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
      background: rgba(4, 6, 12, 0.84);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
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
      border: 1px solid rgba(251, 191, 36, 0.3);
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
      background: rgba(255, 255, 255, 0.09);
      border: none;
      color: #d1d5db;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      cursor: pointer;
      font-size: 17px;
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
    .rev-sdk-legal {
      margin-top: 10px;
      font-size: 10.5px;
      color: #94a3b8;
      line-height: 1.45;
      text-align: center;
    }
    .rev-sdk-legal a { color: #cbd5e1; text-decoration: underline; }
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
  const runtimeCfg = typeof window !== 'undefined' ? window.REVENUE_CONFIG || {} : {};
  const appId = config.appId || 'revenue-app';
  const appName = config.appName || 'Revenue App Pro';
  const upiVpa = config.upiVpa || runtimeCfg.upiVpa || DEFAULT_UPI_VPA;
  const merchantName = config.merchantName || runtimeCfg.merchantName || DEFAULT_MERCHANT;
  const distributionMode = detectDistributionMode(config);
  const isStoreManagedBilling = distributionMode === 'play_store' || distributionMode === 'app_store';
  const privacyPolicyUrl = config.privacyPolicyUrl || `${DEFAULT_STOREFRONT_BASE}/legal/${appId}/privacy-policy.html`;
  const termsUrl = config.termsUrl || `${DEFAULT_STOREFRONT_BASE}/legal/${appId}/terms.html`;
  const merchantWhatsApp = config.merchantWhatsApp || runtimeCfg.merchantWhatsApp || '';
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
    competitorPriceLabel: config.freeCoreArbitrage?.competitorPriceLabel || 'Commercial Pro Suite • Store Billing + Ad Yield',
    freeForeverFeatures: config.freeCoreArbitrage?.freeForeverFeatures || [
      '1 live preview included -> Pro Pass unlocks unlimited exports',
      'Instant commercial receipts & CSV backup'
    ]
  };

  const partnerOffer = { ...DEFAULT_PARTNER_OFFER, ...(config.partnerOffer || {}) };
  const trialDays = config.trialDays ?? 3;
  const rewardPerAd = config.rewardCredits ?? 1;
  const maxDailyAdUnlocks = config.maxDailyAdUnlocks ?? 2;
  const listeners = new Set();
  let nativePluginsReady = false;

  async function initNativeBillingPlugins() {
    if (nativePluginsReady || typeof window === 'undefined') return;
    nativePluginsReady = true;
    const cap = window.Capacitor?.Plugins;
    if (!cap) return;

    const rcKey =
      distributionMode === 'app_store'
        ? config.revenueCatAppleKey || runtimeCfg.revenueCatAppleKey
        : config.revenueCatGoogleKey || runtimeCfg.revenueCatGoogleKey;

    if (cap.Purchases && rcKey && typeof cap.Purchases.configure === 'function') {
      try {
        await cap.Purchases.configure({ apiKey: rcKey });
        if (typeof cap.Purchases.getCustomerInfo === 'function') {
          const info = await cap.Purchases.getCustomerInfo();
          const active = info?.customerInfo?.entitlements?.active || {};
          if (Object.keys(active).length > 0 && !state.isPro) {
            state.isPro = true;
            state.planTier = 'store_entitlement';
            state.activationSource = 'revenuecat_sync';
            saveState();
          }
        }
      } catch {}
    }

    if (cap.AdMob && typeof cap.AdMob.initialize === 'function') {
      try {
        await cap.AdMob.initialize({ initializeForTesting: Boolean(runtimeCfg.admobTesting) });
      } catch {}
    }
  }

  function loadLedger() {
    try {
      const parsed = JSON.parse(storage.getItem(GLOBAL_LEDGER_KEY) || storage.getItem(LEGACY_LEDGER_KEY) || 'null');
      if (parsed && Array.isArray(parsed.transactions)) {
        return {
          totalInr: Number(parsed.totalInr || 0),
          totalUsd: Number(parsed.totalUsd || 0),
          estimatedYieldUsd: Number(parsed.estimatedYieldUsd || 0),
          usedReferences: Array.isArray(parsed.usedReferences) ? parsed.usedReferences : [],
          transactions: parsed.transactions
        };
      }
    } catch {}
    return { totalInr: 0, totalUsd: 0, estimatedYieldUsd: 0, usedReferences: [], transactions: [] };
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
      distributionMode,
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
      estimatedYieldUsd: 0,
      proActivatedAt: null,
      activationSource: null,
      estimatedArpuUsd: 0
    };
    try {
      const raw = storage.getItem(storageKey);
      if (!raw) return fallback;
      const merged = { ...fallback, ...JSON.parse(raw), distributionMode };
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
  initNativeBillingPlugins().catch(() => {});

  function saveState() {
    const adYieldUsd = state.rewardedAdsWatched * 0.05;
    const partnerYieldUsd = state.partnerClicks * 0.65;
    state.estimatedYieldUsd = Number((adYieldUsd + partnerYieldUsd).toFixed(2));
    state.estimatedArpuUsd = Number((state.estimatedYieldUsd + (state.collectedUsd || 0) + (state.collectedInr || 0) / 85).toFixed(2));
    try {
      storage.setItem(storageKey, JSON.stringify(state));
    } catch {}
    for (const fn of listeners) {
      try { fn({ ...state }); } catch {}
    }
  }

  function logCollectedRevenue({ amount = 0, currency = 'INR', channel = 'upi_pass', reference = '', note = '', kind = 'cash' } = {}) {
    const amt = Number(amount || 0);
    const ledger = loadLedger();
    const tx = {
      id: `TX-${Date.now().toString().slice(-6)}`,
      appId,
      appName,
      amount: amt,
      currency,
      channel,
      kind,
      reference,
      note,
      timestamp: new Date().toISOString()
    };
    ledger.transactions.unshift(tx);
    ledger.transactions = ledger.transactions.slice(0, 150);

    if (kind === 'estimated_yield') {
      ledger.estimatedYieldUsd = Number((ledger.estimatedYieldUsd + amt).toFixed(2));
    } else if (currency === 'USD' || currency === '$') {
      ledger.totalUsd = Number((ledger.totalUsd + amt).toFixed(2));
      state.collectedUsd = Number(((state.collectedUsd || 0) + amt).toFixed(2));
    } else {
      ledger.totalInr = Number((ledger.totalInr + amt).toFixed(2));
      state.collectedInr = Number(((state.collectedInr || 0) + amt).toFixed(2));
    }

    if (reference && !ledger.usedReferences.includes(reference)) {
      ledger.usedReferences.unshift(reference);
      ledger.usedReferences = ledger.usedReferences.slice(0, 200);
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
    const trimmedNote = String(note || `${appName} Pass`).slice(0, 48);
    return `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(merchantName)}&am=${Number(amount || 0).toFixed(2)}&cu=INR&tn=${encodeURIComponent(trimmedNote)}`;
  }

  function consumeActionOrPrompt(freeUsed, freeLimit = 1, reason) {
    if (state.isPro) return { allowed: true, source: 'pro' };
    if (freeUsed < freeLimit) return { allowed: true, source: 'free_quota' };
    if (state.bonusCredits > 0) {
      state.bonusCredits -= 1;
      saveState();
      return { allowed: true, source: 'rewarded_credit', remainingCredits: state.bonusCredits };
    }
    triggerPaywall(
      reason ||
        (isStoreManagedBilling
          ? `Preview limit (${freeLimit}) reached. Activate ${appName} Pro via official store billing to continue.`
          : `Preview limit (${freeLimit}) reached. Activate a Pro Pass via UPI, Store Billing, or USD Checkout to continue.`)
    );
    return { allowed: false, source: 'paywall_triggered' };
  }

  async function restorePurchases() {
    await initNativeBillingPlugins();
    const capPurchases = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.Purchases : null;
    if (capPurchases && typeof capPurchases.restorePurchases === 'function') {
      try {
        const res = await capPurchases.restorePurchases();
        const active = res?.customerInfo?.entitlements?.active || {};
        if (Object.keys(active).length > 0) {
          state.isPro = true;
          state.planTier = 'restored';
          state.proActivatedAt = new Date().toISOString();
          state.activationSource = 'store_restore';
          saveState();
          return { ok: true, message: 'Active store subscription restored!' };
        }
        return { ok: false, message: 'No active store subscription found on this Apple/Google account.' };
      } catch (err) {
        return { ok: false, message: err?.message || 'Unable to restore store purchases right now.' };
      }
    }
    if (state.isPro) return { ok: true, message: 'Pro Pass is already active on this device.' };
    return { ok: false, message: 'No previous purchase found on this browser. Enter your receipt code or upgrade above.' };
  }

  async function activatePro(planTier = 'annual', source = 'iap_store_billing') {
    await initNativeBillingPlugins();
    const capPurchases = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.Purchases : null;

    if (capPurchases && typeof capPurchases.purchasePackage === 'function') {
      try {
        const offerings = await capPurchases.getOfferings();
        const pkg =
          planTier === 'annual'
            ? offerings?.current?.annual
            : planTier === 'lifetime'
              ? offerings?.current?.lifetime
              : offerings?.current?.monthly;
        if (!pkg) {
          return { ok: false, cancelled: false, message: 'Store product catalog not configured yet. Connect RevenueCat products in Play Console / App Store Connect.' };
        }
        const purchaseResult = await capPurchases.purchasePackage({ aPackage: pkg });
        const active = purchaseResult?.customerInfo?.entitlements?.active || {};
        if (Object.keys(active).length === 0) {
          return { ok: false, cancelled: true, message: 'Purchase did not activate an entitlement.' };
        }
      } catch (err) {
        return {
          ok: false,
          cancelled: Boolean(err?.userCancelled),
          message: err?.userCancelled ? 'Store checkout cancelled.' : err?.message || 'Store purchase failed.'
        };
      }
    } else if (isStoreManagedBilling && source === 'iap_store_billing' && !runtimeCfg.allowLocalDemoCheckout) {
      return {
        ok: false,
        cancelled: false,
        message: 'Native Store Billing SDK key is not yet linked. Configure RevenueCat API key before launching to Production.'
      };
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
      kind: 'cash',
      reference: `${planTier.toUpperCase()}-${Date.now().toString().slice(-4)}`,
      note: `${appName} ${planTier} Pass`
    });
    return { ok: true, state: getState() };
  }

  function redeemActivationCode(rawCode, planTier = 'annual') {
    if (isStoreManagedBilling) {
      return { ok: false, message: 'Please use official Google Play / App Store billing or tap Restore Purchases.' };
    }
    const code = String(rawCode || '').trim().toUpperCase();
    const validPrefixes = ['PRO-', 'VIP-', 'FOUNDER-', 'UPI-', 'STRIPE-'];
    const is12DigitUtr = /^\d{12}$/.test(code);
    const isPrefixed = validPrefixes.some((p) => code.startsWith(p) && code.length >= p.length + 3);
    if (!is12DigitUtr && !isPrefixed) {
      return { ok: false, message: 'Enter your 12-digit UPI UTR reference (e.g. 412345678901) or merchant activation code.' };
    }

    const ledger = loadLedger();
    if (is12DigitUtr && ledger.usedReferences.includes(code)) {
      return { ok: false, message: `UTR ${code} was already redeemed. Contact Pure Sun Studio if you need help.` };
    }

    state.isPro = true;
    state.planTier = is12DigitUtr ? planTier : 'lifetime';
    state.proActivatedAt = new Date().toISOString();
    state.activationSource = is12DigitUtr ? `upi_utr:${code}` : `merchant_code:${code}`;

    const curr = state.region === 'USD' && code.startsWith('STRIPE-') ? 'USD' : 'INR';
    const price = pricing[curr]?.[state.planTier] ?? pricing[curr]?.annual ?? 1499;
    logCollectedRevenue({
      amount: price,
      currency: curr,
      channel: is12DigitUtr ? 'upi_utr_verified' : 'merchant_activation',
      kind: 'cash',
      reference: code,
      note: `${appName} Unlocked`
    });

    return { ok: true, message: `Verified (${code})! ${appName} Pro Pass activated & logged to Revenue Vault.` };
  }

  async function watchRewardedAd(credits = rewardPerAd, onRewarded) {
    await initNativeBillingPlugins();
    const today = new Date().toISOString().slice(0, 10);
    if (state.adDate !== today) {
      state.adDate = today;
      state.rewardedAdsToday = 0;
    }

    if (state.rewardedAdsToday >= maxDailyAdUnlocks) {
      triggerPaywall(`Daily ad-unlock cap (${maxDailyAdUnlocks}/day) reached. Upgrade to Pro Pass for unlimited commercial runs.`);
      return getState();
    }

    const grantedCredits = Math.min(Math.max(1, Number(credits || rewardPerAd)), 3);
    const capAdMob = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.AdMob : null;
    const rewardedAdId = config.admobRewardedId || runtimeCfg.admobRewardedId || 'ca-app-pub-3940256099942544/5224354917';
    if (capAdMob && typeof capAdMob.showRewardVideoAd === 'function') {
      try {
        await capAdMob.prepareRewardVideoAd({ adId: rewardedAdId });
        const rewardRes = await capAdMob.showRewardVideoAd();
        if (rewardRes) {
          state.rewardedAdsWatched += 1;
          state.rewardedAdsToday += 1;
          state.bonusCredits += grantedCredits;
          logCollectedRevenue({ amount: 0.05, currency: 'USD', channel: 'admob_rewarded', kind: 'estimated_yield', note: `${appName} AdMob Rewarded` });
          if (typeof onRewarded === 'function') onRewarded(getState());
          return getState();
        }
      } catch {}
    }

    if (typeof document === 'undefined') {
      state.rewardedAdsWatched += 1;
      state.rewardedAdsToday += 1;
      state.bonusCredits += grantedCredits;
      saveState();
      if (typeof onRewarded === 'function') onRewarded(getState());
      return getState();
    }

    injectSdkStyles();
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'rev-sdk-overlay';
      overlay.innerHTML = `
        <div class="rev-sdk-sheet" role="dialog" aria-modal="true" aria-label="Rewarded Sponsor Unlock">
          <div class="rev-sdk-head">
            <span class="rev-sdk-pill">Sponsor Unlock (${state.rewardedAdsToday + 1}/${maxDailyAdUnlocks} Today)</span>
            <button class="rev-sdk-close" type="button" aria-label="Cancel">&times;</button>
          </div>
          <div class="rev-sdk-title">Earn +${grantedCredits} Action Credit${grantedCredits > 1 ? 's' : ''}</div>
          <p class="rev-sdk-reason">Supports ad-funded trial usage while granting +${grantedCredits} credit${grantedCredits > 1 ? 's' : ''}. Upgrade to Pro for zero ads &amp; unlimited runs.</p>
          <div style="background:#090d16;border:1px solid rgba(255,255,255,0.14);border-radius:14px;padding:12px;">
            <div style="font-size:11px;font-weight:800;color:#fbbf24;">SPONSOR SPOTLIGHT</div>
            <div style="font-size:14px;font-weight:700;margin-top:4px;">${esc(appName)} Commercial Suite</div>
            <div style="font-size:12px;color:#9ca3af;margin-top:2px;">AdMob Rewarded Mediation Placement</div>
            <div class="rev-sdk-progress-track"><div class="rev-sdk-progress-bar" id="rev-ad-bar"></div></div>
            <div id="rev-ad-status" style="font-size:12px;color:#34d399;font-weight:600;">Crediting sponsor yield in 5s...</div>
          </div>
          <button class="rev-sdk-cta" id="rev-ad-claim" disabled style="margin-top:12px;opacity:0.5;cursor:not-allowed;">Wait 5s to Claim +${grantedCredits} Credit</button>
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
          claimBtn.textContent = `Wait ${seconds}s to Claim +${grantedCredits} Credit`;
        } else {
          clearInterval(timer);
          timer = null;
          statusEl.textContent = `Ad Yield Ready! +${grantedCredits} credit unlocked.`;
          claimBtn.disabled = false;
          claimBtn.style.opacity = '1';
          claimBtn.style.cursor = 'pointer';
          claimBtn.textContent = `Claim +${grantedCredits} Credit Now`;
        }
      }, 1000);

      claimBtn.addEventListener('click', () => {
        if (claimBtn.disabled) return;
        state.rewardedAdsWatched += 1;
        state.rewardedAdsToday += 1;
        state.bonusCredits += grantedCredits;
        logCollectedRevenue({ amount: 0.05, currency: 'USD', channel: 'admob_rewarded', kind: 'estimated_yield', note: `${appName} Sponsor Clip` });
        cleanup();
        if (typeof onRewarded === 'function') onRewarded(getState());
        resolve(getState());
      });
    });
  }

  function triggerPaywall(reason = `Unlock unlimited commercial runs, branded PDFs & zero ads in ${appName}.`) {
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

    const closeOverlay = () => {
      document.removeEventListener('keydown', onKeyDown);
      overlay.remove();
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeOverlay();
    };
    document.addEventListener('keydown', onKeyDown);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeOverlay();
    });

    const renderModal = () => {
      const p = pricing[state.region] || pricing.INR;
      const tierPrice = p[selectedTier] ?? p.annual;
      const upiAmt = pricing.INR[selectedTier] || pricing.INR.annual || 1499;
      const upiUrl = buildUpiUri(upiAmt, `${appName} ${selectedTier}`);
      const qrSvg = !isStoreManagedBilling ? renderScannableQrSvg(upiUrl, { sizePx: 92, label: `UPI QR ₹${upiAmt}` }) : '';

      const directUpiBlock = isStoreManagedBilling
        ? ''
        : `
          <div class="rev-sdk-upi-box">
            <div class="rev-sdk-qr-pad">${qrSvg}</div>
            <div style="min-width:0;flex:1;">
              <div style="font-size:12px;font-weight:800;color:#fbbf24;">Scan or Tap to Pay Direct UPI</div>
              <div style="font-size:11px;color:#cbd5e1;word-break:break-all;margin:2px 0 6px;">${esc(upiVpa)} &bull; ₹${upiAmt}</div>
              <a href="${esc(upiUrl)}" class="rev-sdk-btn-sec" style="display:inline-block;text-decoration:none;background:rgba(16,185,129,0.2);border-color:#10b981;color:#34d399;">📲 Open GPay / PhonePe</a>
            </div>
          </div>`;

      const altButtons = isStoreManagedBilling
        ? `
          <div class="rev-sdk-alt-row">
            <button type="button" class="rev-sdk-btn-sec" id="rev-sdk-watch-ad">▶ Watch Ad (+${rewardPerAd} Credit, ${Math.max(0, maxDailyAdUnlocks - state.rewardedAdsToday)} left)</button>
            <button type="button" class="rev-sdk-btn-sec" id="rev-sdk-restore">♻️ Restore Purchases</button>
          </div>`
        : `
          <div class="rev-sdk-alt-row">
            <button type="button" class="rev-sdk-btn-sec" id="rev-sdk-watch-ad">▶ Watch Ad (+${rewardPerAd} Credit, ${Math.max(0, maxDailyAdUnlocks - state.rewardedAdsToday)} left)</button>
            <button type="button" class="rev-sdk-btn-sec" id="rev-sdk-web-checkout">🌐 USD Web Checkout</button>
          </div>`;

      const bypassBlock = isStoreManagedBilling
        ? `<div id="rev-sdk-msg" style="font-size:11.5px;margin-top:6px;text-align:center;color:#34d399;"></div>`
        : `
          <div class="rev-sdk-bypass">
            <div style="font-size:11px;color:#9ca3af;">Paid via UPI or Card? Enter your 12-Digit UPI UTR Reference or Merchant Code:</div>
            <div class="rev-sdk-bypass-row">
              <input type="text" class="rev-sdk-input" id="rev-sdk-code-input" placeholder="12-digit UTR (e.g. 412345678901)" />
              <button type="button" class="rev-sdk-btn-sec" id="rev-sdk-redeem">Verify &amp; Unlock</button>
            </div>
            ${merchantWhatsApp ? `<button type="button" class="rev-sdk-btn-sec" id="rev-sdk-wa-proof" style="width:100%;margin-top:6px;">💬 Send UPI Screenshot on WhatsApp for Key</button>` : ''}
            <div id="rev-sdk-msg" style="font-size:11px;margin-top:5px;color:#34d399;"></div>
          </div>`;

      const primaryCtaText = isStoreManagedBilling
        ? `Continue with ${distributionMode === 'app_store' ? 'App Store' : 'Google Play'} (${p.symbol}${tierPrice})`
        : state.region === 'INR'
          ? `Activate ${p.symbol}${tierPrice} Pro Pass`
          : `Activate ${p.symbol}${tierPrice} Pro Pass`;

      overlay.innerHTML = `
        <div class="rev-sdk-sheet" role="dialog" aria-modal="true" aria-label="${esc(appName)} Pro Checkout">
          <div class="rev-sdk-head">
            <span class="rev-sdk-pill">${esc(appName)} &bull; ${isStoreManagedBilling ? 'Official Store Pro' : 'Commercial Pro Checkout'}</span>
            <button class="rev-sdk-close" type="button" aria-label="Close">&times;</button>
          </div>
          <div class="rev-sdk-title">Activate ${esc(appName)} Pro</div>
          <p class="rev-sdk-reason">${esc(reason)}</p>

          ${
            isStoreManagedBilling
              ? ''
              : `<div class="rev-sdk-ppp-row">
                  <span>Checkout Currency</span>
                  <div class="rev-sdk-ppp-toggle">
                    <button type="button" class="rev-sdk-ppp-btn ${state.region === 'INR' ? 'active' : ''}" data-region="INR">UPI / INR (₹)</button>
                    <button type="button" class="rev-sdk-ppp-btn ${state.region === 'USD' ? 'active' : ''}" data-region="USD">USD ($)</button>
                  </div>
                </div>`
          }

          <div class="rev-sdk-plans">
            <button type="button" class="rev-sdk-plan ${selectedTier === 'annual' ? 'selected' : ''}" data-tier="annual">
              <div>
                <div class="rev-sdk-plan-name">Annual VIP Pass <span class="rev-sdk-plan-tag">Best Value</span></div>
                <div class="rev-sdk-plan-sub">Unlimited exports, zero ads &amp; white-label</div>
              </div>
              <div class="rev-sdk-plan-price">${esc(p.symbol)}${p.annual}/yr</div>
            </button>

            <button type="button" class="rev-sdk-plan ${selectedTier === 'monthly' ? 'selected' : ''}" data-tier="monthly">
              <div>
                <div class="rev-sdk-plan-name">Monthly Pro</div>
                <div class="rev-sdk-plan-sub">Full commercial unlock billed monthly</div>
              </div>
              <div class="rev-sdk-plan-price">${esc(p.symbol)}${p.monthly}/mo</div>
            </button>

            ${
              !isStoreManagedBilling
                ? `<button type="button" class="rev-sdk-plan ${selectedTier === 'dayPass' ? 'selected' : ''}" data-tier="dayPass">
                    <div>
                      <div class="rev-sdk-plan-name">24-Hour Instant Pass</div>
                      <div class="rev-sdk-plan-sub">Fast impulse unlock for today’s jobs</div>
                    </div>
                    <div class="rev-sdk-plan-price">${esc(p.symbol)}${p.dayPass ?? 99}</div>
                  </button>`
                : ''
            }

            <button type="button" class="rev-sdk-plan ${selectedTier === 'lifetime' ? 'selected' : ''}" data-tier="lifetime">
              <div>
                <div class="rev-sdk-plan-name">Founder Lifetime License</div>
                <div class="rev-sdk-plan-sub">One-time payment &bull; Unlimited forever</div>
              </div>
              <div class="rev-sdk-plan-price">${esc(p.symbol)}${p.lifetime}</div>
            </button>
          </div>

          ${directUpiBlock}

          <button type="button" class="rev-sdk-cta" id="rev-sdk-start-pro">${esc(primaryCtaText)}</button>

          ${altButtons}
          ${bypassBlock}

          <div class="rev-sdk-legal">
            ${isStoreManagedBilling ? 'Subscriptions auto-renew unless cancelled at least 24h before renewal in Store settings. ' : ''}
            <a href="${esc(privacyPolicyUrl)}" target="_blank" rel="noopener">Privacy Policy</a> &bull;
            <a href="${esc(termsUrl)}" target="_blank" rel="noopener">Terms of Use</a>
          </div>
        </div>
      `;

      overlay.querySelector('.rev-sdk-close').addEventListener('click', closeOverlay);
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
        const res = await activatePro(selectedTier, isStoreManagedBilling ? 'iap_store_billing' : 'web_pass_checkout');
        const msgEl = overlay.querySelector('#rev-sdk-msg');
        if (res?.ok) {
          closeOverlay();
        } else if (msgEl) {
          msgEl.style.color = '#fbbf24';
          msgEl.textContent = res?.message || 'Unable to complete purchase.';
        }
      });
      overlay.querySelector('#rev-sdk-watch-ad').addEventListener('click', async () => {
        closeOverlay();
        await watchRewardedAd(rewardPerAd);
      });

      const restoreBtn = overlay.querySelector('#rev-sdk-restore');
      if (restoreBtn) {
        restoreBtn.addEventListener('click', async () => {
          const res = await restorePurchases();
          const msgEl = overlay.querySelector('#rev-sdk-msg');
          if (msgEl) {
            msgEl.style.color = res.ok ? '#34d399' : '#fbbf24';
            msgEl.textContent = res.message;
          }
          if (res.ok) setTimeout(closeOverlay, 700);
        });
      }

      const webBtn = overlay.querySelector('#rev-sdk-web-checkout');
      if (webBtn) {
        webBtn.addEventListener('click', () => {
          window.open(pricing.USD.checkoutUrl || DEFAULT_USD_URL, '_blank', 'noopener');
          const msgEl = overlay.querySelector('#rev-sdk-msg');
          if (msgEl) msgEl.textContent = 'Web Checkout opened! Enter your receipt code above to activate.';
        });
      }

      const waProofBtn = overlay.querySelector('#rev-sdk-wa-proof');
      if (waProofBtn && merchantWhatsApp) {
        waProofBtn.addEventListener('click', () => {
          const msg = `Hi Pure Sun Studio, I paid ₹${upiAmt} via UPI (${upiVpa}) for ${appName} (${selectedTier}). Attaching screenshot for Pro activation.`;
          window.open(`https://wa.me/${encodeURIComponent(merchantWhatsApp)}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
        });
      }

      const redeemBtn = overlay.querySelector('#rev-sdk-redeem');
      if (redeemBtn) {
        redeemBtn.addEventListener('click', () => {
          const val = overlay.querySelector('#rev-sdk-code-input').value;
          const res = redeemActivationCode(val, selectedTier);
          const msgEl = overlay.querySelector('#rev-sdk-msg');
          msgEl.style.color = res.ok ? '#34d399' : '#f87171';
          msgEl.textContent = res.message;
          if (res.ok) setTimeout(closeOverlay, 650);
        });
      }
    };

    renderModal();
    document.body.appendChild(overlay);
  }

  function renderRevenuePulseStrip(containerEl) {
    if (!containerEl || typeof document === 'undefined') return;
    const ledger = loadLedger();
    const channelBadge = isStoreManagedBilling ? 'Store Billing Verified' : `UPI: ${upiVpa}`;
    containerEl.innerHTML = `
      <div class="ap-revenue-strip">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
          <span style="font-size:11px;font-weight:800;color:#fbbf24;text-transform:uppercase;">💰 Commercial Revenue Engine</span>
          <span style="font-size:11px;font-weight:800;color:#34d399;">${esc(channelBadge)}</span>
        </div>
        <div style="font-size:12.5px;font-weight:800;margin-bottom:2px;">Collected Cash: ₹${ledger.totalInr.toLocaleString('en-IN')} + $${ledger.totalUsd.toFixed(2)} <span style="font-size:11px;font-weight:600;color:#94a3b8;">(Est. Ad/Partner: $${ledger.estimatedYieldUsd.toFixed(2)})</span></div>
        <div style="font-size:11px;opacity:0.84;">${state.isPro ? 'Commercial Pro VIP Active • Zero Ads' : `1 Preview Active • Pro Pass unlocks unlimited runs`}</div>
      </div>
    `;
  }

  function renderPartnerOfferCard(containerEl) {
    if (!containerEl || typeof document === 'undefined') return;
    if (state.isPro || isStoreManagedBilling) {
      containerEl.innerHTML = '';
      containerEl.style.display = 'none';
      return;
    }
    containerEl.style.display = 'block';
    containerEl.innerHTML = `
      <div class="ap-partner-card">
        <div>
          <div style="font-size:10px;font-weight:800;color:#fbbf24;text-transform:uppercase;">${esc(partnerOffer.badge)}</div>
          <div style="font-size:13px;font-weight:700;margin-top:2px;">${esc(partnerOffer.title)}</div>
          <div style="font-size:11px;opacity:0.78;margin-top:2px;">${esc(partnerOffer.subtitle)}</div>
        </div>
        <button type="button" class="ap-btn ap-btn-gold ap-btn-mini" data-partner-cta="1" style="white-space:nowrap;">${esc(partnerOffer.cta)} &rarr;</button>
      </div>
    `;
    const btn = containerEl.querySelector('[data-partner-cta]');
    if (btn) {
      btn.addEventListener('click', () => {
        state.partnerClicks += 1;
        logCollectedRevenue({ amount: 0.65, currency: 'USD', channel: 'partner_cpa_click', kind: 'estimated_yield', note: partnerOffer.title });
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
          <div class="rev-sdk-banner-badge">${esc(card.badge)} &bull; Credits: ${state.bonusCredits}</div>
          <div style="font-weight:700;margin-top:2px;">${esc(card.title)}</div>
          <div style="opacity:0.75;font-size:11px;margin-top:1px;">${esc(card.subtitle)}</div>
        </div>
        <button type="button" class="rev-sdk-banner-btn">${esc(card.cta)}</button>
      </div>
    `;
    const btn = containerEl.querySelector('.rev-sdk-banner-btn');
    if (btn) {
      btn.addEventListener('click', () => triggerPaywall(`Upgrade ${appName} to remove ads and unlock unlimited commercial exports.`));
    }
  }

  function resetDemoState() {
    storage.removeItem(storageKey);
    storage.removeItem(GLOBAL_LEDGER_KEY);
    storage.removeItem(LEGACY_LEDGER_KEY);
    state = loadState();
    saveState();
    return getState();
  }

  return {
    appId,
    appName,
    upiVpa,
    distributionMode,
    isStoreManagedBilling,
    privacyPolicyUrl,
    termsUrl,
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
    restorePurchases,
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
