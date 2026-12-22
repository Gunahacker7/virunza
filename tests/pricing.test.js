import test from 'node:test';
import assert from 'node:assert/strict';
import { upiLink, billTotals, tableUrl, formatInr, formatMoney, getCurrencyMeta } from '../shared/pricing.js';

test('upiLink encodes merchant, amount, INR currency, and note', () => {
  const link = upiLink({
    pa: 'anbumess@okhdfcbank',
    pn: 'Anbu Mess',
    am: 367.5,
    tn: 'Table 5 order',
  });
  assert.ok(link.startsWith('upi://pay?'));
  const parsed = new URL(link);
  assert.equal(parsed.searchParams.get('pa'), 'anbumess@okhdfcbank');
  assert.equal(parsed.searchParams.get('pn'), 'Anbu Mess');
  assert.equal(parsed.searchParams.get('am'), '367.50');
  assert.equal(parsed.searchParams.get('cu'), 'INR');
  assert.equal(parsed.searchParams.get('tn'), 'Table 5 order');
});

test('billTotals computes subtotal, GST, and total accurately', () => {
  const res = billTotals(
    [
      { price: 90, qty: 1 },
      { price: 220, qty: 1 },
      { price: 40, qty: 1 },
    ],
    5
  );
  assert.deepEqual(res, { sub: 350, gst: 17.5, total: 367.5 });
});

test('billTotals clamps invalid negative quantities and GST', () => {
  const res = billTotals([{ price: 100, qty: -2 }, { price: 80, qty: 2 }], -5);
  assert.deepEqual(res, { sub: 160, gst: 0, total: 160 });
});

test('tableUrl attaches table or room query param preserving existing base', () => {
  const url = tableUrl('https://anbumess.cloud.run/?lang=en', 5);
  assert.equal(url, 'https://anbumess.cloud.run/?lang=en&table=5');
  const roomUrl = tableUrl('https://anbumess.cloud.run/hotel-demo', 204, 'room');
  assert.equal(roomUrl, 'https://anbumess.cloud.run/hotel-demo?room=204');
});

test('formatInr and formatMoney format regional currencies cleanly', () => {
  assert.equal(formatInr(368), '₹368');
  assert.equal(formatInr(1250), '₹1,250');
  assert.equal(formatInr(367.5), '₹367.5');
  assert.equal(formatMoney(24, 'USD'), '$24');
  assert.equal(formatMoney(24.5, 'GBP'), '£24.50');
  assert.equal(formatMoney(180, 'AED'), 'AED 180');
  assert.equal(getCurrencyMeta('GBP').taxLabel, 'VAT');
  assert.equal(getCurrencyMeta('USD').taxLabel, 'Sales Tax');
});
