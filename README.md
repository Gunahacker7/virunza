# Virunza (Krishna Mess Demo)

Full-stack QR menu, UPI checkout, printable Table QR card generator, and real-time Kitchen & Owner portal for restaurants and boutique hotels.

Customers scan a table or room QR code, browse dishes in English and Tamil (or multi-currency hotel dining), add items to cart, pay directly via UPI (dynamic QR + intent link with pre-filled GST bill) or room folio, and track live order status — **no app download, no cash-counter queue, and 0% commission per order**.

**Live Demos:**
- Global Pricing & Lead Form: https://v-order.cloud.run/for-restaurants
- Global Hotel Room-Service Demo: https://v-order.cloud.run/hotel-demo?room=204&currency=USD
- India Restaurant Demo (Krishna Mess): https://krishna-mess.cloud.run/?table=5

---

## Key Features

### Customer Experience (`Menu` tab)
- Crimson-to-saffron hero header with `OPEN / CLOSED` live status, bilingual English/Tamil restaurant title, rating & prep-time badges, table badge (`?table=5`), and configurable offer strip.
- Search bar with **Veg Only** filter switch and scrollable category pills (`All`, `Tiffin`, `Meals`, `Biryani`, `Chinese`, `Starters`, `Beverages`, `Desserts`).
- Dish cards featuring custom food illustrations (`public/images/`), `BESTSELLER` badges, FSSAI Veg/Egg/Non-Veg marks, Tamil names, ratings, price + strikethrough MRP, and `ADD` → `− / +` quantity steppers.
- Sticky cart bar with live GST calculation and checkout drawer.
- **UPI Checkout & Live Tracking:** Offline-rendered dynamic UPI QR code (`qrcode`), `Pay with UPI App` (`upi://pay?...`) intent link, copyable UPI ID, optional UTR reference note, and live order tracker (`Sent to counter` → `Cooking now` → `Ready to serve` → `Served`).

### Table QR Generator (`Table QR` tab)
- Generate a single printable table tent card or batch-print a range of tables (up to 24 per print sheet) with clean `@media print` styling.

### Real-Time Owner & Kitchen Portal (`Owner` tab)
- Protected by **Google Sign-In** (Firebase Auth) with verified email role checks.
- **Kitchen Live Board:** Real-time columns (`New · Verify UPI`, `Preparing`, `Ready to Serve`) with optional new-order chime alert.
- **Orders & KPIs:** Revenue, order count, pending payment verifications, active kitchen orders, average order value, and order history.
- **Menu Editor:** Full CRUD — add, edit, delete, toggle In Stock / Sold Out, select dish artwork presets, or restore the default 12-item demo menu.
- **Settings:** Restaurant name, Tamil subtitle, tagline, merchant UPI ID (VPA), GST %, Open/Closed toggle, prep time, offer banner & minimum amount, and kitchen staff Google email allowlist.

---

## Architecture & Security

- **Frontend:** React 19, Vite 6, TypeScript, Tailwind CSS v4, `lucide-react`, `qrcode`
- **Backend:** Node.js (`server.js`) + Express 5 + Firebase Admin SDK
- **Database & Auth:** Cloud Firestore Enterprise (`menu-qr-pay-db`) + Firebase Auth (Google Sign-In)
- **Security highlights:**
  - All direct client writes are denied in `firestore.rules` (`allow create, update, delete: if false;`).
  - Order prices, GST, and totals are recomputed server-side on `POST /api/public/orders`.
  - Customer order tracking uses random 128-bit tokens stored strictly as SHA-256 hashes (`trackingTokenHash`) and verified with `crypto.timingSafeEqual`.
  - Initial owner setup is pinned to verified `OWNER_EMAIL` inside a Firestore transaction, and all owner/staff reads enforce `email_verified == true`.
  - Pure shared helpers live in `shared/pricing.js` with unit tests in `tests/pricing.test.js`.

---

## Local Development

```bash
# Install dependencies
bun install   # or: npm install

# Run unit tests
npm test

# Typecheck and build frontend
npx tsc --noEmit && npm run build

# Check workflow health (code, config, live URLs, leads CRM)
npm run autofix:check

# Auto-fix safe deterministic issues (rebuild stale dist, clean/dedupe leads)
npm run autofix

# Optional read-only Gmail draft & bounce hygiene check
node scripts/autofix.mjs --check --gmail

# Start production server locally (http://localhost:8080)
npm start
```

### Environment Variables
See `.env.example` for optional runtime variables:
- `PORT` (defaults to `8080`)
- `OWNER_EMAIL` (Google account email allowed to claim initial ownership)

> **Important:** Live payment collection UPI ID is configured in **Owner → Settings** (default: `gunahacker7-4@okaxis`). Never commit secrets or API keys.

---

## Project Structure

```text
├── index.html
├── server.js                  # Express API + Firebase Admin SDK + static serving
├── firestore.rules            # Least-privilege Firestore security rules
├── firebase-blueprint.json    # Data model schema
├── scripts/
│   └── autofix.mjs            # Self-healing workflow diagnostic & repair CLI
├── public/images/             # Optimized dish illustrations (12 items)
├── shared/
│   ├── demoData.js            # Default restaurant settings & 12 bilingual dishes
│   └── pricing.js             # Pure helpers: upiLink, billTotals, tableUrl, formatInr
├── src/
│   ├── App.tsx
│   ├── components/            # HeroHeader, MenuView, CheckoutSheet, TableQrView, OwnerView, HotelDemoView, LandingPage, QrCanvas, DietaryMark
│   └── lib/                   # firebase.ts, api.ts
└── tests/
    ├── pricing.test.js        # Unit tests for pricing, UPI link, and table URL helpers
    └── autofix.test.js        # Unit tests for Virunza autofix checks & repairs
```

---

## Commercialization Roadmap (v3)
- **Automated UPI verification:** Integrate Razorpay / Cashfree dynamic payment links & webhooks.
- **Multi-tenant SaaS:** Support multiple restaurants under `/:slug?table=N` with automated monthly subscription billing.
- **Production hardening:** Rate limiting on `POST /api/public/orders`, owner-only menu edit enforcement toggle, and VPA format validation.
