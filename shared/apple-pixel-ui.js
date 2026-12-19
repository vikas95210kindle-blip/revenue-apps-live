/**
 * Apple Cupertino (iOS 18) + Google Pixel (Material 3 Expressive) UI Runtime v4
 * Handles OS & Theme switching, M3 pointer ripples, Android haptics, Dynamic Island toasts,
 * strict XSS HTML escaping, custom vector SVG brand icons, and animated radial SVG gauges.
 */

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeDataImageUrl(url) {
  const s = String(url || '').trim();
  return /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(s) ? s : '';
}

export function triggerHaptic(ms = 10) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {}
}

export function detectDefaultOs() {
  if (typeof navigator === 'undefined') return 'pixel';
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod|Macintosh/i.test(ua) ? 'cupertino' : 'pixel';
}

export function initNativeShell(options = {}) {
  if (typeof document === 'undefined') return null;

  const appId = options.appId || 'revenue-app';
  const osKey = `rev_ui_os_${appId}`;
  const themeKey = `rev_ui_theme_${appId}`;

  let currentOs = localStorage.getItem(osKey) || options.defaultOs || detectDefaultOs();
  let currentTheme = localStorage.getItem(themeKey) || options.defaultTheme || 'dark';

  const applyAttrs = () => {
    document.documentElement.setAttribute('data-os', currentOs);
    document.documentElement.setAttribute('data-theme', currentTheme);
  };
  applyAttrs();

  if (options.accentColor) {
    document.documentElement.style.setProperty('--ap-accent', options.accentColor);
  }
  if (options.accentInk) {
    document.documentElement.style.setProperty('--ap-accent-ink', options.accentInk);
  }

  // Mount live iOS / Pixel & Dark / Light switcher if slot exists
  const switchHost = document.getElementById(options.switchMountId || 'native-os-switch');
  const renderSwitch = () => {
    if (!switchHost) return;
    switchHost.innerHTML = `
      <div class="ap-switch-capsule" title="Switch Native UI Style (iOS Cupertino vs Google Pixel Material 3)">
        <button type="button" class="ap-capsule-btn ${currentOs === 'cupertino' ? 'active' : ''}" data-set-os="cupertino" aria-label="iOS Cupertino Style">iOS</button>
        <button type="button" class="ap-capsule-btn ${currentOs === 'pixel' ? 'active' : ''}" data-set-os="pixel" aria-label="Google Pixel Style">Pixel</button>
        <button type="button" class="ap-capsule-btn" data-toggle-theme="1" aria-label="Toggle Dark or Light Theme">${currentTheme === 'dark' ? '☀️' : '🌙'}</button>
      </div>
    `;
    switchHost.querySelectorAll('[data-set-os]').forEach((btn) => {
      btn.addEventListener('click', () => {
        triggerHaptic(8);
        currentOs = btn.getAttribute('data-set-os');
        localStorage.setItem(osKey, currentOs);
        applyAttrs();
        renderSwitch();
        showNativeToast(`Switched to ${currentOs === 'cupertino' ? 'Apple iOS 18' : 'Google Pixel M3'} UI`, 'info');
      });
    });
    const tBtn = switchHost.querySelector('[data-toggle-theme]');
    if (tBtn) {
      tBtn.addEventListener('click', () => {
        triggerHaptic(8);
        currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
        localStorage.setItem(themeKey, currentTheme);
        applyAttrs();
        renderSwitch();
      });
    }
  };
  renderSwitch();

  // Material 3 pointer-origin touch ripples + light haptics across native buttons
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('.ap-btn, .ap-chip, .ap-dock-btn');
    if (!btn) return;
    triggerHaptic(6);
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const wave = document.createElement('span');
    wave.className = 'ap-ripple-wave';
    wave.style.width = `${size}px`;
    wave.style.height = `${size}px`;
    wave.style.left = `${e.clientX - rect.left - size / 2}px`;
    wave.style.top = `${e.clientY - rect.top - size / 2}px`;
    btn.appendChild(wave);
    setTimeout(() => wave.remove(), 580);
  });

  // Wire bottom dock / tab buttons cleanly with ARIA state
  const dockButtons = document.querySelectorAll('[data-tab]');
  dockButtons.forEach((btn) => {
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', btn.classList.contains('active') ? 'true' : 'false');
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-tab');
      document.querySelectorAll('[data-tab]').forEach((b) => {
        const isAct = b.getAttribute('data-tab') === target;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
      document.querySelectorAll('.ap-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${target}`));
      if (typeof options.onTabChange === 'function') options.onTabChange(target);
    });
  });

  return {
    getOs: () => currentOs,
    getTheme: () => currentTheme
  };
}

