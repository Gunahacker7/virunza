"use strict";
/* Menu QR Pay backend v2 core (free-tier friendly).
   Runs as Vercel serverless functions. Storage: Upstash Redis REST
   (free tier) when UPSTASH_REDIS_REST_URL/TOKEN are set; otherwise an
   in-memory store (demo only — serverless instances do not share it).
   Prices are ALWAYS computed here from the server menu: client-sent
   prices/totals are ignored, so price tampering cannot change the bill.
   Payment auto-verification: Razorpay order + signed webhook, or
   Cashfree signed webhook. Without gateway keys, orders stay
   "awaiting_payment" until kitchen staff verify the UPI receipt and
   mark paid in the kitchen dashboard (honest manual mode). */
const crypto = require("crypto");

const DEMO_MENU = [
  {id:1,name:"Idli (2 pc) + Sambar",ta:"இட்லி + சாம்பார்",price:50,cat:"Tiffin",type:"veg"},
  {id:2,name:"Masala Dosa",ta:"மசாலா தோசை",price:90,cat:"Tiffin",type:"veg"},
  {id:3,name:"Pongal + Vadai",ta:"பொங்கல் + வடை",price:80,cat:"Tiffin",type:"veg"},
  {id:4,name:"Meals (Full)",ta:"முழு சாப்பாடு",price:140,cat:"Meals",type:"veg"},
  {id:5,name:"Chicken Biryani",ta:"சிக்கன் பிரியாணி",price:220,cat:"Biryani",type:"nonveg"},
  {id:6,name:"Mutton Biryani",ta:"மட்டன் பிரியாணி",price:320,cat:"Biryani",type:"nonveg"},
  {id:7,name:"Egg Fried Rice",ta:"முட்டை ஃப்ரைட் ரைஸ்",price:130,cat:"Chinese",type:"egg"},
  {id:8,name:"Chicken 65",ta:"சிக்கன் 65",price:190,cat:"Starters",type:"nonveg"},
  {id:9,name:"Paneer Butter Masala",ta:"பன்னீர் பட்டர் மசாலா",price:210,cat:"Starters",type:"veg"},
  {id:10,name:"Filter Coffee",ta:"ஃபில்டர் காபி",price:40,cat:"Beverages",type:"veg"},
  {id:11,name:"Fresh Lime Soda",ta:"எலுமிச்சை சோடா",price:60,cat:"Beverages",type:"veg"},
  {id:12,name:"Gulab Jamun (2 pc)",ta:"குலாப் ஜாமுன்",price:60,cat:"Desserts",type:"veg"},
];
const STATUSES = ["awaiting_payment","payment_claimed","paid_verified","preparing","served","cancelled"];
const TRANSITIONS = {
  awaiting_payment:["payment_claimed","paid_verified","cancelled"],
  payment_claimed:["paid_verified","cancelled"],
  paid_verified:["preparing","cancelled"],
  preparing:["served","cancelled"],
  served:[], cancelled:[],
};

