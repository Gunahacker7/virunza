import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { billTotals, getCurrencyMeta, upiLink } from './shared/pricing.js';
import { DEFAULT_RESTAURANT, DEMO_MENU_ITEMS } from './shared/demoData.js';
import { HOTEL_MENU_ITEMS, convertUsdPrice } from './shared/hotelDemoData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const adminApp = getApps().length
  ? getApps()[0]
  : initializeApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAuth(adminApp);
const db = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

const RESTAURANT_REF = db.collection('restaurants').doc('default');
const MENU_COL = db.collection('menuItems');
const ORDERS_COL = db.collection('orders');
const LEADS_COL = db.collection('leads');

const VALID_TYPES = new Set(['veg', 'nonveg', 'egg']);
const VALID_STATUSES = new Set(['pending', 'preparing', 'ready', 'served', 'cancelled']);
const VALID_LEAD_STATUSES = new Set(['new', 'contacted', 'demo_done', 'won', 'archived']);
const VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
const MAX_PRICE = 100000;

function cleanString(val, maxLen = 120) {
  return String(val ?? '').trim().slice(0, maxLen);
}

function cleanEmail(val) {
  return cleanString(val, 160).toLowerCase();
}

function isValidDocId(id) {
  return Boolean(id) && typeof id === 'string' && !id.includes('/') && id.length <= 120;
}

const rateBuckets = new Map();
function checkRateLimit(bucketName, key, maxHits, windowMs) {
  const now = Date.now();
  const fullKey = `${bucketName}:${key}`;
  const entry = rateBuckets.get(fullKey);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(fullKey, { count: 1, resetAt: now + windowMs });
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
    }
    return true;
  }
  if (entry.count >= maxHits) return false;
  entry.count += 1;
  return true;
}

function clientIp(req) {
  const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xf || req.socket?.remoteAddress || 'unknown';
}

function publicRestaurantView(data) {
  return {
    name: data.name || DEFAULT_RESTAURANT.name,
    tamilSubtitle: data.tamilSubtitle ?? DEFAULT_RESTAURANT.tamilSubtitle,
    tagline: data.tagline ?? DEFAULT_RESTAURANT.tagline,
    upiId: data.upiId || DEFAULT_RESTAURANT.upiId,
    gstPct: typeof data.gstPct === 'number' ? data.gstPct : DEFAULT_RESTAURANT.gstPct,
    isOpen: data.isOpen !== false,
    prepTime: data.prepTime || DEFAULT_RESTAURANT.prepTime,
    rating: typeof data.rating === 'number' ? data.rating : DEFAULT_RESTAURANT.rating,
    ratingCount: data.ratingCount || DEFAULT_RESTAURANT.ratingCount,
    offerText: data.offerText ?? DEFAULT_RESTAURANT.offerText,
    offerMinAmount: typeof data.offerMinAmount === 'number' ? data.offerMinAmount : DEFAULT_RESTAURANT.offerMinAmount,
    hasOwner: Boolean(data.ownerId),
  };
}

let seedPromise = null;
async function ensureSeeded() {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    const restSnap = await RESTAURANT_REF.get();
    const now = new Date().toISOString();
    if (!restSnap.exists) {
      await RESTAURANT_REF.set({
        ...DEFAULT_RESTAURANT,
        updatedAt: now,
      });
    } else {
      const cur = restSnap.data() || {};
      const patch = {};
      if (typeof cur.tamilSubtitle === 'string' && /^krishna\b/i.test(cur.tamilSubtitle.trim())) {
        patch.tamilSubtitle = cur.tamilSubtitle.trim().replace(/^krishna\b/i, 'கிருஷ்ணா');
      }
      const curUpi = typeof cur.upiId === 'string' ? cur.upiId.trim().toLowerCase() : '';
      if (!curUpi || curUpi === 'anbumess@okhdfcbank' || curUpi === 'krishnamess@okhdfcbank' || curUpi === 'yourname@upi') {
        patch.upiId = 'gunahacker7-4@okaxis';
      }
      if (Object.keys(patch).length > 0) {
        patch.updatedAt = now;
        await RESTAURANT_REF.set(patch, { merge: true });
      }
    }
    const menuSnap = await MENU_COL.limit(1).get();
    if (menuSnap.empty) {
      const batch = db.batch();
      for (const item of DEMO_MENU_ITEMS) {
        const { id, ...fields } = item;
        batch.set(MENU_COL.doc(id), {
          ...fields,
          updatedAt: now,
        });
      }
      await batch.commit();
    }
  })().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

function getBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

async function verifyUser(req, res, next) {
  const token = getBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
  }
  try {
    req.user = await adminAuth.verifyIdToken(token, true);
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired sign-in session. Please sign in again.' });
  }
}

const PINNED_OWNER_EMAIL = cleanEmail(process.env.OWNER_EMAIL || 'gunahacker7@gmail.com');

function hashToken(raw) {
  return crypto.createHash('sha256').update(String(raw || '')).digest('hex');
}

function getUserRole(user, restData) {
  if (!user || !restData) return 'none';
  if (restData.ownerId && user.uid === restData.ownerId) return 'owner';
  const email = cleanEmail(user.email);
  if (email && user.email_verified === true) {
    if (restData.ownerEmail && email === cleanEmail(restData.ownerEmail)) return 'owner';
    if (Array.isArray(restData.staffEmails) && restData.staffEmails.map(cleanEmail).includes(email)) {
      return 'staff';
    }
  }
  return 'none';
}

async function requireStaffOrOwner(req, res, next) {
  try {
    await ensureSeeded();
    const restSnap = await RESTAURANT_REF.get();
    const restData = restSnap.data() || DEFAULT_RESTAURANT;
    const role = getUserRole(req.user, restData);
    if (role === 'none') {
      return res.status(403).json({
        error: 'Access denied. Ask the restaurant owner to add your Google email as staff.',
      });
    }
    req.role = role;
    req.restaurant = restData;
    return next();
  } catch (err) {
    console.error('Auth check error:', err);
    return res.status(500).json({ error: 'Failed to verify restaurant permissions.' });
  }
}

