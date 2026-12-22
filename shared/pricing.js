/**
 * Pure shared pricing, UPI intent, and table QR URL helpers.
 */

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

export function billTotals(lines, gstPct = 5) {
  const pct = Math.max(0, Math.min(28, Number(gstPct) || 0));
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

export function tableUrl(base, table) {
  const fallback = typeof window !== 'undefined' ? window.location.origin + '/' : 'https://example.com/';
  let u;
  try {
    u = new URL(base || fallback);
  } catch {
    u = new URL(fallback);
  }
  const cleanTable = String(table || '1').trim();
  u.searchParams.set('table', cleanTable);
  return u.toString();
}

export function formatInr(amount) {
  const n = Number(amount) || 0;
  return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: n % 1 === 0 ? 0 : 2 });
}
