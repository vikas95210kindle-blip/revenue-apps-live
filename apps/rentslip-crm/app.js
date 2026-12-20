import { escapeHtml } from '../../shared/apple-pixel-ui.js';
import { byId, readFields, setupDesk, copyText, notice } from '../../shared/desk.js';
import { inr, minor } from '../../shared/money.js';
import { localDate, rentRecord, rentMessage, saveRent } from './record.js';

const form = byId('entry');
const fields = form.elements;
const desk = setupDesk('rentslip.records.v1', renderRecords, id => {
  if (savedId === id) clearForm();
});
let savedId = '';
let message = '';

function clearForm() {
  form.reset();
  fields.period.value = localDate().slice(0, 7);
  fields.date.value = localDate();
  preview();
}

function row(label, value) {
  return '<div><dt>' + label + '</dt><dd>' + escapeHtml(value) + '</dd></div>';
}

function preview(id = '') {
  savedId = id;
  const data = readFields(form);
  const paid = data.status === 'paid';
  byId('payment').hidden = !paid;
  byId('date-label').textContent = paid ? 'Payment date' : 'Due date';
  fields.date.max = paid ? localDate() : '';
  byId('save').textContent = paid ? 'Issue receipt' : 'Save reminder';
  byId('save').disabled = Boolean(id);
  byId('kind').textContent = paid ? 'Rent receipt · ' + (id || 'Draft') : 'Rent reminder';
  byId('sharing').hidden = true;
  byId('whatsapp').removeAttribute('href');
  byId('copy-fallback').hidden = true;
  byId('details').replaceChildren();
  byId('hint').textContent = paid && !id ? 'Issue a receipt only after confirming payment. Save it to enable sharing.'
    : 'Opening a draft shares the details with WhatsApp. Review before sending.';
  byId('hint').classList.add('no-print');
  byId('period').textContent = data.period || 'Select a month';
  byId('total').textContent = '₹0.00';
  message = '';
  try {
    byId('total').textContent = inr(minor(data.amount, 'Rent'));
    const r = rentRecord(data);
    byId('period').textContent = r.month;
    byId('description').textContent = paid ? 'Received from ' + r.tenant : 'Rent due from ' + r.tenant;
    byId('details').innerHTML = row('Address', r.property) + row('Landlord', r.owner) +
      row(paid ? 'Paid on' : 'Due on', r.date) + (paid ? row('Method', r.method) : '') +
      (r.reference ? row('Reference', r.reference) : '');
    if (paid && !id) return;
    if (!paid && desk.read().some(item => item.input.status === 'paid' && rentRecord(item.input).key === r.key)) {
      byId('hint').textContent = 'Rent already recorded as paid. Open the receipt in Records.';
      return;
    }
    message = rentMessage(r, id);
    byId('whatsapp').href = 'https://wa.me/' + r.phone + '?text=' + encodeURIComponent(message);
    byId('sharing').hidden = false;
  } catch (error) {
    byId('description').textContent = data.amount ? error.message : 'Enter rent and tenant details to preview.';
  }
}

function renderRecords(items) {
  byId('list').innerHTML = items.map(({ id, input }, index) => {
    const r = rentRecord(input);
    return `<section class="record">
      <div><strong>${escapeHtml(r.tenant)} · ${inr(r.amount)}</strong>
      <small>${r.paid ? 'Paid' : 'Due'} · ${r.month} · ${escapeHtml(id)}</small>
      <small>${escapeHtml(r.property)}</small></div>
      <button data-open="${index}">Open</button>
      ${r.paid ? '' : '<button data-pay="' + index + '">Record payment</button>'}
      <button data-remove="${escapeHtml(id)}">Delete</button>
    </section>`;
  }).join('');
}

byId('list').addEventListener('click', event => {
  const { open, pay } = event.target.dataset;
  if (open === undefined && pay === undefined) return;
  const item = desk.read()[open ?? pay];
  if (!item) return desk.showHistory(true);
  for (const [name, value] of Object.entries(item.input)) fields[name].value = value;
  if (pay !== undefined) {
    fields.status.value = 'paid';
    fields.date.value = localDate();
  }
  if (!fields.method.value) fields.method.value = 'UPI';
  desk.showHistory(false);
  preview(pay !== undefined ? '' : item.id);
  if (open !== undefined) byId('preview').focus();
});

form.addEventListener('input', () => preview());
form.addEventListener('submit', event => {
  event.preventDefault();
  if (savedId) return;
  try {
    const input = readFields(form);
    const next = saveRent(desk.read(), input, 'RS-' + Date.now().toString(36).toUpperCase());
    desk.write(next);
    preview(next[0].id);
    byId('preview').focus();
    notice(input.status === 'paid' ? 'Receipt saved on this device.' : 'Reminder saved. No message sent.');
  } catch (error) { notice(error.message, true); }
});
byId('copy').onclick = () => copyText(message);
byId('print').onclick = () => window.print();
byId('new').onclick = clearForm;
clearForm();
