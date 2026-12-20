export const byId = id => document.getElementById(id);
export const readFields = form => Object.fromEntries(new FormData(form));

export function notice(message, isError = false) {
  const bar = byId('notice');
  bar.textContent = message;
  bar.classList.toggle('error', isError);
  bar.hidden = false;
  clearTimeout(notice.timeout);
  notice.timeout = setTimeout(() => { bar.hidden = true; }, 5000);
}

export function setupDesk(key, renderList, afterDelete = () => {}) {
  if (location.protocol !== 'file:' && 'serviceWorker' in navigator && !window.Capacitor?.isNativePlatform?.()) {
    navigator.serviceWorker.register('./sw.js').catch(() => notice('Offline setup failed. Reconnect and reload.', true));
  }
  function showHistory(history) {
    byId('editor').hidden = history;
    byId('library').hidden = !history;
    byId('records').setAttribute('aria-pressed', String(history));
    if (history) refresh();
    window.scrollTo(0, 0);
  }
  function read() {
    const items = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(items)) throw new Error('Saved data is unavailable.');
    return items;
  }
  function write(items) {
    try { localStorage.setItem(key, JSON.stringify(items)); }
    catch { throw new Error('Unable to save. Check storage space or private browsing settings.'); }
  }
  function refresh() {
    try {
      renderList(read());
    } catch {
      byId('list').textContent = 'Cannot read local records. Check browser storage settings.';
    }
  }
  byId('records').onclick = () => showHistory(byId('library').hidden);
  byId('back').onclick = () => showHistory(false);
  byId('list').onclick = event => {
    const remove = event.target.closest('[data-remove]');
    if (!remove || !confirm('Delete this saved record from this device?')) return;
    try {
      write(read().filter(item => item.id !== remove.dataset.remove));
      afterDelete(remove.dataset.remove);
      refresh();
    } catch (error) { notice(error.message, true); }
  };
  return { showHistory, read, write };
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    notice('Copied to clipboard.');
  } catch {
    const area = byId('copy-fallback');
    area.hidden = false;
    area.value = text;
    area.focus();
    area.select();
    notice('Select and copy the text below.');
  }
}
