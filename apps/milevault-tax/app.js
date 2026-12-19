import { createMonetizationEngine } from '../../shared/monetization-sdk.js';
import { initNativeShell, showNativeToast, animateMetric, renderBrandIconSvg, renderHeroGaugeSvg, escapeHtml } from '../../shared/apple-pixel-ui.js';

const STORAGE_KEY = 'rev_milevault_v4';

const PRESETS = {
  in_car: { unit: 'km', currency: '₹', rate: 18 },
  in_bike: { unit: 'km', currency: '₹', rate: 10 },
  us_irs: { unit: 'mi', currency: '$', rate: 0.7 },
  custom: { unit: 'km', currency: '₹', rate: 15 }
};

const monetization = createMonetizationEngine({
  appId: 'milevault-tax',
  appName: 'MileVault Tax Pro',
  upiVpa: 'fourseasonsateliers@okaxis',
  trialDays: 3,
  rewardCredits: 1,
  maxDailyAdUnlocks: 2,
  features: [
    'Unlimited GPS & odometer business trip logs',
    'Official 2026 IRS ($0.70/mi) & India business deduction presets',
    'Audit-ready IRS/CA CSV exports & zero ads'
  ],
  pricing: {
    USD: { dayPass: 2.99, monthly: 4.99, annual: 29.99, lifetime: 49.99 },
    INR: { dayPass: 99, monthly: 149, annual: 999, lifetime: 1799 }
  }
});

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (parsed && Array.isArray(parsed.trips)) return parsed;
  } catch {}
  return { trips: [], preset: 'in_car' };
}

let state = loadState();
let gpsWatchId = null;
let lastCoords = null;
let gpsAccumKm = 0;

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function activePreset() {
  return PRESETS[document.getElementById('rate-preset').value] || PRESETS.in_car;
}

