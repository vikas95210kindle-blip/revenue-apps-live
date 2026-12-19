import { createMonetizationEngine } from '../../shared/monetization-sdk.js';
import { initNativeShell, showNativeToast, animateMetric, renderBrandIconSvg, renderHeroGaugeSvg, escapeHtml, safeDataImageUrl } from '../../shared/apple-pixel-ui.js';

const STORAGE_KEY = 'rev_vaultscan_v1';

const monetization = createMonetizationEngine({
  appId: 'vaultscan-warranty',
  appName: 'VaultScan Pro',
  upiVpa: 'fourseasonsateliers@okaxis',
  trialDays: 3,
  rewardCredits: 1,
  maxDailyAdUnlocks: 2,
  freeCoreArbitrage: {
    competitorPriceLabel: 'Commercial Tax & Warranty Vault • ₹99 Pass / ₹499 yr',
    freeForeverFeatures: [
      '1 receipt preview included -> Paid Pass unlocks unlimited warranty dossiers & Tax CSV',
      'Instant 1-tap UPI & USD Checkout'
    ]
  },
  features: [
    'Unlimited Receipt Scans & 30-Day Warranty Radar',
    'White-Label Claim Dossier PDFs & Accountant CSV',
    'Zero ads & full offline JSON backup'
  ],
  pricing: {
    USD: { dayPass: 2.99, monthly: 3.99, annual: 19.99, lifetime: 34.99 },
    INR: { dayPass: 99, monthly: 149, annual: 499, lifetime: 1299 }
  }
});

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && Array.isArray(raw.items)) return raw;
  } catch {}
  return { items: [] };
}

let state = loadState();
let originalImageData = null;
let activeFilter = 'original';
let currentDossierItem = null;

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function daysBetween(startIso, months) {
  if (!months || Number(months) <= 0) return null;
  const d = new Date(startIso);
  if (Number.isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + Number(months));
  const diff = Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  return { expiryIso: d.toISOString().slice(0, 10), daysLeft: diff };
}

function drawFadedSampleReceipt() {
  const canvas = document.getElementById('receipt-canvas');
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e5e0d0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#8b8577';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('CROMA ELECTRONICS - KOLKATA', 24, 34);
  ctx.font = '13px monospace';
  ctx.fillText('INV: CR-2026-8841   DATE: ' + new Date().toISOString().slice(0, 10), 24, 62);
  ctx.fillText('---------------------------------------', 24, 82);
  ctx.fillText('LG 1.5T Dual Inverter AC        38,500', 24, 108);
  ctx.fillText('Serial: SN-88412-LG', 24, 132);
  ctx.fillText('Manufacturer Warranty: 12 Months', 24, 156);
  ctx.fillText('---------------------------------------', 24, 178);
  ctx.font = 'bold 15px monospace';
  ctx.fillText('TOTAL PAID (UPI)           INR 38,500', 24, 206);

  originalImageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  applyCanvasFilter(activeFilter);

  document.getElementById('item-name').value = 'LG 1.5T Dual Inverter AC (Croma)';
  document.getElementById('item-amount').value = 38500;
  document.getElementById('serial-num').value = 'SN-88412-LG';
  document.getElementById('warranty-months').value = '12';
  document.getElementById('item-category').value = 'Warranty Protection';
}

function applyCanvasFilter(filterName) {
  activeFilter = filterName;
  document.querySelectorAll('.filter-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.filter === filterName);
  });
  if (!originalImageData) return;

  const canvas = document.getElementById('receipt-canvas');
  const ctx = canvas.getContext('2d');
  const src = originalImageData.data;
  const out = new ImageData(new Uint8ClampedArray(src), originalImageData.width, originalImageData.height);
  const d = out.data;

  if (filterName === 'thermal') {
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const boosted = Math.max(0, Math.min(255, (lum - 145) * 3.1 + 175));
      d[i] = d[i + 1] = d[i + 2] = boosted;
    }
  } else if (filterName === 'highcontrast') {
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const bw = lum < 172 ? 16 : 252;
      d[i] = d[i + 1] = d[i + 2] = bw;
    }
  }
  ctx.putImageData(out, 0, 0);
}

function loadImageFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.getElementById('receipt-canvas');
      const ctx = canvas.getContext('2d');
      const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      originalImageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      applyCanvasFilter(activeFilter);
      showNativeToast('Loaded receipt onto Canvas');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function renderStatus() {
  const st = monetization.getState();
  const proBtn = document.getElementById('pro-btn');
  const quotaEl = document.getElementById('quota-badge');

  proBtn.textContent = st.isPro ? 'PRO VIP' : 'GO PRO';
  proBtn.classList.toggle('is-pro', st.isPro);
  quotaEl.textContent = st.isPro ? 'Commercial Pro Active' : `${Math.max(0, 1 - state.items.length)} preview left • Credits: ${st.bonusCredits}`;
  document.getElementById('hero-gauge').innerHTML = renderHeroGaugeSvg({
    percent: st.isPro ? 100 : 35,
    label: st.isPro ? 'PRO' : '₹99+',
    accentColor: '#f59e0b'
  });

  monetization.renderRevenuePulseStrip(document.getElementById('free-arbitrage-slot'));
  monetization.renderPartnerOfferCard(document.getElementById('partner-offer-slot'));
  monetization.renderNativeAdBanner(document.getElementById('native-ad-slot'));
}

function renderKpisAndVault() {
  document.getElementById('vault-count').textContent = String(state.items.length);
  let protectedSum = 0;
  let taxSum = 0;
  let expiringCount = 0;

  for (const item of state.items) {
    protectedSum += Number(item.amount || 0);
    if (item.category === 'Tax Deductible') taxSum += Number(item.amount || 0);
    const exp = daysBetween(item.purchaseDate, item.warrantyMonths);
    if (exp && exp.daysLeft >= 0 && exp.daysLeft <= 30) expiringCount += 1;
  }

  animateMetric(document.getElementById('kpi-protected'), protectedSum, '₹');
  animateMetric(document.getElementById('kpi-tax'), taxSum, '₹');
  animateMetric(document.getElementById('kpi-expiring'), expiringCount);

  const filterMode = document.getElementById('vault-filter').value;
  const filtered = state.items.filter((item) => {
    if (filterMode === 'tax') return item.category === 'Tax Deductible';
    if (filterMode === 'expiring') {
      const exp = daysBetween(item.purchaseDate, item.warrantyMonths);
      return Boolean(exp && exp.daysLeft >= 0 && exp.daysLeft <= 30);
    }
    return true;
  });

  const list = document.getElementById('vault-list');
  if (!filtered.length) {
    list.innerHTML = '<div class="vault-item">No matching receipts in your offline vault yet.</div>';
    return;
  }

  list.innerHTML = filtered
    .map((item) => {
      const exp = daysBetween(item.purchaseDate, item.warrantyMonths);
      let badgeHtml = `<span class="badge tax">Tax Expense</span>`;
      if (exp) {
        badgeHtml =
          exp.daysLeft <= 30
            ? `<span class="badge soon">Expires in ${exp.daysLeft}d (${exp.expiryIso})</span>`
            : `<span class="badge ok">${exp.daysLeft}d warranty left</span>`;
      }
      return `
        <div class="vault-item">
          <div class="vault-top">
            <span>${escapeHtml(item.itemName)}</span>
            <span style="color:#f59e0b;">${escapeHtml(item.currency)}${Number(item.amount).toLocaleString('en-IN')}</span>
          </div>
          <div style="margin:5px 0;font-size:11px;color:var(--ap-muted);">
            Purchased: ${escapeHtml(item.purchaseDate)} &bull; Serial: ${escapeHtml(item.serialNumber || 'N/A')} &bull; ${badgeHtml}
          </div>
          <div class="btn-row" style="margin-top:6px;">
            <button type="button" class="ap-btn ap-btn-mini" data-dossier="${escapeHtml(item.id)}">📄 Claim Dossier</button>
            <button type="button" class="ap-btn ap-btn-mini" data-del="${escapeHtml(item.id)}">🗑️ Remove</button>
          </div>
        </div>
      `;
    })
    .join('');

  list.querySelectorAll('[data-dossier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = state.items.find((x) => x.id === btn.dataset.dossier);
      if (found) openDossier(found);
    });
  });
  list.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.items = state.items.filter((x) => x.id !== btn.dataset.del);
      saveState();
      renderStatus();
      renderKpisAndVault();
      showNativeToast('Removed from vault');
    });
  });
}

function openDossier(item) {
  currentDossierItem = item;
  const exp = daysBetween(item.purchaseDate, item.warrantyMonths);
  const body = document.getElementById('dossier-body');
  const safeImg = safeDataImageUrl(item.receiptSnapshot);
  body.innerHTML = `
    <div style="font-size:12.5px;line-height:1.5;border:1px solid #cbd5e1;border-radius:12px;padding:10px;background:#f8fafc;color:#0f172a;">
      <div><strong>Product / Merchant:</strong> ${escapeHtml(item.itemName)}</div>
      <div><strong>Amount Paid:</strong> ${escapeHtml(item.currency)}${Number(item.amount).toLocaleString('en-IN')}</div>
      <div><strong>Purchase Date:</strong> ${escapeHtml(item.purchaseDate)}</div>
      <div><strong>Serial / Invoice #:</strong> ${escapeHtml(item.serialNumber || 'N/A')}</div>
      <div><strong>Warranty Status:</strong> ${exp ? `Valid until ${escapeHtml(exp.expiryIso)} (${exp.daysLeft} days left)` : 'Expense / Tax Record'}</div>
      ${safeImg ? `<img src="${safeImg}" alt="Enhanced Receipt" style="width:100%;margin-top:8px;border-radius:8px;border:1px solid #cbd5e1;" />` : ''}
    </div>
  `;
  document.getElementById('dossier-modal').style.display = 'flex';
}

