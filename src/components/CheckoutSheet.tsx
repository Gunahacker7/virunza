import { useEffect, useState } from 'react';
import { Check, CheckCircle2, ChefHat, Clock, Copy, ExternalLink, PartyPopper, X } from 'lucide-react';
import { DietaryMark } from './DietaryMark';
import { QrCanvas } from './QrCanvas';
import { billTotals, formatInr, upiLink } from '../../shared/pricing.js';
import { fetchTrackedOrder, submitPublicOrder } from '../lib/api';
import type { MenuItem, OrderRecord, OrderStatus, RestaurantSettings } from '../types';

interface CheckoutSheetProps {
  open: boolean;
  onClose: () => void;
  restaurant: RestaurantSettings;
  items: MenuItem[];
  cart: Record<string, number>;
  defaultTable: string;
  onChangeQty: (itemId: string, delta: number) => void;
  onOrderPlaced: (order: OrderRecord) => void;
  trackedOrder: OrderRecord | null;
  onUpdateTrackedOrder: (order: OrderRecord | null) => void;
}

const STATUS_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'pending', label: 'Sent to counter' },
  { key: 'preparing', label: 'Cooking now' },
  { key: 'ready', label: 'Ready to serve' },
  { key: 'served', label: 'Served' },
];

function stepIndex(status: OrderStatus) {
  if (status === 'cancelled') return -1;
  return STATUS_STEPS.findIndex((s) => s.key === status);
}

