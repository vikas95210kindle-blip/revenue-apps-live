import { escapeHtml } from '../../shared/apple-pixel-ui.js';
import { byId, readFields, setupDesk, copyText, notice } from '../../shared/desk.js';
import { inr } from '../../shared/money.js';
import { estimate, summary } from './estimate.js';

const form = byId('entry');
const desk = setupDesk('taxpilot.estimates.v1', renderRecords);

function preview() {
  const input = readFields(form);
  byId('sharing').hidden = true;
  byId('copy-fallback').hidden = true;
  byId('project').textContent = input.label.trim() || 'Invoice total less TDS';
  byId('hint').hidden = false;
  try {
    const result = estimate(input);
    const row = (label, value, style = '') =>
      '<div class="' + style + '"><dt>' + escapeHtml(label) + '</dt><dd>' + inr(value) + '</dd></div>';
    byId('net').textContent = inr(result.expected);
    byId('received').style.width = (100 * result.expected / result.total) + '%';
    byId('details').innerHTML = row('Service fee', result.fee) +
      row('GST (' + input.gst + '%)', result.tax) +
      Object.entries(result.components).map(([key, value]) => row(key, value, 'component')).join('') +
      row('Invoice total', result.total, 'rule') +
      row('TDS (' + input.tds + '%)', -result.withheld) + row('Payment', result.expected, 'final');
    byId('hint').textContent = 'TDS calculated on ' + (input.base === 'fee' ? 'the service fee.' : 'the invoice total.');
    byId('sharing').hidden = false;
    byId('copy').onclick = () => copyText(summary(input, result));
  } catch (error) {
    byId('received').style.width = '0';
    byId('net').textContent = '—';
    byId('details').replaceChildren();
    byId('hint').textContent = input.amount ? error.message : 'Enter your amount and rates. Use zero for any tax that does not apply.';
  }
}

function load(input) {
  for (const [key, value] of Object.entries(input)) form.elements[key].value = value;
  preview();
}

function renderRecords(items) {
  byId('list').innerHTML = items.map(({ input, id }, index) => {
    const result = estimate(input);
    return `<section class="record">
      <div><strong>${escapeHtml(input.label.trim() || 'Invoice')} · ${inr(result.expected)}</strong>
      <small>${new Date(Number(id)).toLocaleDateString('en-IN')} · GST ${escapeHtml(input.gst)}% · TDS ${escapeHtml(input.tds)}%</small></div>
      <button data-open="${index}">Open</button>
      <button data-remove="${escapeHtml(id)}">Delete</button>
    </section>`;
  }).join('');
}

byId('list').addEventListener('click', event => {
  const { open } = event.target.dataset;
  if (open === undefined) return;
  const item = desk.read()[open];
  if (!item) return desk.showHistory(true);
  desk.showHistory(false);
  load(item.input);
});
form.addEventListener('input', preview);
form.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const input = readFields(form);
    estimate(input);
    const records = desk.read();
    if (records.some(item => JSON.stringify(item.input) === JSON.stringify(input))) {
      return notice('This estimate is already saved.');
    }
    desk.write([{ id: String(Date.now()), input }, ...records]);
    byId('preview').focus();
    notice('Estimate saved on this device.');
  } catch (error) { notice(error.message, true); }
});
byId('sample').onclick = () => load({ label: 'Example · Design project', amount: '50000', mode: 'extra', gst: '18', tds: '10', supply: 'intra', base: 'fee' });
byId('clear').onclick = () => { form.reset(); preview(); };
byId('print').onclick = () => window.print();
preview();