function updateLivePreview() {
  const p = activePreset();
  document.getElementById('unit-lbl').textContent = p.unit;
  document.getElementById('unit-rate-lbl').textContent = p.unit;

  const dist = Number(document.getElementById('trip-dist').value || 0);
  const rate = Number(document.getElementById('trip-rate').value || 0);
  const purpose = document.getElementById('trip-purpose').value;
  const deduction = purpose === 'Personal' ? 0 : Number((dist * rate).toFixed(2));
  document.getElementById('live-trip-deduction').textContent = `${p.currency}${deduction.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function renderStatus() {
  const st = monetization.getState();
  const pill = document.getElementById('pro-pill');
  pill.textContent = st.isPro ? 'PRO VIP' : 'UNLOCK PRO';
  pill.classList.toggle('is-pro', st.isPro);
  document.getElementById('quota-badge').textContent = st.isPro
    ? 'Commercial Pro'
    : `${Math.max(0, 1 - state.trips.length)} preview • Credits: ${st.bonusCredits}`;

  const bizTrips = state.trips.filter((t) => t.purpose !== 'Personal');
  const bizRatio = state.trips.length ? Math.round((bizTrips.length / state.trips.length) * 100) : 100;
  document.getElementById('hero-gauge').innerHTML = renderHeroGaugeSvg({
    percent: bizRatio,
    label: `${bizRatio}%`,
    accentColor: '#0ea5e9'
  });

  monetization.renderRevenuePulseStrip(document.getElementById('revenue-pulse-slot'));
  monetization.renderPartnerOfferCard(document.getElementById('partner-offer-slot'));
  monetization.renderNativeAdBanner(document.getElementById('native-ad-slot'));
}

function renderTrips() {
  document.getElementById('trip-count').textContent = String(state.trips.length);
  document.getElementById('kpi-trips').textContent = String(state.trips.length);

  const p = activePreset();
  const bizTrips = state.trips.filter((t) => t.purpose !== 'Personal');
  const totalDist = bizTrips.reduce((s, t) => s + Number(t.distance || 0), 0);
  const totalDeduction = bizTrips.reduce((s, t) => s + Number(t.deduction || 0), 0);

  document.getElementById('kpi-biz-dist').textContent = `${totalDist.toFixed(1)} ${p.unit}`;
  animateMetric(document.getElementById('kpi-deduction'), Math.round(totalDeduction), p.currency);
  document.getElementById('hero-tax-saved').textContent = `${p.currency}${Math.round(totalDeduction).toLocaleString('en-IN')} Tax Deduction Logged`;

  const list = document.getElementById('trips-list');
  if (!state.trips.length) {
    list.innerHTML = '<div class="trip-item" style="color:var(--ap-muted);font-size:12.5px;">No trips logged yet. Start GPS or tap Save Trip in Drive tab!</div>';
    return;
  }

  list.innerHTML = state.trips
    .map(
      (t, idx) => `
    <div class="trip-item">
      <div class="trip-top">
        <span>${escapeHtml(t.route)}</span>
        <span style="color:${t.purpose === 'Personal' ? '#94a3b8' : '#34d399'};">${escapeHtml(t.currency)}${Number(t.deduction).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
      </div>
      <div class="trip-meta">
        ${t.distance} ${escapeHtml(t.unit)} @ ${escapeHtml(t.currency)}${t.rate}/${escapeHtml(t.unit)} &bull; <strong>${escapeHtml(t.purpose)}</strong> &bull; ${escapeHtml(t.vehicle)} &bull; ${escapeHtml(t.createdAt.slice(0, 10))}
      </div>
      <div style="display:flex;justify-content:flex-end;">
        <button type="button" class="ap-btn ap-btn-mini" data-del-trip="${idx}">🗑️ Remove</button>
      </div>
    </div>`
    )
    .join('');

  list.querySelectorAll('[data-del-trip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.trips.splice(Number(btn.dataset.delTrip), 1);
      saveState();
      renderTrips();
      renderStatus();
    });
  });
}

function toggleGpsDrive() {
  const gpsBtn = document.getElementById('gps-toggle-btn');
  const gpsStatus = document.getElementById('gps-status');

  if (gpsWatchId !== null) {
    navigator.geolocation?.clearWatch(gpsWatchId);
    gpsWatchId = null;
    lastCoords = null;
    gpsBtn.textContent = '📍 Start GPS';
    gpsStatus.textContent = `GPS Stopped • Captured ${gpsAccumKm.toFixed(2)} km`;
    showNativeToast('GPS drive paused; tap Save Trip to log');
    return;
  }

  if (!navigator.geolocation) {
    showNativeToast('GPS unavailable here; use quick distance chips', 'info');
    return;
  }

  gpsAccumKm = 0;
  lastCoords = null;
  gpsBtn.textContent = '⏹ Stop GPS';
  gpsStatus.textContent = 'Tracking live GPS coordinates on-device...';

  gpsWatchId = navigator.geolocation.watchPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      if (lastCoords) {
        const delta = haversineKm(lastCoords.latitude, lastCoords.longitude, latitude, longitude);
        if (delta > 0.01 && delta < 5) {
          gpsAccumKm += delta;
          const p = activePreset();
          const distVal = p.unit === 'mi' ? gpsAccumKm * 0.621371 : gpsAccumKm;
          document.getElementById('trip-dist').value = distVal.toFixed(2);
          gpsStatus.textContent = `Live GPS: ${distVal.toFixed(2)} ${p.unit} recorded`;
          updateLivePreview();
        }
      }
      lastCoords = { latitude, longitude };
    },
    () => {
      gpsStatus.textContent = 'Location permission denied — enter distance manually below.';
      gpsBtn.textContent = '📍 Start GPS';
      gpsWatchId = null;
    },
    { enableHighAccuracy: true, maximumAge: 5000 }
  );
}

function init() {
  initNativeShell({ appId: 'milevault-tax', accentColor: '#0ea5e9' });
  document.getElementById('brand-icon-host').innerHTML = renderBrandIconSvg('mileage', '#0ea5e9');

  const presetSel = document.getElementById('rate-preset');
  presetSel.value = state.preset || 'in_car';
  presetSel.addEventListener('change', () => {
    state.preset = presetSel.value;
    const p = activePreset();
    document.getElementById('trip-rate').value = String(p.rate);
    saveState();
    updateLivePreview();
    renderTrips();
  });

  document.querySelectorAll('[data-dist]').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.getElementById('trip-dist').value = chip.dataset.dist;
      updateLivePreview();
    });
  });

  ['trip-dist', 'trip-rate', 'trip-purpose'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateLivePreview);
    document.getElementById(id).addEventListener('change', updateLivePreview);
  });

  document.getElementById('gps-toggle-btn').addEventListener('click', toggleGpsDrive);

  document.getElementById('log-trip-btn').addEventListener('click', () => {
    const gate = monetization.consumeActionOrPrompt(
      state.trips.length,
      1,
      '1 mileage trip preview included. Activate MileVault Tax Pro for unlimited business drives & IRS/CA CSV exports.'
    );
    if (!gate.allowed) return;

    const p = activePreset();
    const distance = Number(document.getElementById('trip-dist').value || 0);
    if (!distance || distance <= 0) return showNativeToast('Enter a valid trip distance', 'warn');
    const rate = Number(document.getElementById('trip-rate').value || p.rate);
    const purpose = document.getElementById('trip-purpose').value;
    const deduction = purpose === 'Personal' ? 0 : Number((distance * rate).toFixed(2));

    state.trips.unshift({
      id: `MV-${Date.now().toString().slice(-5)}`,
      route: document.getElementById('trip-route').value.trim() || 'Business Drive',
      vehicle: document.getElementById('trip-vehicle').value.trim() || 'Primary Vehicle',
      purpose,
      distance,
      unit: p.unit,
      rate,
      currency: p.currency,
      deduction,
      createdAt: new Date().toISOString()
    });
    saveState();
    renderTrips();
    renderStatus();
    showNativeToast(`Logged ${distance} ${p.unit} (${p.currency}${deduction} deduction)`);
  });

  document.getElementById('export-csv-btn').addEventListener('click', () => {
    const rows = [['TripID', 'Date', 'Purpose', 'Route', 'Vehicle', 'Distance', 'Unit', 'Rate', 'Currency', 'TaxDeduction']].concat(
      state.trips.map((t) => [t.id, t.createdAt.slice(0, 10), t.purpose, t.route, t.vehicle, t.distance, t.unit, t.rate, t.currency, t.deduction])
    );
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'milevault-tax-deductions.csv';
    a.click();
    showNativeToast('Exported Audit-Ready Tax CSV');
  });

  document.getElementById('wa-report-btn').addEventListener('click', () => {
    const p = activePreset();
    const biz = state.trips.filter((t) => t.purpose !== 'Personal');
    const dist = biz.reduce((s, t) => s + Number(t.distance || 0), 0);
    const ded = biz.reduce((s, t) => s + Number(t.deduction || 0), 0);
    const msg = `*MileVault Tax Mileage Summary*\nBusiness Trips: ${biz.length}\nTotal Distance: ${dist.toFixed(1)} ${p.unit}\nTotal Tax Deduction: ${p.currency}${ded.toFixed(2)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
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
  updateLivePreview();
  renderTrips();
  renderStatus();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

init();