export function CheckoutSheet({
  open,
  onClose,
  restaurant,
  items,
  cart,
  defaultTable,
  onChangeQty,
  onOrderPlaced,
  trackedOrder,
  onUpdateTrackedOrder,
}: CheckoutSheetProps) {
  const [table, setTable] = useState(defaultTable || '');
  const [customerName, setCustomerName] = useState('');
  const [notes, setNotes] = useState('');
  const [utrRef, setUtrRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (defaultTable && !table) setTable(defaultTable);
  }, [defaultTable, table]);

  // Poll live order status when tracking screen is open
  useEffect(() => {
    if (!open || !trackedOrder?.id || !trackedOrder?.trackingToken) return;
    if (trackedOrder.status === 'served' || trackedOrder.status === 'cancelled') return;

    const timer = window.setInterval(async () => {
      try {
        const updated = await fetchTrackedOrder(trackedOrder.id, trackedOrder.trackingToken!);
        onUpdateTrackedOrder({ ...trackedOrder, ...updated });
      } catch {
        // Keep current state silently on transient network blip
      }
    }, 4500);

    return () => window.clearInterval(timer);
  }, [open, trackedOrder, onUpdateTrackedOrder]);

  if (!open) return null;

  const lines = Object.entries(cart)
    .map(([id, qty]) => {
      const item = items.find((m) => m.id === id);
      return item ? { item, qty } : null;
    })
    .filter((entry): entry is { item: MenuItem; qty: number } => Boolean(entry && entry.qty > 0));

  const totals = billTotals(
    lines.map((l) => ({ price: l.item.price, qty: l.qty })),
    restaurant.gstPct
  );

  const tblLabel = table.trim() || 'Takeaway';
  const payLink = upiLink({
    pa: restaurant.upiId,
    pn: restaurant.name,
    am: totals.total,
    tn: `Table ${tblLabel} order`,
  });

  const qualifiesOffer =
    restaurant.offerMinAmount > 0 && totals.sub >= restaurant.offerMinAmount;

  async function handleCopyUpi() {
    try {
      await navigator.clipboard.writeText(restaurant.upiId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handlePlaceOrder() {
    if (lines.length === 0) return;
    setError('');
    setSubmitting(true);
    try {
      const order = await submitPublicOrder({
        table: tblLabel,
        customerName: customerName.trim(),
        notes: notes.trim(),
        utrRef: utrRef.trim(),
        items: lines.map((l) => ({ itemId: l.item.id, qty: l.qty })),
      });
      onOrderPlaced(order);
      setNotes('');
      setUtrRef('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Order Checkout"
        className="animate-slide-up relative z-10 max-h-[92vh] w-full max-w-[520px] overflow-y-auto rounded-t-3xl bg-[#F9FAFB] shadow-2xl sm:rounded-3xl"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-white px-5 py-4">
          <div>
            <h2 className="text-[18px] font-extrabold text-[#1A1A1A]">
              {trackedOrder ? 'Live Order Status' : 'Your Order'}
            </h2>
            <p className="text-[12px] text-[#6B7280]">
              {trackedOrder
                ? `${trackedOrder.orderNumber} · Table ${trackedOrder.table}`
                : `${restaurant.name} · Table ${tblLabel}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {trackedOrder ? (
            /* LIVE TRACKER VIEW */
            <div className="space-y-4">
              <div className="rounded-2xl bg-white p-5 text-center shadow-sm ring-1 ring-gray-100">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#ECFDF5] text-[#0F9D58]">
                  {trackedOrder.status === 'served' ? (
                    <CheckCircle2 className="h-8 w-8" />
                  ) : trackedOrder.status === 'preparing' ? (
                    <ChefHat className="h-8 w-8" />
                  ) : (
                    <PartyPopper className="h-7 w-7" />
                  )}
                </div>
                <h3 className="mt-3 text-[20px] font-extrabold text-[#1A1A1A]">
                  {trackedOrder.status === 'cancelled'
                    ? 'Order cancelled'
                    : trackedOrder.status === 'served'
                      ? 'Order served!'
                      : trackedOrder.status === 'ready'
                        ? 'Your food is ready!'
                        : trackedOrder.status === 'preparing'
                          ? 'Preparing your order'
                          : 'Order placed!'}
                </h3>
                <p className="mt-1 text-[13px] text-[#6B7280]">
                  Show code <strong className="text-[#1A1A1A]">{trackedOrder.orderNumber}</strong> at the table or counter.
                </p>

                <div className="mt-3 inline-flex items-center justify-center">
                  {trackedOrder.paymentVerified ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[12px] font-bold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Payment verified by staff
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-[12px] font-bold text-amber-800">
                      <Clock className="h-3.5 w-3.5" /> Awaiting staff payment check
                    </span>
                  )}
                </div>

                {/* Progress Steps */}
                {trackedOrder.status !== 'cancelled' && (
                  <div className="mt-5 grid grid-cols-4 gap-1.5">
                    {STATUS_STEPS.map((step, idx) => {
                      const activeIdx = stepIndex(trackedOrder.status);
                      const done = idx <= activeIdx;
                      return (
                        <div key={step.key} className="flex flex-col items-center gap-1.5">
                          <div
                            className={`h-2 w-full rounded-full transition-colors ${
                              done ? 'bg-[#0F9D58]' : 'bg-gray-200'
                            }`}
                          />
                          <span
                            className={`text-[10.5px] font-bold leading-tight ${
                              done ? 'text-[#0F9D58]' : 'text-gray-400'
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
                <h4 className="text-[13px] font-extrabold uppercase tracking-wide text-gray-500">
                  Items ordered
                </h4>
                <div className="mt-2 divide-y divide-dashed divide-gray-200">
                  {trackedOrder.items.map((l) => (
                    <div key={l.itemId} className="flex items-center justify-between py-2 text-[13.5px]">
                      <span className="font-semibold text-[#1A1A1A]">
                        {l.name} <span className="text-gray-500">× {l.qty}</span>
                      </span>
                      <span className="font-bold text-[#1A1A1A]">{formatInr(l.price * l.qty)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-gray-200 pt-2.5 text-[15px] font-extrabold">
                  <span>Total (incl. {trackedOrder.gstPct}% GST)</span>
                  <span className="text-[#0F9D58]">{formatInr(trackedOrder.total)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onUpdateTrackedOrder(null);
                  onClose();
                }}
                className="w-full rounded-2xl bg-[#0F9D58] py-3.5 text-[15px] font-extrabold text-white shadow-sm hover:bg-[#0B8549]"
              >
                Order more items
              </button>
            </div>
          ) : (
            /* CHECKOUT & UPI PAY VIEW */
            <>
              {/* Cart Items */}
              <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
                {lines.length === 0 ? (
                  <p className="py-4 text-center text-[14px] text-gray-500">Your cart is empty.</p>
                ) : (
                  <div className="divide-y divide-dashed divide-gray-200">
                    {lines.map(({ item, qty }) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <DietaryMark type={item.type} />
                            <span className="truncate text-[14px] font-bold text-[#1A1A1A]">
                              {item.name}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[12px] text-gray-500">
                            {formatInr(item.price)} each
                          </p>
                        </div>

                        <div className="flex h-8 items-center rounded-lg bg-[#0F9D58] px-1 text-white">
                          <button
                            type="button"
                            onClick={() => onChangeQty(item.id, -1)}
                            className="flex h-6 w-6 items-center justify-center rounded font-bold hover:bg-white/20"
                          >
                            −
                          </button>
                          <span className="min-w-[20px] text-center text-[13px] font-extrabold">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onChangeQty(item.id, 1)}
                            className="flex h-6 w-6 items-center justify-center rounded font-bold hover:bg-white/20"
                          >
                            +
                          </button>
                        </div>

                        <span className="min-w-[54px] text-right text-[14px] font-extrabold text-[#1A1A1A]">
                          {formatInr(item.price * qty)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Offer badge */}
              {restaurant.offerText && qualifiesOffer && (
                <div className="rounded-xl border border-amber-200 bg-[#FFF6D6] px-3.5 py-2.5 text-[12.5px] font-bold text-[#5C3A06]">
                  Offer unlocked: {restaurant.offerText}
                </div>
              )}

              {/* Customer Details */}
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
                <label className="text-[12px] font-bold text-gray-600">
                  Table / Takeaway
                  <input
                    type="text"
                    value={table}
                    onChange={(e) => setTable(e.target.value)}
                    placeholder="e.g. 5 or Takeaway"
                    className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] font-semibold text-[#1A1A1A] focus:border-[#EA580C] focus:outline-none"
                  />
                </label>
                <label className="text-[12px] font-bold text-gray-600">
                  Your name (optional)
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Karthik"
                    className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] font-semibold text-[#1A1A1A] focus:border-[#EA580C] focus:outline-none"
                  />
                </label>
                <label className="col-span-2 text-[12px] font-bold text-gray-600">
                  Cooking note (optional)
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Less spicy, extra chutney..."
                    className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] font-medium text-[#1A1A1A] focus:border-[#EA580C] focus:outline-none"
                  />
                </label>
              </div>

              {/* Bill Summary */}
              <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
                <div className="flex justify-between py-1 text-[13.5px] text-gray-600">
                  <span>Item total</span>
                  <span className="font-bold text-[#1A1A1A]">{formatInr(totals.sub)}</span>
                </div>
                <div className="flex justify-between py-1 text-[13.5px] text-gray-600">
                  <span>GST ({restaurant.gstPct}%)</span>
                  <span className="font-bold text-[#1A1A1A]">{formatInr(totals.gst)}</span>
                </div>
                <div className="mt-1.5 flex justify-between border-t border-gray-200 pt-2.5 text-[17px] font-extrabold text-[#1A1A1A]">
                  <span>To Pay</span>
                  <span className="text-[#0F9D58]">{formatInr(totals.total)}</span>
                </div>
              </div>

              {/* UPI Payment Section */}
              <div className="rounded-2xl bg-white p-4 text-center shadow-sm ring-1 ring-gray-100">
                <h3 className="text-[15px] font-extrabold text-[#1A1A1A]">Pay by UPI</h3>
                <p className="mt-0.5 text-[12px] text-gray-500">
                  Scan with GPay / PhonePe / Paytm — {formatInr(totals.total)} is pre-filled
                </p>

                <div className="my-3 flex justify-center">
                  <QrCanvas value={payLink} size={184} />
                </div>

                <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-gray-100 px-3.5 py-1.5 text-[12px] font-bold text-gray-700">
                  <span>{restaurant.upiId}</span>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="inline-flex items-center gap-1 text-[#0F9D58] hover:underline"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>

                <a
                  href={payLink}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#5F259F] py-3.5 text-[14.5px] font-extrabold text-white shadow-sm hover:bg-[#4E1E83]"
                >
                  <span>Pay {formatInr(totals.total)} with UPI App</span>
                  <ExternalLink className="h-4 w-4" />
                </a>

                <label className="mt-3 block text-left text-[12px] font-bold text-gray-600">
                  UPI Ref / UTR last 4 digits (helps faster verification)
                  <input
                    type="text"
                    value={utrRef}
                    onChange={(e) => setUtrRef(e.target.value)}
                    placeholder="Optional e.g. 4821"
                    className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] font-medium text-[#1A1A1A] focus:border-[#0F9D58] focus:outline-none"
                  />
                </label>

                {error && (
                  <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-[12.5px] font-semibold text-red-700">
                    {error}
                  </p>
                )}

                {!restaurant.isOpen && (
                  <p role="alert" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] font-semibold text-amber-800">
                    The restaurant is currently closed for new orders.
                  </p>
                )}

                <button
                  type="button"
                  disabled={submitting || lines.length === 0 || !restaurant.isOpen}
                  onClick={handlePlaceOrder}
                  className="mt-3 w-full rounded-2xl bg-[#0F9D58] py-3.5 text-[15px] font-extrabold text-white shadow-sm transition hover:bg-[#0B8549] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? 'Sending order...' : restaurant.isOpen ? 'I have paid — Place order' : 'Currently Closed'}
                </button>
                <p className="mt-2 text-[11px] leading-snug text-gray-500">
                  Our staff checks the UPI alert and updates your live order status immediately.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
