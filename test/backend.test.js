"use strict";
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const { createService, computeBill, memoryStore, tableSignature } = require("../api/_core");

const env = { KITCHEN_KEY: "kitchen-secret", TABLE_SECRET: "table-secret",
  SHOP_CONFIG_JSON: JSON.stringify({ shopId: "test-shop", name: "Test Mess",
    upi: "test@okhdfcbank", gst: 5, menu: [
      { id: 1, name: "Dosa", price: 90, cat: "Tiffin", type: "veg" },
      { id: 2, name: "Biryani", price: 220, cat: "Biryani", type: "nonveg" },
      { id: 3, name: "Sold", price: 10, cat: "X", type: "veg", soldOut: true } ] }) };
const svc = () => createService({ env, store: memoryStore() });
const sig = t => tableSignature("table-secret", "test-shop", t);

test("server bill ignores client price tampering", async () => {
  const s = svc();
  const r = await s.createOrder({ table: "5", sig: sig("5"),
    items: [{ id: 1, qty: 2, price: 1 }, { id: 2, qty: 1, price: 1 }], total: 3 });
  assert.equal(r.order.sub, 400);
  assert.equal(r.order.total, 420); // 400 + 5% GST, not client-sent 3
});
test("computeBill paise math 540+5%=567", () => {
  const b = computeBill([{ id: 1, name: "A", price: 220 }, { id: 2, name: "B", price: 320 }],
    [{ id: 1, qty: 1 }, { id: 2, qty: 1 }], 5);
  assert.equal(b.total, 567);
});
test("rejects sold out, unknown, bad qty, unsigned table", async () => {
  const s = svc();
  await assert.rejects(s.createOrder({ table: "5", sig: sig("5"), items: [{ id: 3, qty: 1 }] }), /sold out/);
  await assert.rejects(s.createOrder({ table: "5", sig: sig("5"), items: [{ id: 99, qty: 1 }] }), /unknown/);
  await assert.rejects(s.createOrder({ table: "5", sig: sig("5"), items: [{ id: 1, qty: 21 }] }), /qty/);
  await assert.rejects(s.createOrder({ table: "5", sig: "bad", items: [{ id: 1, qty: 1 }] }), /signature/);
  await assert.rejects(s.createOrder({ table: "6", sig: sig("5"), items: [{ id: 1, qty: 1 }] }), /signature/);
});
test("kitchen auth fail-closed + status lifecycle", async () => {
  const s = svc();
  const r = await s.createOrder({ table: "5", sig: sig("5"), items: [{ id: 1, qty: 1 }] });
  await assert.rejects(s.listOrders({}), /invalid kitchen/);
  await assert.rejects(s.setStatus({ "x-kitchen-key": "wrong" }, r.order.id, "paid_verified"), /invalid/);
  const noKey = createService({ env: {}, store: memoryStore() });
  await assert.rejects(noKey.listOrders({ "x-kitchen-key": "x" }), /not configured/);
  const h = { "x-kitchen-key": "kitchen-secret" };
  assert.equal((await s.listOrders(h)).length, 1);
  await assert.rejects(s.setStatus(h, r.order.id, "served"), /cannot move/);
  assert.equal((await s.setStatus(h, r.order.id, "paid_verified")).status, "paid_verified");
  assert.equal((await s.setStatus(h, r.order.id, "preparing")).status, "preparing");
  assert.equal((await s.setStatus(h, r.order.id, "served")).status, "served");
});
test("customer token gates status + claim", async () => {
  const s = svc();
  const r = await s.createOrder({ table: "5", sig: sig("5"), items: [{ id: 1, qty: 1 }] });
  await assert.rejects(s.getOrder(r.order.id, "wrong"), /token/);
  assert.equal((await s.claimPaid(r.order.id, r.customerToken)).status, "payment_claimed");
  assert.equal((await s.getOrder(r.order.id, r.customerToken)).status, "payment_claimed");
});
test("razorpay webhook auto-verifies, bad signature rejected", async () => {
  const e2 = { ...env, RAZORPAY_KEY_ID: "rzp_test_x", RAZORPAY_KEY_SECRET: "sec",
    RAZORPAY_WEBHOOK_SECRET: "whsec" };
  const fetchImpl = async () => ({ ok: true, json: async () => ({ id: "order_rzp1" }) });
  const s = createService({ env: e2, store: memoryStore(), fetchImpl });
  const r = await s.createOrder({ table: "5", sig: sig("5"), items: [{ id: 1, qty: 1 }] });
  assert.equal(r.razorpay.orderId, "order_rzp1");
  const raw = JSON.stringify({ event: "payment.captured",
    payload: { payment: { entity: { id: "pay_1", order_id: "order_rzp1" } } } });
  const good = crypto.createHmac("sha256", "whsec").update(raw).digest("hex");
  await assert.rejects(s.handleWebhook({ "x-razorpay-signature": "bad" }, raw), /signature/);
  assert.deepEqual(await s.handleWebhook({ "x-razorpay-signature": good }, raw),
    { ok: true, matched: true });
  assert.equal((await s.getOrder(r.order.id, r.customerToken)).status, "paid_verified");
});
test("cashfree webhook auto-verifies", async () => {
  const e2 = { ...env, CASHFREE_WEBHOOK_SECRET: "cfsec" };
  const s = createService({ env: e2, store: memoryStore() });
  const r = await s.createOrder({ table: "5", sig: sig("5"), items: [{ id: 1, qty: 1 }] });
  const raw = JSON.stringify({ type: "PAYMENT_SUCCESS_WEBHOOK",
    data: { order: { order_id: r.order.id }, payment: { cf_payment_id: 123 } } });
  const ts = "1700000000";
  const signature = crypto.createHmac("sha256", "cfsec").update(ts + raw).digest("base64");
  await assert.rejects(s.handleWebhook(
    { "x-webhook-signature": "bad", "x-webhook-timestamp": ts }, raw), /signature/);
  assert.equal((await s.handleWebhook(
    { "x-webhook-signature": signature, "x-webhook-timestamp": ts }, raw)).matched, true);
  assert.equal((await s.getOrder(r.order.id, r.customerToken)).status, "paid_verified");
});
test("table token requires kitchen key", () => {
  const s = svc();
  assert.throws(() => s.tableToken({}, "5"), /invalid kitchen/);
  assert.equal(s.tableToken({ "x-kitchen-key": "kitchen-secret" }, "5").sig, sig("5"));
});