const app = express();
app.use(express.json({ limit: '512kb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Public store data (restaurant info + menu items)
app.get('/api/public/store', async (_req, res) => {
  try {
    await ensureSeeded();
    const [restSnap, menuSnap] = await Promise.all([RESTAURANT_REF.get(), MENU_COL.get()]);
    const restData = restSnap.data() || DEFAULT_RESTAURANT;
    const menuItems = menuSnap.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || String(a.name).localeCompare(String(b.name)));
    res.json({
      restaurant: publicRestaurantView(restData),
      menuItems,
    });
  } catch (err) {
    console.error('GET /api/public/store error:', err);
    res.status(500).json({ error: 'Unable to load menu right now.' });
  }
});

// Public order submission (server-side price validation & total calculation)
app.post('/api/public/orders', async (req, res) => {
  if (!checkRateLimit('orders', clientIp(req), 25, 10 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many orders from this device. Please wait a few minutes and try again.' });
  }
  try {
    await ensureSeeded();
    const restSnap = await RESTAURANT_REF.get();
    const restData = restSnap.data() || DEFAULT_RESTAURANT;
    const demoMode = req.body?.demoMode === 'hotel' ? 'hotel' : 'restaurant';
    if (demoMode === 'restaurant' && restData.isOpen === false) {
      return res.status(409).json({ error: 'Restaurant is currently closed for new orders.' });
    }

    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0 || rawItems.length > 50) {
      return res.status(400).json({ error: 'Please add at least one item to your order.' });
    }

    const qtyById = new Map();
    for (const entry of rawItems) {
      const id = cleanString(entry?.itemId, 80);
      if (id && !isValidDocId(id)) {
        return res.status(400).json({ error: 'Invalid menu item ID.' });
      }
      const qty = Math.floor(Number(entry?.qty) || 0);
      if (!id || qty <= 0 || qty > 50) continue;
      qtyById.set(id, Math.min(50, (qtyById.get(id) || 0) + qty));
    }
    if (qtyById.size === 0) {
      return res.status(400).json({ error: 'Invalid cart quantities.' });
    }

    const rawCurrency = cleanString(req.body?.currency, 6).toUpperCase();
    const allowedHotelCurrencies = new Set(['USD', 'GBP', 'CAD', 'AED', 'SGD', 'EUR']);
    const currency =
      demoMode === 'hotel' && allowedHotelCurrencies.has(rawCurrency) ? rawCurrency : demoMode === 'hotel' ? 'USD' : 'INR';
    const currencyMeta = getCurrencyMeta(currency);
    const paymentMethod =
      demoMode === 'hotel'
        ? req.body?.paymentMethod === 'card_on_delivery'
          ? 'card_on_delivery'
          : 'room_folio'
        : 'upi';

    let verifiedItems = [];
    if (demoMode === 'hotel') {
      const hotelMap = new Map(HOTEL_MENU_ITEMS.map((item) => [item.id, item]));
      for (const [id, qty] of qtyById.entries()) {
        const hItem = hotelMap.get(id);
        if (!hItem) {
          return res.status(400).json({ error: 'Invalid hotel menu item.' });
        }
        verifiedItems.push({
          itemId: hItem.id,
          name: hItem.name,
          tamilName: '',
          type: VALID_TYPES.has(hItem.type) ? hItem.type : 'veg',
          price: convertUsdPrice(hItem.usdPrice, currency),
          qty,
        });
      }
    } else {
      const itemRefs = Array.from(qtyById.keys()).map((id) => MENU_COL.doc(id));
      const itemSnaps = await db.getAll(...itemRefs);
      for (const snap of itemSnaps) {
        if (!snap.exists) {
          return res.status(400).json({ error: 'One or more menu items are no longer available.' });
        }
        const data = snap.data();
        if (data.available === false) {
          return res.status(409).json({ error: `"${data.name}" is currently sold out.` });
        }
        const qty = qtyById.get(snap.id) || 0;
        verifiedItems.push({
          itemId: snap.id,
          name: String(data.name || 'Item'),
          tamilName: String(data.tamilName || ''),
          type: VALID_TYPES.has(data.type) ? data.type : 'veg',
          price: Math.max(0, Number(data.price) || 0),
          qty,
        });
      }
    }

    const gstPct =
      demoMode === 'hotel'
        ? currencyMeta.defaultTaxPct
        : typeof restData.gstPct === 'number'
          ? restData.gstPct
          : 5;
    const taxLabel = demoMode === 'hotel' ? currencyMeta.taxLabel : 'GST';
    const totals = billTotals(verifiedItems, gstPct);
    const table = cleanString(req.body?.table, 30) || (demoMode === 'hotel' ? 'Room 204' : 'Takeaway');
    const customerName = cleanString(req.body?.customerName, 80);
    const notes = cleanString(req.body?.notes, 240);
    const utrRef = cleanString(req.body?.utrRef, 60);
    const orderNumber = (demoMode === 'hotel' ? 'RM' : 'ORD') + String(Date.now()).slice(-6) + String(crypto.randomInt(10, 99));
    const trackingToken = crypto.randomBytes(16).toString('hex');
    const trackingTokenHash = hashToken(trackingToken);
    const now = new Date().toISOString();

    const orderDoc = {
      orderNumber,
      table,
      customerName,
      notes,
      utrRef: demoMode === 'hotel' ? `${paymentMethod.toUpperCase()} (${currency})` : utrRef,
      currency,
      taxLabel,
      paymentMethod,
      items: verifiedItems,
      subtotal: totals.sub,
      gstPct,
      gst: totals.gst,
      total: totals.total,
      status: 'pending',
      paymentVerified: false,
      trackingTokenHash,
      createdAt: now,
      updatedAt: now,
    };

    const ref = await ORDERS_COL.add(orderDoc);
    const paymentLink =
      demoMode === 'restaurant'
        ? upiLink({
            pa: restData.upiId || DEFAULT_RESTAURANT.upiId,
            pn: restData.name || DEFAULT_RESTAURANT.name,
            am: totals.total,
            tn: `${orderNumber} Table ${table}`,
          })
        : '';

    res.status(201).json({
      id: ref.id,
      orderNumber,
      trackingToken,
      table,
      customerName,
      currency,
      taxLabel,
      paymentMethod,
      items: verifiedItems,
      subtotal: totals.sub,
      gstPct,
      gst: totals.gst,
      total: totals.total,
      status: 'pending',
      paymentVerified: false,
      paymentLink,
      createdAt: now,
      updatedAt: now,
    });
  } catch (err) {
    console.error('POST /api/public/orders error:', err);
    res.status(500).json({ error: 'Unable to place order right now. Please try again.' });
  }
});

// Public live order status tracking (authorized by random trackingToken compared via SHA-256 hash)
app.get('/api/public/orders/:id', async (req, res) => {
  if (!checkRateLimit('track', clientIp(req), 120, 10 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many status checks. Please wait a moment.' });
  }
  try {
    const orderId = cleanString(req.params.id, 100);
    const token = cleanString(req.query.token, 100);
    if (!orderId || !isValidDocId(orderId) || !token) {
      return res.status(400).json({ error: 'Missing or invalid order ID or tracking token.' });
    }
    const snap = await ORDERS_COL.doc(orderId).get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    const data = snap.data();
    const expectedHash = String(data.trackingTokenHash || '');
    const actualHash = hashToken(token);
    const a = Buffer.from(actualHash);
    const b = Buffer.from(expectedHash);
    if (!expectedHash || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({ error: 'Invalid tracking token.' });
    }
    res.json({
      id: snap.id,
      orderNumber: data.orderNumber,
      table: data.table,
      customerName: data.customerName || '',
      currency: data.currency || 'INR',
      taxLabel: data.taxLabel || 'GST',
      paymentMethod: data.paymentMethod || 'upi',
      items: data.items,
      subtotal: data.subtotal,
      gstPct: data.gstPct,
      gst: data.gst,
      total: data.total,
      status: data.status,
      paymentVerified: Boolean(data.paymentVerified),
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    });
  } catch (err) {
    console.error('GET /api/public/orders/:id error:', err);
    res.status(500).json({ error: 'Unable to fetch order status.' });
  }
});

// Claim or check owner/staff access (initial claim strictly requires verified PINNED_OWNER_EMAIL)
app.post('/api/owner/claim', verifyUser, async (req, res) => {
  try {
    await ensureSeeded();
    const email = cleanEmail(req.user.email);
    const verified = req.user.email_verified === true;
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(RESTAURANT_REF);
      const data = snap.exists ? snap.data() : { ...DEFAULT_RESTAURANT };
      if (!data.ownerId) {
        if (!verified || !email || email !== PINNED_OWNER_EMAIL) {
          return { role: 'none', restaurant: data, claimDenied: true };
        }
        const normalizedStaff = Array.isArray(data.staffEmails)
          ? [...new Set(data.staffEmails.map(cleanEmail).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)))].slice(0, 20)
          : [];
        const updated = {
          ...data,
          ownerId: req.user.uid,
          ownerEmail: email,
          staffEmails: normalizedStaff,
          updatedAt: new Date().toISOString(),
        };
        tx.set(RESTAURANT_REF, updated, { merge: true });
        return { role: 'owner', restaurant: updated, claimDenied: false };
      }
      const role = getUserRole(req.user, data);
      return { role, restaurant: data, claimDenied: false };
    });

    if (result.role === 'none') {
      return res.status(403).json({
        role: 'none',
        error: result.claimDenied
          ? 'Only the verified restaurant owner account can initialize this dashboard.'
          : 'This restaurant is already managed by another account. Ask the owner to add your email in Settings → Staff Access.',
      });
    }

    res.json({
      role: result.role,
      restaurant: {
        ...publicRestaurantView(result.restaurant),
        ownerEmail: result.restaurant.ownerEmail || '',
        staffEmails: Array.isArray(result.restaurant.staffEmails)
          ? result.restaurant.staffEmails.map(cleanEmail)
          : [],
      },
    });
  } catch (err) {
    console.error('POST /api/owner/claim error:', err);
    res.status(500).json({ error: 'Failed to verify owner account.' });
  }
});

