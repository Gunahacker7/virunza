# VIRUNZA — Startup Development – MVP v1.0

Formerly Menu QR Pay. QR menu + order + payment for small hotels and food shops.

Colourful, mobile-first QR menu (tea-shop / hotel style) + cart + WhatsApp order + UPI payment.
One QR per table: scan → menu → order → pay. No app for customers, no cash-counter queue.

## Modern UI (v2, 22 Dec 2026)
- Red→orange gradient hero, MENU LIVE pill, table chip (demo badge/offer hidden in locked client files)
- Sticky segmented tabs (Menu · Table QR · Owner), search (English + Tamil) + Veg-only toggle
- Category tiles with emoji, item cards with gradient food thumbs, BESTSELLER ribbons,
  veg/non-veg/egg marks, Tamil + English names, rating, prep time, MRP strike price
- Floating green cart bar (items · GST note · total), bottom-sheet checkout with grab handle
- Toasts, animations (reduced-motion respected), system + Noto Sans Tamil font stack (fully offline, no CDN)
- Printable gradient table-QR card (Tamil scan line + UPI apps line)

## Flow
1. Owner opens **Table QR** tab → generates one QR per table → prints the card.
2. Customer scans table QR → menu opens with table number (`?table=5`).
3. Customer adds items → View order → GST bill.
4. **Same phone pays**: dynamic UPI QR (amount pre-filled) + "Pay with UPI App" intent (`upi://pay?...`).
5. Optional: **Send order on WhatsApp** (owner sets number with 91 in Owner tab).
6. Customer taps "I have paid" → order ID screen shown to staff; order saved in Owner tab.

## Run
Open `index.html` in any browser, or serve the folder:
```
python3 -m http.server 8000
```
For real table QRs, host on any static host (Vercel / Netlify / GitHub Pages free)
and put that URL in the Table QR tab.

## Owner setup (important)
- Demo: Owner tab settings/menu save to THIS device only (localStorage) — customers
  scanning a table QR will NOT see them. Checkout is blocked with the placeholder UPI.
- Real client: build a locked file with baked shop name/UPI/WhatsApp/GST/menu:
  `python3 build-client.py client.json client-index.html`
  (menu is required; UPI/paymentLink, GST and WhatsApp are validated).
  Deploy that file; owner tools open with `?owner=1`.

## MVP limits / v2
- Payment confirmation is manual (staff checks UPI/bank alert). Auto-verification +
  kitchen dashboard + multi-device orders need a backend + payment gateway
  (Razorpay/Cashfree) — v2.
- Orders/menu/settings live in the device's localStorage, not a server.
- QR rendering uses qrcodejs CDN; offline fallback shows the raw UPI/table link.

## Files
- `index.html` · `style.css` · `app.js` (helpers `upiLink`, `billTotals`, `tableUrl`, `waLink` unit-tested)
- `preview.png` — design preview render (no headless browser on this VM; open index.html for the live UI)

## Per-client baked build (real shop)
Demo file (locked=false) uses device localStorage — customers will NOT see owner settings.
For a real client, bake config into the file:
1. Create client.json: name, tamilName, tagline, upi (or paymentLink with {amount} for international), wa, gst, taxLabel, currency, currencyCode, locale, menu[].
2. `python3 build-client.py client.json client-index.html`
3. Deploy client-index.html (e.g. Vercel). locked=true: customer phones ignore localStorage settings/menu; price tamper via localStorage blocked; owner edits disabled in file.
Still v2/backend: payment auto-verification, server-side price signing, kitchen dashboard, table spoof-proofing.

## Backend v2 (free tier, built 23 Dec 2026 — NOT deployed yet)
Serverless API in `api/` (Vercel Functions, free Hobby) + optional Upstash
Redis REST (free) for persistent orders. Without Upstash env vars it falls
back to in-memory storage (demo only — instances don't share memory).
- **Server-side prices:** `POST /api/orders` recomputes the bill from the
  server menu (`SHOP_CONFIG_JSON`); client-sent prices/totals are ignored.
- **Kitchen dashboard:** `kitchen.html`, key in `KITCHEN_KEY` env (fail-closed
  if unset), live order list, status flow awaiting_payment →
  payment_claimed → paid_verified → preparing → served.
- **Payment auto-verification:** Razorpay order creation + signed webhook
  (`/api/payment-webhook`, raw-body HMAC), Cashfree signed webhook supported.
  No gateway keys = honest manual mode: customer claims paid, staff verify
  UPI receipt in kitchen dashboard.
- **Signed table QR:** `TABLE_SECRET` env; owner generates `?table=5&sig=…`
  via Table QR tab (kitchen key); unsigned/spoofed tables rejected by server.
- Customer order status polling with per-order token; rate limit on order
  creation; security headers in `vercel.json`.
- Config: see `.env.example`. Client file: set `"backend": true` in
  client.json for build-client.py. Tests: `node --test test/backend.test.js`.
- QR rendering is embedded offline SVG (no CDN) — older note above is stale.


## VIRUNZA — live demo & support

**VIRUNZA** is a QR menu + ordering + UPI payment app for small hotels, restaurants and takeaway shops. Customers scan a table QR, browse the menu, place an order and pay by UPI; staff track orders in the kitchen/owner portal.

- **Live demo:** https://menu-qr-pay.vercel.app
- **Features:** printable table QR cards, mobile menu with cart and GST bill, dynamic UPI QR / UPI app payment, WhatsApp order option, kitchen & owner portal, server-side price checks.
- **Tech:** HTML/CSS/JavaScript front end, Vercel serverless functions in `api/`, optional Upstash Redis for persistent orders.
- **Honest demo note:** the demo uses in-memory orders (they do not persist across server instances/restarts) and manual UPI verification — staff confirm the UPI/bank alert before treating an order as paid. Configure a payment gateway and persistent storage for production use.
- **Sponsor:** https://github.com/sponsors/Gunahacker7
