import { useCallback, useEffect, useMemo, useState } from 'react';
import { HeroHeader } from './components/HeroHeader';
import { MenuView } from './components/MenuView';
import { TableQrView } from './components/TableQrView';
import { OwnerView } from './components/OwnerView';
import { CheckoutSheet } from './components/CheckoutSheet';
import { LandingPage } from './components/LandingPage';
import { HotelDemoView } from './components/HotelDemoView';
import { fetchPublicStore } from './lib/api';
import { billTotals, formatInr } from '../shared/pricing.js';
import { DEFAULT_RESTAURANT } from '../shared/demoData.js';
import type { ActiveTab, MenuItem, OrderRecord, RestaurantSettings } from './types';

function detectRouteMode(): 'app' | 'landing' | 'hotel' {
  if (typeof window === 'undefined') return 'app';
  const p = window.location.pathname.replace(/\/+$/, '');
  if (p === '/for-restaurants' || p === '/pricing' || p === '/sell') return 'landing';
  if (p === '/hotel-demo' || p === '/hotel') return 'hotel';
  return 'app';
}

export function App() {
  const [routeMode, setRouteMode] = useState<'app' | 'landing' | 'hotel'>(detectRouteMode);
  const [activeTab, setActiveTab] = useState<ActiveTab>('menu');
  const [restaurant, setRestaurant] = useState<RestaurantSettings>(DEFAULT_RESTAURANT);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [trackedOrder, setTrackedOrder] = useState<OrderRecord | null>(null);

  const [table, setTable] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('table')?.trim() || '';
  });

  const loadStore = useCallback(async () => {
    try {
      setLoadError('');
      const data = await fetchPublicStore();
      setRestaurant(data.restaurant);
      setMenuItems(data.menuItems);
      document.title = `${data.restaurant.name} — Virunza`;
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load menu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStore();
  }, [loadStore]);

  const handleChangeQty = useCallback((itemId: string, delta: number) => {
    setCart((prev) => {
      const next = (prev[itemId] || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: Math.min(50, next) };
    });
  }, []);

  const cartSummary = useMemo(() => {
    const lines = Object.entries(cart)
      .map(([id, qty]) => {
        const item = menuItems.find((m) => m.id === id);
        return item ? { price: item.price, qty } : null;
      })
      .filter((l): l is { price: number; qty: number } => Boolean(l));
    const count = lines.reduce((s, l) => s + l.qty, 0);
    const totals = billTotals(lines, restaurant.gstPct);
    return { count, ...totals };
  }, [cart, menuItems, restaurant.gstPct]);

  useEffect(() => {
    const onPopState = () => {
      setRouteMode(detectRouteMode());
      setTable(new URLSearchParams(window.location.search).get('table')?.trim() || '');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleOrderPlaced = useCallback((order: OrderRecord) => {
    setTrackedOrder(order);
    setCart({});
  }, []);

  const isWideView = activeTab === 'owner';

  if (routeMode === 'landing') {
    return (
      <LandingPage
        onOpenDemo={() => {
          window.history.pushState({}, '', '/?table=5');
          setTable('5');
          setRouteMode('app');
        }}
        onOpenHotelDemo={(cur = 'USD') => {
          window.history.pushState({}, '', `/hotel-demo?room=204&currency=${encodeURIComponent(cur)}`);
          setRouteMode('hotel');
        }}
      />
    );
  }

  if (routeMode === 'hotel') {
    return (
      <HotelDemoView
        onOpenPricing={(cur?: string) => {
          const qs = cur ? `?currency=${encodeURIComponent(cur)}` : '';
          window.history.pushState({}, '', `/for-restaurants${qs}`);
          setRouteMode('landing');
        }}
        onOpenRestaurantDemo={() => {
          window.history.pushState({}, '', '/?table=5');
          setTable('5');
          setRouteMode('app');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F4F5F7] pb-24">
      {/* Hero Banner */}
      <HeroHeader restaurant={restaurant} table={table} />

      {/* Main Content */}
      <main
        className={`mx-auto w-full px-3.5 pt-3.5 sm:px-4 ${
          isWideView ? 'max-w-[980px]' : 'max-w-[540px]'
        }`}
      >
        {/* Segmented Control Tabs matching reference */}
        <nav
          aria-label="Primary sections"
          className="no-print mb-4 grid grid-cols-3 rounded-2xl bg-white p-1.5 shadow-[0_1px_4px_rgba(16,24,40,0.06)]"
        >
          {(
            [
              { id: 'menu', label: 'Menu' },
              { id: 'tableqr', label: 'Table QR' },
              { id: 'owner', label: 'Owner' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-xl py-2.5 text-[14.5px] font-extrabold transition-all ${
                  active
                    ? 'bg-[#DC3545] text-white shadow-sm'
                    : 'text-[#52525B] hover:bg-gray-50 hover:text-[#1A1A1A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {loadError && (
          <div
            role="alert"
            className="no-print mb-4 flex items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-semibold text-red-700"
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={loadStore}
              className="shrink-0 rounded-lg bg-white px-3 py-1 text-[12px] font-bold text-red-700 shadow-sm"
            >
              Retry
            </button>
          </div>
        )}

        {activeTab === 'menu' && (
          <MenuView
            items={menuItems}
            cart={cart}
            isOpen={restaurant.isOpen}
            onChangeQty={handleChangeQty}
            loading={loading}
          />
        )}

        {activeTab === 'tableqr' && <TableQrView restaurant={restaurant} />}

        {activeTab === 'owner' && (
          <OwnerView
            restaurant={restaurant}
            menuItems={menuItems}
            onRestaurantUpdated={setRestaurant}
            onMenuChanged={loadStore}
          />
        )}
      </main>

      {/* Live Order Banner if customer has an active order while browsing */}
      {activeTab === 'menu' && trackedOrder && cartSummary.count === 0 && (
        <div className="no-print fixed inset-x-3.5 bottom-4 z-40 mx-auto max-w-[508px]">
          <button
            type="button"
            onClick={() => setCheckoutOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-[#1A1A1A] px-4 py-3.5 text-left text-white shadow-xl"
          >
            <div>
              <p className="text-[13px] font-extrabold">Order {trackedOrder.orderNumber}</p>
              <p className="text-[11.5px] text-white/75 capitalize">
                Status: {trackedOrder.status}
              </p>
            </div>
            <span className="rounded-xl bg-white/15 px-3 py-1.5 text-[12.5px] font-extrabold">
              Track →
            </span>
          </button>
        </div>
      )}

      {/* Floating Emerald Bottom Cart Bar matching reference */}
      {activeTab === 'menu' && cartSummary.count > 0 && (
        <div className="no-print fixed inset-x-3.5 bottom-4 z-40 mx-auto max-w-[508px]">
          <button
            type="button"
            onClick={() => {
              setTrackedOrder(null);
              setCheckoutOpen(true);
            }}
            className="flex w-full items-center justify-between rounded-2xl bg-[#0F9D58] px-4 py-3 text-white shadow-[0_10px_28px_rgba(15,157,88,0.38)] transition-transform active:scale-[0.985]"
          >
            <div className="text-left leading-tight">
              <div className="text-[14px] font-extrabold">
                {cartSummary.count} {cartSummary.count === 1 ? 'item' : 'items'}
              </div>
              <div className="text-[11px] font-medium text-white/90">
                incl. {restaurant.gstPct}% GST
              </div>
            </div>

            <span className="text-[15.5px] font-extrabold tracking-tight">View order →</span>

            <span className="rounded-xl bg-white/20 px-3 py-1.5 text-[15px] font-extrabold tabular-nums">
              {formatInr(cartSummary.total)}
            </span>
          </button>
        </div>
      )}

      {/* Checkout & Live Tracking Drawer */}
      <CheckoutSheet
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        restaurant={restaurant}
        items={menuItems}
        cart={cart}
        defaultTable={table}
        onChangeQty={handleChangeQty}
        onOrderPlaced={handleOrderPlaced}
        trackedOrder={trackedOrder}
        onUpdateTrackedOrder={setTrackedOrder}
      />
    </div>
  );
}

export default App;