// Owner: update restaurant settings
app.put('/api/owner/settings', verifyUser, requireStaffOrOwner, async (req, res) => {
  if (req.role !== 'owner') {
    return res.status(403).json({ error: 'Only the restaurant owner can update settings.' });
  }
  try {
    const body = req.body || {};
    const gstPct = Math.max(0, Math.min(28, Number(body.gstPct ?? req.restaurant.gstPct) || 0));
    const offerMinAmount = Math.max(0, Math.min(MAX_PRICE, Number(body.offerMinAmount ?? req.restaurant.offerMinAmount) || 0));
    const upiCandidate = cleanString(body.upiId || req.restaurant.upiId, 100);
    if (!VPA_REGEX.test(upiCandidate)) {
      return res.status(400).json({ error: 'Please enter a valid UPI ID (for example, name@okaxis).' });
    }
    const staffEmails = Array.isArray(body.staffEmails)
      ? [...new Set(body.staffEmails.map(cleanEmail).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)))].slice(0, 20)
      : Array.isArray(req.restaurant.staffEmails)
        ? req.restaurant.staffEmails.map(cleanEmail)
        : [];

    const updates = {
      name: cleanString(body.name || req.restaurant.name, 80) || 'Krishna Mess',
      tamilSubtitle: cleanString(body.tamilSubtitle ?? req.restaurant.tamilSubtitle, 120),
      tagline: cleanString(body.tagline ?? req.restaurant.tagline, 120),
      upiId: upiCandidate,
      gstPct: Math.round(gstPct * 2) / 2,
      isOpen: typeof body.isOpen === 'boolean' ? body.isOpen : req.restaurant.isOpen !== false,
      prepTime: cleanString(body.prepTime || req.restaurant.prepTime, 30) || '15-20 min',
      offerText: cleanString(body.offerText ?? req.restaurant.offerText, 140),
      offerMinAmount: Math.round(offerMinAmount),
      staffEmails,
      updatedAt: new Date().toISOString(),
    };

    await RESTAURANT_REF.set(updates, { merge: true });
    res.json({
      restaurant: {
        ...publicRestaurantView({ ...req.restaurant, ...updates }),
        ownerEmail: req.restaurant.ownerEmail || '',
        staffEmails: updates.staffEmails,
      },
    });
  } catch (err) {
    console.error('PUT /api/owner/settings error:', err);
    res.status(500).json({ error: 'Unable to save settings.' });
  }
});