function loadConfig(env) {
  let cfg = {};
  if (env.SHOP_CONFIG_JSON) { try { cfg = JSON.parse(env.SHOP_CONFIG_JSON); } catch (e) { cfg = {}; } }
  const menu = Array.isArray(cfg.menu) && cfg.menu.length ? cfg.menu : DEMO_MENU;
  return {
    shopId: String(cfg.shopId || env.SHOP_ID || "demo").slice(0, 40),
    name: String(cfg.name || "Anbu Mess").slice(0, 60),
    tamilName: String(cfg.tamilName || ""), tagline: String(cfg.tagline || ""),
    upi: String(cfg.upi || ""), wa: String(cfg.wa || "").replace(/\D/g, ""),
    gst: Math.min(28, Math.max(0, Number(cfg.gst ?? 5) || 0)),
    taxLabel: String(cfg.taxLabel || "GST").slice(0, 20),
    currency: String(cfg.currency || "₹").slice(0, 4),
    currencyCode: String(cfg.currencyCode || "INR").slice(0, 3),
    locale: String(cfg.locale || "en-IN").slice(0, 12),
    paymentLink: String(cfg.paymentLink || ""),
    menu: menu.map(cleanItem).filter(Boolean),
  };
}
function cleanItem(m) {
  if (!m || typeof m !== "object") return null;
  const price = Number(m.price);
  if (!Number.isFinite(price) || price <= 0 || price > 100000) return null;
  return { id: Number(m.id), name: String(m.name || "Item").slice(0, 80),
    ta: String(m.ta || "").slice(0, 80), price,
    cat: String(m.cat || "Specials").slice(0, 40),
    type: ["veg","nonveg","egg"].includes(m.type) ? m.type : "veg",
    emoji: String(m.emoji || "🍽️").slice(0, 4), desc: String(m.desc || "").slice(0, 160),
    rating: m.rating, mins: m.mins, pop: !!m.pop, mrp: m.mrp,
    soldOut: !!m.soldOut, grad: m.grad };
}
/* Money in paise (integers) — no float bill errors. */
function computeBill(menu, items, gstPct) {
  if (!Array.isArray(items) || !items.length || items.length > 50)
    throw httpErr(400, "items required (1-50 lines)");
  const byId = new Map(menu.map(m => [Number(m.id), m]));
  const lines = []; let subPaise = 0;
  for (const it of items) {
    const m = byId.get(Number(it && it.id));
    const qty = Number(it && it.qty);
    if (!m) throw httpErr(400, "unknown item id: " + (it && it.id));
    if (m.soldOut) throw httpErr(409, "sold out: " + m.name);
    if (!Number.isInteger(qty) || qty < 1 || qty > 20)
      throw httpErr(400, "qty must be 1-20 for " + m.name);
    const pricePaise = Math.round(m.price * 100);
    subPaise += pricePaise * qty;
    lines.push({ id: m.id, name: m.name, ta: m.ta, price: m.price, qty });
  }
  const gstPaise = Math.round(subPaise * gstPct / 100);
  return { lines, sub: subPaise / 100, gst: gstPaise / 100,
           total: (subPaise + gstPaise) / 100, totalPaise: subPaise + gstPaise };
}
function httpErr(status, message) { const e = new Error(message); e.status = status; return e; }
function hmacHex(secret, data) {
  return crypto.createHmac("sha256", secret).update(data).digest("hex");
}
function tableSignature(secret, shopId, table) {
  return hmacHex(secret, shopId + ":table:" + table);
}
function safeEqual(a, b) {
  const ba = Buffer.from(String(a || "")), bb = Buffer.from(String(b || ""));
  return ba.length === bb.length && ba.length > 0 && crypto.timingSafeEqual(ba, bb);
}
function verifyRazorpayWebhook(secret, rawBody, signature) {
  return !!secret && safeEqual(hmacHex(secret, rawBody), signature);
}
function verifyCashfreeWebhook(secret, timestamp, rawBody, signature) {
  if (!secret) return false;
  const expected = crypto.createHmac("sha256", secret)
    .update(String(timestamp) + rawBody).digest("base64");
  return safeEqual(expected, signature);
}

/* ---- storage adapters ---- */
function memoryStore() {
  let orders = [];
  return { kind: "memory",
    async getOrders() { return orders; },
    async setOrders(o) { orders = o.slice(0, 500); } };
}
function upstashStore(env, fetchImpl) {
  const base = env.UPSTASH_REDIS_REST_URL.replace(/\/$/, "");
  const headers = { Authorization: "Bearer " + env.UPSTASH_REDIS_REST_TOKEN,
                    "Content-Type": "application/json" };
  const key = "mqp:orders:" + (env.SHOP_ID || "demo");
  return { kind: "upstash",
    async getOrders() {
      const r = await fetchImpl(base + "/get/" + encodeURIComponent(key), { headers });
      if (!r.ok) throw httpErr(502, "storage read failed");
      const j = await r.json();
      try { return j.result ? JSON.parse(j.result) : []; } catch (e) { return []; }
    },
    async setOrders(o) {
      const r = await fetchImpl(base + "/set/" + encodeURIComponent(key),
        { method: "POST", headers, body: JSON.stringify(o.slice(0, 500)) });
      if (!r.ok) throw httpErr(502, "storage write failed");
    } };
}
function makeStore(env, fetchImpl) {
  return (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN)
    ? upstashStore(env, fetchImpl) : memoryStore();
}

