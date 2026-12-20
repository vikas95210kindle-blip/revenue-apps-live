import { minor, basisPoints, roundedShare, inr } from '../../shared/money.js';

export function estimate({ amount, gst, tds, mode, base, supply }) {
  if (!['inclusive', 'extra'].includes(mode) || !['fee', 'gross'].includes(base) ||
      !['intra', 'inter'].includes(supply)) throw new Error('Check the calculation options.');
  const entered = minor(amount, 'Invoice amount');
  const g = basisPoints(gst, 'GST rate');
  const t = basisPoints(tds, 'TDS rate');
  const tax = roundedShare(entered, g, mode === 'inclusive' ? 10000 + g : 10000);
  const fee = mode === 'inclusive' ? entered - tax : entered;
  const total = fee + tax;
  const withheld = roundedShare(base === 'fee' ? fee : total, t);
  const central = Math.floor(tax / 2);
  return {
    fee, tax, total, withheld, expected: total - withheld,
    components: supply === 'inter' ? { IGST: tax } : { CGST: central, SGST: tax - central }
  };
}

export function summary(input, result = estimate(input)) {
  return [
    input.label?.trim() || 'Freelance invoice estimate',
    'Service fee ' + inr(result.fee),
    'GST (' + input.gst + '%) ' + inr(result.tax),
    ...Object.entries(result.components).map(([key, amount]) => key + ' ' + inr(amount)),
    'Invoice total ' + inr(result.total),
    'TDS (' + input.tds + '% of ' + (input.base === 'fee' ? 'fee' : 'total') + ') −' + inr(result.withheld),
    'Expected payment ' + inr(result.expected),
    'Estimate based on entered rates. Check the rates and withholding base before invoicing.'
  ].join('\n');
}