// Owner: create menu item
app.post('/api/owner/menu', verifyUser, requireStaffOrOwner, async (req, res) => {
  if (req.role !== 'owner') {
    return res.status(403).json({ error: 'Only the restaurant owner can add menu items.' });
  }
  try {
    const b = req.body || {};
    const name = cleanString(b.name, 80);
    const price = Math.round(Math.min(MAX_PRICE, Math.max(0, Number(b.price) || 0)) * 100) / 100;
    if (!name || price <= 0) {
      return res.status(400).json({ error: 'Dish name and a valid price greater than 0 are required.' });
    }
    const imageUrlRaw = cleanString(b.imageUrl, 300);
    const imageUrl = !imageUrlRaw || imageUrlRaw.startsWith('/images/') || /^https:\/\//i.test(imageUrlRaw)
      ? imageUrlRaw
      : '';
    const item = {
      name,
      tamilName: cleanString(b.tamilName, 100),
      desc: cleanString(b.desc, 180),
      cat: cleanString(b.cat, 40) || 'Specials',
      type: VALID_TYPES.has(b.type) ? b.type : 'veg',
      price,
      mrp: Math.min(MAX_PRICE, Math.max(0, Number(b.mrp) || 0)),
      rating: Math.min(5, Math.max(1, Number(b.rating) || 4.8)),
      bestseller: Boolean(b.bestseller),
      recommended: b.recommended !== false,
      available: b.available !== false,
      imageUrl,
      sortOrder: Number.isFinite(Number(b.sortOrder)) ? Number(b.sortOrder) : 50,
      updatedAt: new Date().toISOString(),
    };
    const ref = await MENU_COL.add(item);
    res.status(201).json({ id: ref.id, ...item });
  } catch (err) {
    console.error('POST /api/owner/menu error:', err);
    res.status(500).json({ error: 'Unable to add menu item.' });
  }
});