/* ---- service ---- */
function createService({ env = {}, store, fetchImpl = fetch } = {}) {
  const config = loadConfig(env);
  store = store || makeStore(env, fetchImpl);
  const kitchenKey = env.KITCHEN_KEY || "";
  const tableSecret = env.TABLE_SECRET || "";

  function requireKitchen(headers) {
    if (!kitchenKey) throw httpErr(503, "KITCHEN_KEY not configured on server");
    if (!safeEqual(headers["x-kitchen-key"], kitchenKey))
      throw httpErr(401, "invalid kitchen key");
  }
  async function save(order) {
    const orders = await store.getOrders();
    const i = orders.findIndex(o => o.id === order.id);
    if (i >= 0) orders[i] = order; else orders.unshift(order);
    await store.setOrders(orders);
  }
  async function find(id) {
    return (await store.getOrders()).find(o => o.id === id) || null;
  }
  const publicOrder = o => ({ id: o.id, table: o.table, name: o.name,
    items: o.items, sub: o.sub, gst: o.gst, total: o.total,
    status: o.status, at: o.at, paymentMethod: o.paymentMethod });

  return {
    config, storeKind: store.kind,
    menuPayload() {
      const { menu, ...shop } = config;
      return { shop, menu, backend: true, storage: store.kind,
        gateway: env.RAZORPAY_KEY_ID ? "razorpay" : (config.paymentLink ? "payment_link" : "upi_manual"),
        signedTables: !!tableSecret };
    },
    async createOrder(body) {
      const table = String((body && body.table) || "");
      if (!/^\d{1,4}$/.test(table)) throw httpErr(400, "valid table number required");
      if (tableSecret && !safeEqual(body.sig, tableSignature(tableSecret, config.shopId, table)))
        throw httpErr(403, "invalid table QR signature — scan the table card again");
      const bill = computeBill(config.menu, body.items, config.gst);
      const customerToken = crypto.randomBytes(18).toString("hex");
      const order = {
        id: "ORD" + Date.now().toString(36).toUpperCase() + "-" +
            crypto.randomBytes(3).toString("hex").toUpperCase(),
        shopId: config.shopId, table,
        name: String(body.name || "").slice(0, 40),
        items: bill.lines, sub: bill.sub, gst: bill.gst, total: bill.total,
        status: "awaiting_payment", at: new Date().toISOString(),
        paymentMethod: env.RAZORPAY_KEY_ID ? "razorpay" : "upi_manual",
        tokenHash: crypto.createHash("sha256").update(customerToken).digest("hex"),
      };
      if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
        const auth = Buffer.from(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET).toString("base64");
        const r = await fetchImpl("https://api.razorpay.com/v1/orders", {
          method: "POST",
          headers: { Authorization: "Basic " + auth, "Content-Type": "application/json" },
          body: JSON.stringify({ amount: bill.totalPaise, currency: config.currencyCode,
            receipt: order.id, notes: { table, shop: config.name } }) });
        if (!r.ok) throw httpErr(502, "payment gateway order failed");
        const j = await r.json();
        order.razorpayOrderId = j.id;
      }
      await save(order);
      return { order: publicOrder(order), customerToken,
        razorpay: order.razorpayOrderId
          ? { keyId: env.RAZORPAY_KEY_ID, orderId: order.razorpayOrderId,
              amountPaise: bill.totalPaise, currency: config.currencyCode } : null,
        upi: config.upi || null };
    },
    async getOrder(id, token) {
      const o = await find(id);
      if (!o) throw httpErr(404, "order not found");
      const hash = crypto.createHash("sha256").update(String(token || "")).digest("hex");
      if (!safeEqual(hash, o.tokenHash)) throw httpErr(403, "invalid order token");
      return publicOrder(o);
    },
    async claimPaid(id, token) {
      const o = await find(id);
      if (!o) throw httpErr(404, "order not found");
      const hash = crypto.createHash("sha256").update(String(token || "")).digest("hex");
      if (!safeEqual(hash, o.tokenHash)) throw httpErr(403, "invalid order token");
      if (o.status === "awaiting_payment") { o.status = "payment_claimed"; await save(o); }
      return publicOrder(o);
    },
    async listOrders(headers) {
      requireKitchen(headers);
      return (await store.getOrders()).slice(0, 100).map(o => ({
        ...publicOrder(o), paymentId: o.paymentId || null }));
    },
    async setStatus(headers, id, status) {
      requireKitchen(headers);
      if (!STATUSES.includes(status)) throw httpErr(400, "unknown status");
      const o = await find(id);
      if (!o) throw httpErr(404, "order not found");
      if (o.status !== status && !TRANSITIONS[o.status].includes(status))
        throw httpErr(409, "cannot move " + o.status + " -> " + status);
      o.status = status; o.updatedAt = new Date().toISOString();
      await save(o);
      return publicOrder(o);
    },
    tableToken(headers, table) {
      requireKitchen(headers);
      if (!tableSecret) throw httpErr(503, "TABLE_SECRET not configured on server");
      const t = String(table || "");
      if (!/^\d{1,4}$/.test(t)) throw httpErr(400, "valid table number required");
      return { table: t, sig: tableSignature(tableSecret, config.shopId, t) };
    },
    async handleWebhook(headers, rawBody) {
      let payload; try { payload = JSON.parse(rawBody); }
      catch (e) { throw httpErr(400, "invalid JSON"); }
      /* Razorpay */
      if (headers["x-razorpay-signature"]) {
        if (!verifyRazorpayWebhook(env.RAZORPAY_WEBHOOK_SECRET, rawBody,
            headers["x-razorpay-signature"]))
          throw httpErr(401, "invalid webhook signature");
        const entity = payload.payload && payload.payload.payment &&
                       payload.payload.payment.entity;
        if (["payment.captured", "order.paid"].includes(payload.event) && entity) {
          const orders = await store.getOrders();
          const o = orders.find(x => x.razorpayOrderId === entity.order_id);
          if (o && o.status !== "paid_verified") {
            o.status = "paid_verified"; o.paymentId = entity.id;
            o.paymentMethod = "razorpay"; await save(o);
          }
          return { ok: true, matched: !!o };
        }
        return { ok: true, matched: false };
      }
      /* Cashfree */
      if (headers["x-webhook-signature"]) {
        if (!verifyCashfreeWebhook(env.CASHFREE_WEBHOOK_SECRET,
            headers["x-webhook-timestamp"], rawBody, headers["x-webhook-signature"]))
          throw httpErr(401, "invalid webhook signature");
        const data = payload.data || {};
        const orderId = data.order && data.order.order_id;
        if (/PAYMENT_SUCCESS/.test(payload.type || "") && orderId) {
          const o = await find(orderId);
          if (o && o.status !== "paid_verified") {
            o.status = "paid_verified";
            o.paymentId = data.payment && data.payment.cf_payment_id;
            o.paymentMethod = "cashfree"; await save(o);
          }
          return { ok: true, matched: !!o };
        }
        return { ok: true, matched: false };
      }
      throw httpErr(401, "missing webhook signature");
    },
  };
}

/* ---- HTTP helpers for Vercel handlers ---- */
function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(obj));
}
async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}
async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const raw = typeof req.body === "string" ? req.body : await readBody(req);
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (e) { throw httpErr(400, "invalid JSON body"); }
}
/* Best-effort per-instance rate limit for order creation. */
const hits = new Map();
function rateLimit(req, limit = 15, windowMs = 60000) {
  const ip = String(req.headers["x-forwarded-for"] || "local").split(",")[0].trim();
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < windowMs);
  if (arr.length >= limit) throw httpErr(429, "too many orders — wait a minute");
  arr.push(now); hits.set(ip, arr);
}
function handler(fn) {
  return async (req, res) => {
    try { await fn(req, res); }
    catch (e) { send(res, e.status || 500, { error: e.message || "server error" }); }
  };
}
let cached;
function service() {
  if (!cached) cached = createService({ env: process.env });
  return cached;
}

module.exports = { createService, computeBill, loadConfig, tableSignature,
  verifyRazorpayWebhook, verifyCashfreeWebhook, memoryStore, httpErr,
  send, readBody, readJson, rateLimit, handler, service, STATUSES };