export function showNativeToast(message, tone = 'success') {
  if (typeof document === 'undefined') return;
  let root = document.getElementById('ap-toast-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'ap-toast-root';
    root.className = 'ap-toast-root';
    root.setAttribute('aria-live', 'polite');
    document.body.appendChild(root);
  }
  const dotColor = tone === 'warn' ? '#f59e0b' : tone === 'info' ? '#60a5fa' : '#10b981';
  const toast = document.createElement('div');
  toast.className = 'ap-toast';
  toast.innerHTML = `<span style="width:8px;height:8px;border-radius:50%;background:${dotColor};display:inline-block;flex-shrink:0;"></span><span>${escapeHtml(message)}</span>`;
  root.appendChild(toast);
  setTimeout(() => toast.remove(), 2600);
}

export function animateMetric(el, targetValue, prefix = '', suffix = '') {
  if (!el) return;
  const target = Number(targetValue || 0);
  if (typeof requestAnimationFrame === 'undefined') {
    el.textContent = `${prefix}${target.toLocaleString('en-IN')}${suffix}`;
    return;
  }
  const start = performance.now();
  const duration = 380;
  const step = (now) => {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    const val = Math.round(target * eased);
    el.textContent = `${prefix}${val.toLocaleString('en-IN')}${suffix}`;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/**
 * Render multi-layer Apple/Pixel style vector SVG emblem for each app category.
 */
export function renderBrandIconSvg(variant = 'utility', accent = '#10b981') {
  const glyphs = {
    voice: `<path d="M21 12a4 4 0 0 0-8 0v6a4 4 0 0 0 8 0v-6Z" fill="#fff"/><path d="M10 18a7 7 0 0 0 14 0M17 25v4" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none"/>`,
    clipboard: `<rect x="11" y="10" width="14" height="17" rx="3" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M15 8h6a2 2 0 0 1 2 2H13a2 2 0 0 1 2-2Z" fill="#fff"/><path d="M15 16h6M15 20h4" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`,
    receipt: `<path d="M11 8h14v19l-2.5-1.8L20 27l-2.5-1.8L15 27l-2.5-1.8L11 27V8Z" fill="none" stroke="#fff" stroke-width="2.1"/><path d="M14.5 14h7M14.5 18h5" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`,
    notification: `<path d="M18 9a6 6 0 0 0-6 6v4l-2 2.5h16L24 19v-4a6 6 0 0 0-6-6Z" fill="none" stroke="#fff" stroke-width="2.1"/><path d="M15.8 24.5a2.4 2.4 0 0 0 4.4 0" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/>`,
    cashpulse: `<circle cx="18" cy="18" r="9" fill="none" stroke="#fff" stroke-width="2.1"/><path d="M14 19l3-3 2.5 2.5 4-4.5" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
    timer: `<circle cx="18" cy="19.5" r="8.5" fill="none" stroke="#fff" stroke-width="2.1"/><path d="M15 8h6M18 19.5V15m0 4.5l3.5 2" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
    mileage: `<path d="M10 23.5h16M12 20l2.2-6.5h7.6L24 20" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><circle cx="14" cy="23.5" r="2.2" fill="#fff"/><circle cx="22" cy="23.5" r="2.2" fill="#fff"/>`
  };
  const safeVariant = Object.prototype.hasOwnProperty.call(glyphs, variant) ? variant : 'cashpulse';
  const inner = glyphs[safeVariant];
  return `<svg viewBox="0 0 36 36" width="42" height="42" aria-hidden="true">
    <defs>
      <linearGradient id="ap-g-${safeVariant}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${escapeHtml(accent)}" />
        <stop offset="100%" stop-color="#1d4ed8" />
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="36" height="36" rx="10" fill="url(#ap-g-${safeVariant})" />
    <rect x="1" y="1" width="34" height="34" rx="9" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1" />
    ${inner}
  </svg>`;
}

/**
 * Render animated circular radial SVG gauge for hero status cards.
 */
export function renderHeroGaugeSvg({ percent = 100, label = 'PRO', accentColor = '#10b981' }) {
  const clamped = Math.max(0, Math.min(100, Number(percent)));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return `<svg viewBox="0 0 60 60" width="60" height="60" aria-label="${escapeHtml(label)}">
    <circle cx="30" cy="30" r="${r}" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="5" />
    <circle cx="30" cy="30" r="${r}" fill="none" stroke="${escapeHtml(accentColor)}" stroke-width="5"
      stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
      transform="rotate(-90 30 30)" />
    <text x="30" y="34" text-anchor="middle" fill="currentColor" font-size="11" font-weight="800">${escapeHtml(label)}</text>
  </svg>`;
}
