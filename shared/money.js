// Amounts use integer minor units. Rates use basis points.
export function minor(value, label = 'Amount', { zero = false } = {}) {
  const raw = String(value ?? '').trim();
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(raw)) {
    throw new Error('Enter ' + label.toLowerCase() + ' with up to 10 digits and 2 decimal places.');
  }
  const [whole, fraction = ''] = raw.split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!zero && amount === 0) throw new Error(label + ' must be greater than zero.');
  return amount;
}

export function basisPoints(value, name) {
  const rate = minor(value, name, { zero: true });
  if (rate > 10000) throw new Error(name + ' must be between 0 and 100%.');
  return rate;
}

export function roundedShare(amount, rate, denominator = 10000) {
  // Round half up once, including for large values whose intermediate product exceeds 2^53.
  const divisor = BigInt(denominator);
  return Number((BigInt(amount) * BigInt(rate) + divisor / 2n) / divisor);
}

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
export const inr = paise => rupees.format(paise / 100);