function init() {
  initNativeShell({ appId: 'vaultscan-warranty', accentColor: '#f59e0b', accentInk: '#1c1917' });
  document.getElementById('brand-icon-host').innerHTML = renderBrandIconSvg('receipt', '#f59e0b');
  document.getElementById('purchase-date').value = new Date().toISOString().slice(0, 10);

  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyCanvasFilter(btn.dataset.filter);
      showNativeToast(`Applied ${btn.textContent} filter`);
    });
  });

  document.getElementById('sample-receipt-btn').addEventListener('click', () => {
    drawFadedSampleReceipt();
    showNativeToast('Loaded faded thermal sample receipt');
  });
  document.getElementById('receipt-file').addEventListener('change', (e) => loadImageFile(e.target.files?.[0]));

  document.getElementById('save-item-btn').addEventListener('click', () => {
    const gate = monetization.consumeActionOrPrompt(
      state.items.length,
      1,
      '1 receipt preview included. Activate VaultScan Pro (₹99 Day Pass or ₹499/yr) to protect unlimited receipts & export Tax CSVs.'
    );
    if (!gate.allowed) return;

    const itemName = document.getElementById('item-name').value.trim() || 'Receipt Item';
    const amount = Number(document.getElementById('item-amount').value || 0);
    const currency = document.getElementById('currency-select').value;
    const purchaseDate = document.getElementById('purchase-date').value || new Date().toISOString().slice(0, 10);
    const warrantyMonths = Number(document.getElementById('warranty-months').value || 0);
    const serialNumber = document.getElementById('serial-num').value.trim();
    const returnDays = Number(document.getElementById('return-days').value || 0);
    const category = document.getElementById('item-category').value;

    const canvas = document.getElementById('receipt-canvas');
    const snapshot = originalImageData ? canvas.toDataURL('image/jpeg', 0.72) : '';

    state.items.unshift({
      id: `vs-${Date.now()}`,
      itemName,
      amount,
      currency,
      purchaseDate,
      warrantyMonths,
      serialNumber,
      returnDays,
      category,
      receiptSnapshot: snapshot,
      createdAt: new Date().toISOString()
    });
    saveState();
    renderStatus();
    renderKpisAndVault();
    showNativeToast('Receipt locked in Revenue Vault');
  });

  document.getElementById('vault-filter').addEventListener('change', renderKpisAndVault);
  document.getElementById('close-dossier-btn').addEventListener('click', () => {
    document.getElementById('dossier-modal').style.display = 'none';
  });
  document.getElementById('print-dossier-btn').addEventListener('click', () => window.print());
  document.getElementById('wa-dossier-btn').addEventListener('click', () => {
    if (!currentDossierItem) return;
    const msg = `Warranty Claim Dossier:\nItem: ${currentDossierItem.itemName}\nPurchased: ${currentDossierItem.purchaseDate}\nAmount: ${currentDossierItem.currency}${currentDossierItem.amount}\nSerial: ${currentDossierItem.serialNumber || 'N/A'}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  });

  document.getElementById('export-csv-btn').addEventListener('click', () => {
    const rows = [['ID', 'Item', 'Category', 'Currency', 'Amount', 'PurchaseDate', 'WarrantyMonths', 'SerialNumber']].concat(
      state.items.map((x) => [x.id, x.itemName, x.category, x.currency, x.amount, x.purchaseDate, x.warrantyMonths, x.serialNumber])
    );
    const csv = rows.map((r) => r.map((c) => `"${String(c || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'vaultscan-tax-warranty.csv';
    a.click();
    showNativeToast('Exported Accountant CSV');
  });

  document.getElementById('export-json-btn').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    a.download = 'vaultscan-backup.json';
    a.click();
    showNativeToast('Downloaded JSON Backup');
  });

  document.getElementById('restore-json-input').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    f.text().then((raw) => {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items)) {
        state = parsed;
        saveState();
        renderStatus();
        renderKpisAndVault();
        showNativeToast('Restored JSON backup');
      }
    }).catch(() => showNativeToast('Invalid JSON backup file', 'warn'));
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

  drawFadedSampleReceipt();
  monetization.onChange(renderStatus);
  renderStatus();
  renderKpisAndVault();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

init();