// Owner: update menu item
app.put('/api/owner/menu/:id', verifyUser, requireStaffOrOwner, async (req, res) => {
  if (req.role !== 'owner') {
    return res.status(403).json({ error: 'Only the restaurant owner can edit menu items.' });
  }
  try {
    const id = cleanString(req.params.id, 100);
    if (!isValidDocId(id)) {
      return res.status(400).json({ error: 'Invalid menu item ID.' });
    }
    const ref = MENU_COL.doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Menu item not found.' });
    }
    const cur = snap.data();
    const b = req.body || {};
    const imageUrlRaw = b.imageUrl !== undefined ? cleanString(b.imageUrl, 300) : cur.imageUrl || '';
    const imageUrl = !imageUrlRaw || imageUrlRaw.startsWith('/images/') || /^https:\/\//i.test(imageUrlRaw)
      ? imageUrlRaw
      : '';
    const updates = {
      name: cleanString(b.name ?? cur.name, 80) || cur.name,
      tamilName: cleanString(b.tamilName ?? cur.tamilName, 100),
      desc: cleanString(b.desc ?? cur.desc, 180),
      cat: cleanString(b.cat ?? cur.cat, 40) || 'Specials',
      type: VALID_TYPES.has(b.type) ? b.type : cur.type || 'veg',
      price: b.price !== undefined ? Math.round(Math.min(MAX_PRICE, Math.max(1, Number(b.price) || 1)) * 100) / 100 : cur.price,
      mrp: b.mrp !== undefined ? Math.min(MAX_PRICE, Math.max(0, Number(b.mrp) || 0)) : cur.mrp || 0,
      rating: b.rating !== undefined ? Math.min(5, Math.max(1, Number(b.rating) || 4.8)) : cur.rating || 4.8,
      bestseller: typeof b.bestseller === 'boolean' ? b.bestseller : Boolean(cur.bestseller),
      recommended: typeof b.recommended === 'boolean' ? b.recommended : cur.recommended !== false,
      available: typeof b.available === 'boolean' ? b.available : cur.available !== false,
      imageUrl,
      sortOrder: b.sortOrder !== undefined && Number.isFinite(Number(b.sortOrder)) ? Number(b.sortOrder) : cur.sortOrder ?? 50,
      updatedAt: new Date().toISOString(),
    };
    await ref.set(updates, { merge: true });
    res.json({ id, ...updates });
  } catch (err) {
    console.error('PUT /api/owner/menu/:id error:', err);
    res.status(500).json({ error: 'Unable to update menu item.' });
  }
});

// Owner: delete menu item
app.delete('/api/owner/menu/:id', verifyUser, requireStaffOrOwner, async (req, res) => {
  if (req.role !== 'owner') {
    return res.status(403).json({ error: 'Only the restaurant owner can delete menu items.' });
  }
  try {
    const id = cleanString(req.params.id, 100);
    if (!isValidDocId(id)) {
      return res.status(400).json({ error: 'Invalid menu item ID.' });
    }
    await MENU_COL.doc(id).delete();
    res.json({ ok: true, id });
  } catch (err) {
    console.error('DELETE /api/owner/menu/:id error:', err);
    res.status(500).json({ error: 'Unable to delete menu item.' });
  }
});

// Owner: reset demo menu
app.post('/api/owner/menu/reset', verifyUser, requireStaffOrOwner, async (req, res) => {
  if (req.role !== 'owner') {
    return res.status(403).json({ error: 'Only the restaurant owner can reset the menu.' });
  }
  try {
    const existing = await MENU_COL.get();
    const batch = db.batch();
    existing.docs.forEach((doc) => batch.delete(doc.ref));
    const now = new Date().toISOString();
    for (const item of DEMO_MENU_ITEMS) {
      const { id, ...fields } = item;
      batch.set(MENU_COL.doc(id), { ...fields, updatedAt: now });
    }
    await batch.commit();
    res.json({ ok: true, count: DEMO_MENU_ITEMS.length });
  } catch (err) {
    console.error('POST /api/owner/menu/reset error:', err);
    res.status(500).json({ error: 'Unable to reset demo menu.' });
  }
});

// Staff/Owner: update order status & payment verification
app.patch('/api/owner/orders/:id', verifyUser, requireStaffOrOwner, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 100);
    if (!isValidDocId(id)) {
      return res.status(400).json({ error: 'Invalid order ID.' });
    }
    const ref = ORDERS_COL.doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    const cur = snap.data();
    const updates = { updatedAt: new Date().toISOString() };
    if (req.body?.status !== undefined) {
      if (!VALID_STATUSES.has(req.body.status)) {
        return res.status(400).json({ error: 'Invalid order status.' });
      }
      updates.status = req.body.status;
    }
    if (typeof req.body?.paymentVerified === 'boolean') {
      updates.paymentVerified = req.body.paymentVerified;
    }
    await ref.set(updates, { merge: true });
    const { trackingTokenHash: _hidden, ...safeCur } = cur;
    res.json({ id, ...safeCur, ...updates });
  } catch (err) {
    console.error('PATCH /api/owner/orders/:id error:', err);
    res.status(500).json({ error: 'Unable to update order.' });
  }
});

