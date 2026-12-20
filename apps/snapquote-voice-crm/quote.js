import { minor, basisPoints, roundedShare } from '../../shared/money.js';

export function totals(items, { currency, taxRate, discount, advance }) {
  if (!items.length || items.some(item => !item.desc.trim())) throw new Error('Add a description for each item.');
  const subtotal = items.reduce((sum, item) => sum + minor(item.amount, 'Item price'), 0);
  if (!Number.isSafeInteger(subtotal) || subtotal > 999999999999) throw new Error('Check the invoice amount.');
  const off = minor(discount || 0, 'Discount', { zero: true });
  const paid = minor(advance || 0, 'Advance', { zero: true });
  const rate = basisPoints(taxRate || 0, 'Tax rate');
  if (off > subtotal) throw new Error('Discount cannot exceed the subtotal.');
  const tax = roundedShare(subtotal - off, rate);
  const total = subtotal - off + tax;
  if (paid > total) throw new Error('Advance cannot exceed the invoice total.');
  return { currency, taxRate: rate / 100, discount: off / 100, advance: paid / 100,
    subtotal: subtotal / 100, taxAmt: tax / 100, total: total / 100, balance: (total - paid) / 100 };
}

export function parseQuote(text) {
  const raw = text.trim();
  if (/-\s*[$₹€]?\s*\d+(?:\.\d+)?\s*(?:%|percent|advance)/i.test(raw)) throw new Error('Use non-negative rates and amounts.');
  const currency = /\$|\busd\b|\bdollars?\b/i.test(raw) ? '$' : /€|\beur\b/i.test(raw) ? '€' : '₹';
  const client = raw.match(/\bfor\s+([^,\d+₹$€]+)/i)?.[1].trim() || '';
  const phone = raw.match(/(?:^|[\s,])(\+?\d[\d -]{8,15}\d)(?=,|\s|$)/)?.[1];
  const digits = phone?.replace(/\D/g, '') || '';
  const tax = raw.match(/(\d+(?:\.\d+)?)\s*(?:%|percent\b)/i);
  const rest = raw.replace(phone || '', '').replace(tax?.[0] || '', '').replace(/(\d),(?=\d{2,3}(?:,|\.|\s|$))/g, '$1');
  const advance = rest.match(/(?:[$₹€]?\s*(\d+(?:\.\d+)?)\s*advance\b|\badvance\s*(?:of\s*)?[$₹€]?\s*(\d+(?:\.\d+)?))/i);
  const priceText = rest.replace(advance?.[0] || '', '');
  const price = priceText.match(/(?:[$₹€]|\b(?:rs\.?|inr|usd|eur|rupees))\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:rupees|rs|inr|usd|dollars|eur)\b/i);
  const amounts = priceText.match(/\d+(?:\.\d+)?/g) || [];
  if (amounts.length !== 1 || /-\s*[₹$€]?\s*\d/.test(priceText)) {
    throw new Error('Give one total price in digits, or enter the line items manually.');
  }
  const amount = minor(price?.[1] || price?.[2] || amounts[0], 'Quote amount') / 100;
  const desc = priceText.split(/\bfor\b/i)[0].replace(price?.[0] || amounts[0], '').replace(/[ ,+]+$/, '').trim();
  if (!desc) throw new Error('Include a service description.');
  return { client, phone: digits.length === 10 ? '91' + digits : digits,
    currency, taxRate: basisPoints(tax?.[1] || 0, 'Tax rate') / 100,
    advance: minor(advance?.[1] || advance?.[2] || 0, 'Advance', { zero: true }) / 100,
    day: raw.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i)?.[1] || '',
    items: [{ desc, amount }] };
}

export function paymentLink(business, currency, amount, note) {
  if (!business.name?.trim() || !Number.isFinite(amount) || amount <= 0 ||
      Number(amount.toFixed(2)) !== amount) return '';
  if (currency === 'INR' || currency === '₹') {
    if (!/^[\w.-]{2,200}@[a-z\d.-]{2,64}$/i.test(business.upiId)) return '';
    const encode = encodeURIComponent;
    return `upi://pay?pa=${encode(business.upiId)}&pn=${encode(business.name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encode(note)}`;
  }
  if (currency !== '$' && currency !== 'USD') return '';
  try {
    const url = new URL(business.stripeUrl);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function recentPayments(transactions) {
  const rows = transactions.filter(tx => tx.appId === 'snapquote-voice-crm' && tx.kind === 'cash' &&
    ['invoice_paid', 'direct_upi_pos', 'direct_usd_pos'].includes(tx.channel));
  const total = currency => rows.filter(tx => tx.currency === currency)
    .reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;
  return { transactions: rows, totalInr: total('INR'), totalUsd: total('USD') };
}

export function outstanding(quotes) {
  const pending = {};
  for (const quote of quotes) {
    if (quote.status === 'Paid' || !(quote.balance > 0)) continue;
    pending[quote.currency] = (pending[quote.currency] || 0) + Math.round(quote.balance * 100);
  }
  return Object.entries(pending).map(([currency, cents]) => currency + (cents / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })).join(' · ') || '—';
}
