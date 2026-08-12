/** Money is stored as integer minor units so nothing ever drifts by a cent. */

const ZERO_DECIMAL = new Set([
  'BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG',
  'RWF', 'UGX', 'UYI', 'VND', 'VUV', 'XAF', 'XOF', 'XPF',
]);
const THREE_DECIMAL = new Set(['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND']);

export function decimalsFor(currency: string): number {
  const c = currency.toUpperCase();
  if (ZERO_DECIMAL.has(c)) return 0;
  if (THREE_DECIMAL.has(c)) return 3;
  return 2;
}

export function minorFactor(currency: string): number {
  return 10 ** decimalsFor(currency);
}

/** "12.34" -> 1234 for a 2-decimal currency. Returns 0 for unparseable input. */
export function parseAmount(input: string, currency: string): number {
  const cleaned = input.replace(/[^0-9.,-]/g, '').replace(/,/g, '.');
  const value = Number.parseFloat(cleaned);
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * minorFactor(currency));
}

export function toMajor(amountMinor: number, currency: string): number {
  return amountMinor / minorFactor(currency);
}

/** Plain digits, no symbol — for text inputs. */
export function editableAmount(amountMinor: number, currency: string): string {
  const d = decimalsFor(currency);
  return (amountMinor / minorFactor(currency)).toFixed(d);
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function formatter(currency: string, compact: boolean): Intl.NumberFormat {
  const key = `${currency}|${compact}`;
  let f = formatterCache.get(key);
  if (!f) {
    const d = decimalsFor(currency);
    try {
      f = new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency,
        minimumFractionDigits: compact ? 0 : d,
        maximumFractionDigits: d,
        currencyDisplay: 'narrowSymbol',
      });
    } catch {
      // Unknown / non-ISO code: fall back to a plain number with the code appended.
      f = new Intl.NumberFormat(undefined, {
        minimumFractionDigits: compact ? 0 : d,
        maximumFractionDigits: d,
      });
    }
    formatterCache.set(key, f);
  }
  return f;
}

export function formatMoney(amountMinor: number, currency: string, opts: { compact?: boolean } = {}): string {
  const major = toMajor(amountMinor, currency);
  const compact = Boolean(opts.compact) && Number.isInteger(major);
  const f = formatter(currency, compact);
  const out = f.format(major);
  return f.resolvedOptions().style === 'currency' ? out : `${out} ${currency}`;
}

export function currencySymbol(currency: string): string {
  try {
    const parts = new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value ?? currency;
  } catch {
    return currency;
  }
}

/**
 * Splits a total across n parts without losing or inventing a minor unit.
 * The remainder is handed out one unit at a time to the earliest parts.
 */
export function splitEvenly(totalMinor: number, parts: number): number[] {
  if (parts <= 0) return [];
  const base = Math.trunc(totalMinor / parts);
  let remainder = totalMinor - base * parts;
  const step = remainder >= 0 ? 1 : -1;
  return Array.from({ length: parts }, () => {
    let v = base;
    if (remainder !== 0) {
      v += step;
      remainder -= step;
    }
    return v;
  });
}

export const COMMON_CURRENCIES = [
  'AED', 'AUD', 'BHD', 'CAD', 'CHF', 'CNY', 'DKK', 'EGP', 'EUR', 'GBP',
  'HKD', 'IDR', 'INR', 'JPY', 'KWD', 'LKR', 'MYR', 'NOK', 'NZD', 'OMR',
  'PHP', 'PKR', 'QAR', 'SAR', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
];
