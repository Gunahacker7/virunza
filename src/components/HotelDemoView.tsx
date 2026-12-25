import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BedDouble,
  CheckCircle2,
  ChefHat,
  CreditCard,
  PartyPopper,
  Printer,
  QrCode,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { DietaryMark } from './DietaryMark';
import { QrCanvas } from './QrCanvas';
import { HOTEL_DEMO_PROFILE, HOTEL_MENU_ITEMS, convertUsdPrice } from '../../shared/hotelDemoData.js';
import { billTotals, formatMoney, getCurrencyMeta, tableUrl } from '../../shared/pricing.js';
import { fetchTrackedOrder } from '../lib/api';
import type { CurrencyCode } from '../../shared/pricing';
import type { OrderRecord, OrderStatus } from '../types';

interface HotelDemoViewProps {
  onOpenPricing: (currency?: string) => void;
  onOpenRestaurantDemo: () => void;
}

const REGION_OPTIONS: { code: CurrencyCode; label: string; taxNote: string }[] = [
  { code: 'USD', label: 'US ($)', taxNote: 'Sales Tax' },
  { code: 'GBP', label: 'UK (£)', taxNote: 'VAT' },
  { code: 'CAD', label: 'CA (CA$)', taxNote: 'HST' },
  { code: 'AED', label: 'UAE (AED)', taxNote: 'VAT' },
  { code: 'SGD', label: 'SG (S$)', taxNote: 'GST' },
  { code: 'EUR', label: 'EU (€)', taxNote: 'VAT' },
];

const STATUS_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'pending', label: 'Received' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'On the way' },
  { key: 'served', label: 'Delivered' },
];

