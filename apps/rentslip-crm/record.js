import { minor, inr } from '../../shared/money.js';

export function localDate(now = new Date()) {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
}

function dateLabel(iso, monthOnly = false) {
  const full = monthOnly ? iso + '-01' : iso;
  const date = new Date(full + 'T00:00:00Z');
  if (!/^\d{4}-\d\d-\d\d$/.test(full) || isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== full) {
    throw new Error('Choose a valid ' + (monthOnly ? 'rent month.' : 'calendar date.'));
  }
  return date.toLocaleDateString('en-IN', { timeZone: 'UTC', day: monthOnly ? undefined : 'numeric', month: 'long', year: 'numeric' });
}

export function rentRecord(data, today = localDate()) {
  const field = name => String(data[name] ?? '').trim().replace(/\s+/g, ' ');
  const tenant = field('tenant'), owner = field('owner'), property = field('property');
  if (!tenant || !owner || !property) throw new Error('Enter the tenant, landlord and rental address.');
  const amount = minor(data.amount, 'Rent');
  const month = dateLabel(data.period, true);
  const paid = data.status === 'paid';
  if (!['due', 'paid'].includes(data.status)) throw new Error('Select the payment status.');
  const date = dateLabel(data.date);
  if (paid && data.date > today) throw new Error('A payment date cannot be in the future.');
  if (paid && !['UPI', 'Bank transfer', 'Cash', 'Cheque', 'Other'].includes(data.method)) throw new Error('Select a payment method.');
  const raw = field('phone');
  let phone = raw.replace(/[\s()-]/g, '');
  if (/^\d{10}$/.test(phone)) phone = '91' + phone;
  if (raw && !/^\+?[1-9]\d{9,14}$/.test(phone)) throw new Error('Enter a 10-digit Indian phone number or include a country code.');
  return { tenant, owner, property, amount, month, date, paid, phone: phone.replace(/^\+/, ''),
    method: paid ? data.method : '', reference: paid ? field('reference') : '',
    key: JSON.stringify([tenant.toLowerCase(), property.toLowerCase(), data.period]) };
}

export function saveRent(records, input, id, today) {
  const entry = rentRecord(input, today);
  const same = records.find(item => rentRecord(item.input, today).key === entry.key);
  if (same?.input.status === 'paid') throw new Error('A receipt already exists for this tenant, address and month. Open it from Records.');
  const saved = { id: same?.id || id, input: { ...input, reference: entry.reference, method: entry.method } };
  return [saved, ...records.filter(item => item !== same)];
}

export function rentMessage(r, id) {
  if (r.paid && !id) throw new Error('Save the receipt before sharing it.');
  return [
    r.paid ? 'Rent receipt ' + id : 'Rent reminder',
    'Hi ' + r.tenant + ',',
    r.paid ? 'I received ' + inr(r.amount) + ' on ' + r.date + ' by ' + r.method + ' for ' + r.month + '.'
      : 'Your rent of ' + inr(r.amount) + ' for ' + r.month + ' is due on ' + r.date + '. Please let me know once paid.',
    r.property, r.reference && 'Reference ' + r.reference, r.owner
  ].filter(Boolean).join('\n');
}
