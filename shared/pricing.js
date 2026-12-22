/**
 * Pure shared pricing, multi-currency formatting, UPI intent, and QR URL helpers.
 */

export const CURRENCIES = {
  INR: { code: 'INR', symbol: '₹', locale: 'en-IN', taxLabel: 'GST', defaultTaxPct: 5 },
  USD: { code: 'USD', symbol: '$', locale: 'en-US', taxLabel: 'Sales Tax', defaultTaxPct: 8.25 },
  GBP: { code: 'GBP', symbol: '£', locale: 'en-GB', taxLabel: 'VAT', defaultTaxPct: 20 },
  CAD: { code: 'CAD', symbol: 'CA$', locale: 'en-CA', taxLabel: 'HST', defaultTaxPct: 13 },
  AED: { code: 'AED', symbol: 'AED ', locale: 'en-AE', taxLabel: 'VAT', defaultTaxPct: 5 },
  SGD: { code: 'SGD', symbol: 'S$', locale: 'en-SG', taxLabel: 'GST', defaultTaxPct: 9 },
  EUR: { code: 'EUR', symbol: '€', locale: 'en-IE', taxLabel: 'VAT', defaultTaxPct: 10 },
};

export function getCurrencyMeta(code = 'INR') {
  const key = String(code || 'INR').trim().toUpperCase();
  return CURRENCIES[key] || CURRENCIES.INR;
}

export function upiLink({ pa, pn, am, tn }) {
  const safePa = String(pa || '').trim();
  const safePn = String(pn || 'Restaurant').trim();
  const amount = Math.max(0, Number(am) || 0).toFixed(2);
  const q = new URLSearchParams({
    pa: safePa,
    pn: safePn,
    am: amount,
    cu: 'INR',
    tn: String(tn || 'Food order').trim(),
  });
  return `upi://pay?${q.toString()}`;
}

export function billTotals(lines, taxPct = 5) {
  const pct = Math.max(0, Math.min(28, Number(taxPct) || 0));
  const sub = lines.reduce((sum, l) => {
    const price = Math.max(0, Number(l.price) || 0);
    const qty = Math.max(0, Math.floor(Number(l.qty) || 0));
    return sum + price * qty;
  }, 0);
  const roundedSub = Math.round(sub * 100) / 100;
  const gst = Math.round(roundedSub * pct) / 100;
  const total = Math.round((roundedSub + gst) * 100) / 100;
  return { sub: roundedSub, gst, total };
}

export function tableUrl(base, table, paramName = 'table') {
  const fallback = typeof window !== 'undefined' ? window.location.origin + '/' : 'https://example.com/';
  let u;
  try {
    u = new URL(base || fallback);
  } catch {
    u = new URL(fallback);
  }
  const cleanTable = String(table || '1').trim();
  u.searchParams.set(paramName, cleanTable);
  return u.toString();
}

export function formatInr(amount) {
  const n = Number(amount) || 0;
  return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: n % 1 === 0 ? 0 : 2 });
}

export function formatMoney(amount, currencyCode = 'INR') {
  const meta = getCurrencyMeta(currencyCode);
  const n = Number(amount) || 0;
  if (meta.code === 'INR') return formatInr(n);
  return (
    meta.symbol +
    n.toLocaleString(meta.locale, {
      minimumFractionDigits: n % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
}