// Staff/Owner: fallback order list endpoint
app.get('/api/owner/orders', verifyUser, requireStaffOrOwner, async (_req, res) => {
  try {
    const snap = await ORDERS_COL.orderBy('createdAt', 'desc').limit(150).get();
    const orders = snap.docs.map((doc) => {
      const d = doc.data();
      const { trackingTokenHash, ...rest } = d;
      return { id: doc.id, ...rest };
    });
    res.json({ orders });
  } catch (err) {
    console.error('GET /api/owner/orders error:', err);
    res.status(500).json({ error: 'Unable to load orders.' });
  }
});

// Public: commercial setup / demo inquiry lead capture (rate-limited, server-only collection)
app.post('/api/public/leads', async (req, res) => {
  if (!checkRateLimit('leads', clientIp(req), 8, 15 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many requests. Please try again in a few minutes.' });
  }
  try {
    const b = req.body || {};
    const contactName = cleanString(b.contactName, 80);
    const businessName = cleanString(b.businessName, 100);
    const contactInfo = cleanString(b.contactInfo, 160);
    const cityRegion = cleanString(b.cityRegion, 80);
    const plan = cleanString(b.plan, 60) || 'Growth';
    const notes = cleanString(b.notes, 300);
    if (!contactName || !businessName || !contactInfo) {
      return res.status(400).json({ error: 'Please fill in your name, business name, and phone/WhatsApp or email.' });
    }
    const now = new Date().toISOString();
    const ref = await LEADS_COL.add({
      contactName,
      businessName,
      contactInfo,
      cityRegion,
      plan,
      notes,
      status: 'new',
      createdAt: now,
      updatedAt: now,
    });
    res.status(201).json({ ok: true, id: ref.id });
  } catch (err) {
    console.error('POST /api/public/leads error:', err);
    res.status(500).json({ error: 'Unable to submit your request right now.' });
  }
});

// Owner: list incoming setup inquiries
app.get('/api/owner/leads', verifyUser, requireStaffOrOwner, async (req, res) => {
  if (req.role !== 'owner') {
    return res.status(403).json({ error: 'Only the owner can view sales inquiries.' });
  }
  try {
    const snap = await LEADS_COL.orderBy('createdAt', 'desc').limit(100).get();
    const leads = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    res.json({ leads });
  } catch (err) {
    console.error('GET /api/owner/leads error:', err);
    res.status(500).json({ error: 'Unable to load inquiries.' });
  }
});

// Owner: update lead status
app.patch('/api/owner/leads/:id', verifyUser, requireStaffOrOwner, async (req, res) => {
  if (req.role !== 'owner') {
    return res.status(403).json({ error: 'Only the owner can update sales inquiries.' });
  }
  try {
    const id = cleanString(req.params.id, 100);
    if (!isValidDocId(id)) {
      return res.status(400).json({ error: 'Invalid inquiry ID.' });
    }
    const status = cleanString(req.body?.status, 30);
    if (!VALID_LEAD_STATUSES.has(status)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }
    const ref = LEADS_COL.doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Inquiry not found.' });
    }
    const updates = { status, updatedAt: new Date().toISOString() };
    await ref.set(updates, { merge: true });
    res.json({ id, ...snap.data(), ...updates });
  } catch (err) {
    console.error('PATCH /api/owner/leads/:id error:', err);
    res.status(500).json({ error: 'Unable to update inquiry.' });
  }
});

// Serve static Vite build (hashed assets cached, index.html never stale)
const distDir = path.join(__dirname, 'dist');
app.use(
  express.static(distDir, {
    maxAge: '1h',
    setHeaders(res, filePath) {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  })
);

app.get('/{*splat}', (_req, res) => {
  const indexHtml = path.join(distDir, 'index.html');
  if (fs.existsSync(indexHtml)) {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexHtml);
  } else {
    res.status(404).send('App build not found. Run npm run build.');
  }
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.listen(port, host, () => {
  console.log(`Virunza listening at http://localhost:${port}`);
});