export function HotelDemoView({ onOpenPricing, onOpenRestaurantDemo }: HotelDemoViewProps) {
  const initialParams = useMemo(() => {
    if (typeof window === 'undefined') return { room: '204', currency: 'USD' as CurrencyCode };
    const p = new URLSearchParams(window.location.search);
    const rawCur = (p.get('currency') || 'USD').toUpperCase();
    const valid: CurrencyCode[] = ['USD', 'GBP', 'CAD', 'AED', 'SGD', 'EUR'];
    return {
      room: p.get('room')?.trim() || '204',
      currency: (valid.includes(rawCur as CurrencyCode) ? rawCur : 'USD') as CurrencyCode,
    };
  }, []);

  const [currency, setCurrency] = useState<CurrencyCode>(initialParams.currency);
  const [room, setRoom] = useState(initialParams.room);
  const [tab, setTab] = useState<'dining' | 'roomqr'>('dining');
  const [search, setSearch] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [activeCat, setActiveCat] = useState('All');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'room_folio' | 'card_on_delivery'>('room_folio');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<(OrderRecord & { currency?: string; taxLabel?: string }) | null>(null);

  const meta = getCurrencyMeta(currency);

  const localizedMenu = useMemo(
    () =>
      HOTEL_MENU_ITEMS.map((item) => ({
        ...item,
        price: convertUsdPrice(item.usdPrice, currency),
      })),
    [currency]
  );

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(localizedMenu.map((i) => i.cat)))],
    [localizedMenu]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return localizedMenu.filter((item) => {
      if (vegOnly && item.type !== 'veg') return false;
      if (activeCat !== 'All' && item.cat !== activeCat) return false;
      if (q && !`${item.name} ${item.desc} ${item.cat}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [localizedMenu, vegOnly, activeCat, search]);

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => {
          const item = localizedMenu.find((m) => m.id === id);
          return item && qty > 0 ? { item, qty } : null;
        })
        .filter((x): x is { item: (typeof localizedMenu)[number]; qty: number } => Boolean(x)),
    [cart, localizedMenu]
  );

  const totals = billTotals(
    cartLines.map((l) => ({ price: l.item.price, qty: l.qty })),
    meta.defaultTaxPct
  );
  const count = cartLines.reduce((s, l) => s + l.qty, 0);

  useEffect(() => {
    document.title = `${HOTEL_DEMO_PROFILE.name} — In-Room Dining (${currency})`;
  }, [currency]);

  // Poll live order status when tracking screen is active
  useEffect(() => {
    if (!checkoutOpen || !trackedOrder?.id || !trackedOrder?.trackingToken) return;
    if (trackedOrder.status === 'served' || trackedOrder.status === 'cancelled') return;
    const t = window.setInterval(async () => {
      try {
        const updated = await fetchTrackedOrder(trackedOrder.id, trackedOrder.trackingToken!);
        setTrackedOrder((prev) => (prev ? { ...prev, ...updated } : null));
      } catch {
        // ignore transient errors
      }
    }, 4500);
    return () => window.clearInterval(t);
  }, [checkoutOpen, trackedOrder]);

  function changeQty(id: string, delta: number) {
    setCart((prev) => {
      const next = (prev[id] || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: Math.min(30, next) };
    });
  }

  async function submitHotelOrder() {
    if (!cartLines.length) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          demoMode: 'hotel',
          currency,
          paymentMethod,
          table: `Room ${room.trim() || '204'}`,
          customerName: guestName.trim(),
          notes: notes.trim(),
          items: cartLines.map((l) => ({ itemId: l.item.id, qty: l.qty })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not place room-service order.');
      setTrackedOrder(data);
      setCart({});
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send order.');
    } finally {
      setSubmitting(false);
    }
  }

  const roomQrUrl =
    typeof window !== 'undefined'
      ? tableUrl(`${window.location.origin}/hotel-demo?currency=${currency}`, room || '204', 'room')
      : `https://example.com/hotel-demo?room=${room}`;

  return (
    <div className="min-h-screen bg-[#F5F5F7] pb-24 text-[#111827]">
      {/* Boutique Hotel Hero */}
      <header className="no-print relative overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#334155] px-4 pb-5 pt-4 text-white shadow-sm">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-amber-300/15"
        />
        <div className="relative z-10 mx-auto max-w-[540px]">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpenPricing(currency)}
              className="inline-flex items-center gap-1 rounded-full bg-white/12 px-3 py-1 text-[11.5px] font-bold text-white/90 hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Pricing</span>
            </button>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-3 py-1 text-[10.5px] font-extrabold tracking-[0.12em] text-amber-200">
              <Sparkles className="h-3 w-3" />
              HOTEL ROOM-SERVICE DEMO
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              OPEN
            </span>
          </div>

          <div className="mt-3">
            <h1 className="text-[30px] font-extrabold leading-tight tracking-tight">
              {HOTEL_DEMO_PROFILE.name}
            </h1>
            <p className="text-[14px] font-semibold text-amber-200">{HOTEL_DEMO_PROFILE.subtitle}</p>
            <p className="mt-0.5 text-[13px] text-white/80">{HOTEL_DEMO_PROFILE.tagline}</p>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white px-3 py-1 text-[12px] font-bold text-[#0F172A]">
              ★ {HOTEL_DEMO_PROFILE.rating} ({HOTEL_DEMO_PROFILE.ratingCount})
            </span>
            <span className="rounded-full bg-white/15 px-3 py-1 text-[12px] font-semibold">
              {HOTEL_DEMO_PROFILE.prepTime}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/25 px-3 py-1 text-[12px] font-bold text-amber-100">
              <BedDouble className="h-3.5 w-3.5" />
              Room {room}
            </span>
          </div>

          {/* Regional Currency Switcher */}
          <div className="no-scrollbar mt-3.5 flex gap-1.5 overflow-x-auto pb-0.5">
            {REGION_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setCurrency(opt.code)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-bold transition ${
                  currency === opt.code
                    ? 'bg-amber-400 text-[#0F172A]'
                    : 'bg-white/12 text-white/85 hover:bg-white/22'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[540px] px-3.5 pt-3.5 sm:px-4">
        {/* Segmented Control */}
        <div className="no-print mb-4 grid grid-cols-2 rounded-2xl bg-white p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => setTab('dining')}
            className={`rounded-xl py-2.5 text-[14px] font-extrabold transition ${
              tab === 'dining' ? 'bg-[#0F172A] text-white' : 'text-gray-600'
            }`}
          >
            In-Room Dining
          </button>
          <button
            type="button"
            onClick={() => setTab('roomqr')}
            className={`rounded-xl py-2.5 text-[14px] font-extrabold transition ${
              tab === 'roomqr' ? 'bg-[#0F172A] text-white' : 'text-gray-600'
            }`}
          >
            Room QR Card
          </button>
        </div>

        {tab === 'dining' ? (
          <div className="space-y-3.5">
            {/* Search & Veg filter */}
            <div className="flex items-stretch gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search breakfast, pasta, coffee..."
                  className="h-full min-h-[44px] w-full rounded-2xl border border-gray-200 bg-white pl-10 pr-4 text-[14px] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setVegOnly((v) => !v)}
                className={`rounded-2xl border px-3.5 text-[11px] font-extrabold ${
                  vegOnly
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-gray-200 bg-white text-gray-600'
                }`}
              >
                VEG
              </button>
            </div>

            {/* Category pills */}
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setActiveCat(c)}
                  className={`shrink-0 rounded-2xl border px-4 py-1.5 text-[13px] font-bold ${
                    activeCat === c
                      ? 'border-[#0F172A] bg-[#0F172A] text-white'
                      : 'border-gray-200 bg-white text-gray-700'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* Dish list */}
            <div className="space-y-3">
              {filtered.map((item) => {
                const qty = cart[item.id] || 0;
                return (
                  <article
                    key={item.id}
                    className="flex items-stretch gap-3 rounded-2xl border border-gray-200/80 bg-white p-2.5 shadow-sm"
                  >
                    <div
                      className="relative flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-2xl text-[36px]"
                      style={{ backgroundColor: item.accent }}
                    >
                      <span>{item.emoji}</span>
                      {item.bestseller && (
                        <span className="absolute left-1 top-1 rounded bg-amber-400 px-1.5 py-[1px] text-[8.5px] font-extrabold text-[#0F172A]">
                          POPULAR
                        </span>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <DietaryMark type={item.type as 'veg' | 'nonveg' | 'egg'} />
                          <h3 className="truncate text-[15px] font-extrabold text-[#0F172A]">
                            {item.name}
                          </h3>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[12px] text-gray-500">{item.desc}</p>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="rounded bg-emerald-600 px-1.5 py-[1px] text-[11px] font-bold text-white">
                          ★ {item.rating.toFixed(1)}
                        </span>
                        <span className="ml-auto pr-1 text-[15px] font-extrabold text-[#0F172A]">
                          {formatMoney(item.price, currency)}
                        </span>
                        {qty > 0 ? (
                          <div className="flex h-[32px] min-w-[78px] items-center justify-between rounded-xl bg-[#0F172A] px-1.5 text-white">
                            <button type="button" onClick={() => changeQty(item.id, -1)} className="px-1 font-bold">
                              −
                            </button>
                            <span className="text-[13px] font-extrabold">{qty}</span>
                            <button type="button" onClick={() => changeQty(item.id, 1)} className="px-1 font-bold">
                              +
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => changeQty(item.id, 1)}
                            className="h-[32px] min-w-[66px] rounded-xl border-[1.5px] border-[#0F172A] bg-white px-3 text-[12.5px] font-extrabold text-[#0F172A] hover:bg-gray-50"
                          >
                            ADD
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={onOpenRestaurantDemo}
                className="text-[12px] font-bold text-[#C25A14] hover:underline"
              >
                Looking for Virunza India Restaurant Demo? View Krishna Mess →
              </button>
            </div>
          </div>
        ) : (
          /* ROOM QR CARD */
          <div className="space-y-4">
            <div className="no-print rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200/70">
              <div className="flex items-center gap-2 font-extrabold text-[#0F172A]">
                <QrCode className="h-5 w-5 text-amber-600" />
                <span>In-Room QR Tent Card Generator</span>
              </div>
              <label className="mt-3 block text-[12.5px] font-bold text-gray-600">
                Room / Suite Number
                <input
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] font-bold focus:border-[#0F172A] focus:outline-none"
                />
              </label>
              <button
                type="button"
                onClick={() => window.print()}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0F172A] py-3 text-[14px] font-extrabold text-white"
              >
                <Printer className="h-4 w-4" />
                Print Room {room} Card
              </button>
            </div>

            <div className="print-card overflow-hidden rounded-3xl border-2 border-dashed border-slate-400 bg-white text-center shadow-sm">
              <div className="bg-[#0F172A] px-4 py-4 text-white">
                <p className="text-[10px] font-extrabold tracking-[0.18em] text-amber-300">
                  IN-ROOM DINING
                </p>
                <h3 className="mt-1 text-[24px] font-extrabold">{HOTEL_DEMO_PROFILE.name}</h3>
              </div>
              <div className="px-5 py-6">
                <p className="text-[12.5px] font-bold uppercase tracking-wider text-slate-600">
                  Scan to browse menu &amp; order to your room
                </p>
                <div className="my-4 flex justify-center">
                  <QrCanvas value={roomQrUrl} size={200} />
                </div>
                <span className="inline-block rounded-full bg-[#0F172A] px-6 py-1.5 text-[18px] font-extrabold text-amber-300">
                  ROOM {room}
                </span>
                <p className="mt-3 text-[11px] text-gray-400">
                  No app download · Charge to room or pay by card on delivery
                </p>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Cart Bar */}
      {tab === 'dining' && count > 0 && (
        <div className="no-print fixed inset-x-3.5 bottom-4 z-40 mx-auto max-w-[508px]">
          <button
            type="button"
            onClick={() => {
              setTrackedOrder(null);
              setCheckoutOpen(true);
            }}
            className="flex w-full items-center justify-between rounded-2xl bg-[#0F172A] px-4 py-3 text-white shadow-xl"
          >
            <div className="text-left leading-tight">
              <div className="text-[14px] font-extrabold">
                {count} {count === 1 ? 'item' : 'items'}
              </div>
              <div className="text-[11px] text-white/75">
                incl. {meta.defaultTaxPct}% {meta.taxLabel}
              </div>
            </div>
            <span className="text-[15px] font-extrabold">Place order →</span>
            <span className="rounded-xl bg-amber-400 px-3 py-1.5 text-[14.5px] font-extrabold text-[#0F172A]">
              {formatMoney(totals.total, currency)}
            </span>
          </button>
        </div>
      )}

      {/* Hotel Checkout & Live Tracker Modal */}
      {checkoutOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setCheckoutOpen(false)} />
          <div className="animate-slide-up relative z-10 max-h-[90vh] w-full max-w-[500px] overflow-y-auto rounded-t-3xl bg-[#F9FAFB] sm:rounded-3xl">
            <div className="sticky top-0 flex items-center justify-between border-b bg-white px-5 py-4">
              <div>
                <h2 className="text-[17px] font-extrabold">
                  {trackedOrder ? 'Room-Service Tracker' : 'Confirm Room-Service Order'}
                </h2>
                <p className="text-[12px] text-gray-500">
                  {HOTEL_DEMO_PROFILE.name} · Room {room}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              {trackedOrder ? (
                <div className="space-y-4 rounded-2xl bg-white p-5 text-center shadow-sm">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    {trackedOrder.status === 'served' ? (
                      <CheckCircle2 className="h-7 w-7" />
                    ) : trackedOrder.status === 'preparing' ? (
                      <ChefHat className="h-7 w-7" />
                    ) : (
                      <PartyPopper className="h-6 w-6" />
                    )}
                  </div>
                  <h3 className="text-[19px] font-extrabold">Order {trackedOrder.orderNumber} sent!</h3>
                  <p className="text-[13px] text-gray-500">
                    Delivering to <strong>{trackedOrder.table}</strong> · Payment:{' '}
                    {paymentMethod === 'room_folio' ? 'Charge to Room Folio' : 'Card on Delivery'}
                  </p>
                  <div className="grid grid-cols-4 gap-1.5 pt-2">
                    {STATUS_STEPS.map((s, i) => {
                      const idx = STATUS_STEPS.findIndex((x) => x.key === trackedOrder.status);
                      const done = i <= idx;
                      return (
                        <div key={s.key} className="space-y-1">
                          <div className={`h-2 rounded-full ${done ? 'bg-emerald-600' : 'bg-gray-200'}`} />
                          <span className={`block text-[10px] font-bold ${done ? 'text-emerald-700' : 'text-gray-400'}`}>
                            {s.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="border-t pt-3 text-[15px] font-extrabold">
                    Total: {formatMoney(trackedOrder.total, trackedOrder.currency || currency)}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTrackedOrder(null);
                      setCheckoutOpen(false);
                    }}
                    className="w-full rounded-2xl bg-[#0F172A] py-3 text-[14px] font-extrabold text-white"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <>
                  <div className="divide-y divide-dashed rounded-2xl bg-white p-4 shadow-sm">
                    {cartLines.map(({ item, qty }) => (
                      <div key={item.id} className="flex items-center justify-between py-2 text-[13.5px]">
                        <span className="font-bold">
                          {qty}× {item.name}
                        </span>
                        <span className="font-extrabold">{formatMoney(item.price * qty, currency)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('room_folio')}
                      className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-3 text-[12.5px] font-extrabold ${
                        paymentMethod === 'room_folio'
                          ? 'border-[#0F172A] bg-slate-50 text-[#0F172A]'
                          : 'border-gray-200 bg-white text-gray-500'
                      }`}
                    >
                      <BedDouble className="h-5 w-5" />
                      <span>Charge to Room</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card_on_delivery')}
                      className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-3 text-[12.5px] font-extrabold ${
                        paymentMethod === 'card_on_delivery'
                          ? 'border-[#0F172A] bg-slate-50 text-[#0F172A]'
                          : 'border-gray-200 bg-white text-gray-500'
                      }`}
                    >
                      <CreditCard className="h-5 w-5" />
                      <span>Card on Delivery</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-2xl bg-white p-4 shadow-sm">
                    <label className="text-[12px] font-bold text-gray-600">
                      Room #
                      <input
                        value={room}
                        onChange={(e) => setRoom(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] font-semibold"
                      />
                    </label>
                    <label className="text-[12px] font-bold text-gray-600">
                      Guest name
                      <input
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Alex"
                        className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px]"
                      />
                    </label>
                    <label className="col-span-2 text-[12px] font-bold text-gray-600">
                      Allergy / delivery note
                      <input
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Leave at door, oat milk, no nuts..."
                        className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px]"
                      />
                    </label>
                  </div>

                  <div className="space-y-1 rounded-2xl bg-white p-4 text-[13.5px] shadow-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-500">Subtotal</span>
                      <span className="font-bold">{formatMoney(totals.sub, currency)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">
                        {meta.taxLabel} ({meta.defaultTaxPct}%)
                      </span>
                      <span className="font-bold">{formatMoney(totals.gst, currency)}</span>
                    </div>
                    <div className="flex justify-between border-t pt-2 text-[16px] font-extrabold">
                      <span>Total</span>
                      <span>{formatMoney(totals.total, currency)}</span>
                    </div>
                  </div>

                  {error && (
                    <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[12.5px] font-semibold text-red-700">
                      {error}
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={submitHotelOrder}
                    className="w-full rounded-2xl bg-[#0F9D58] py-3.5 text-[15px] font-extrabold text-white shadow-sm hover:bg-[#0B8549] disabled:opacity-50"
                  >
                    {submitting
                      ? 'Sending to kitchen...'
                      : `Confirm Order · ${formatMoney(totals.total, currency)}`}
                  </button>
                  <p className="text-center text-[11px] text-gray-500">
                    Online Stripe / Apple Pay / Google Pay checkout can be connected per hotel during onboarding.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
