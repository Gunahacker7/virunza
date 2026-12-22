import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { DietaryMark } from './DietaryMark';
import { formatInr } from '../../shared/pricing.js';
import type { MenuItem } from '../types';

interface MenuViewProps {
  items: MenuItem[];
  cart: Record<string, number>;
  isOpen: boolean;
  onChangeQty: (itemId: string, delta: number) => void;
  loading: boolean;
}

const FALLBACK_COLORS: Record<string, string> = {
  Tiffin: '#FFF2DC',
  Meals: '#F2F7EB',
  Biryani: '#FDEAE3',
  Chinese: '#FFF8DC',
  Starters: '#FEEAE5',
  Beverages: '#F7EFE6',
  Desserts: '#FDF0E8',
};

export function MenuView({ items, cart, isOpen, onChangeQty, loading }: MenuViewProps) {
  const [search, setSearch] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [activeCat, setActiveCat] = useState('All');

  const categories = useMemo(() => {
    const set = new Set<string>();
    items.forEach((item) => {
      if (item.cat) set.add(item.cat);
    });
    return ['All', ...Array.from(set)];
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (vegOnly && item.type !== 'veg') return false;
      if (activeCat !== 'All' && item.cat !== activeCat) return false;
      if (q) {
        const hay = `${item.name} ${item.tamilName || ''} ${item.desc || ''} ${item.cat}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, vegOnly, activeCat, search]);

  const heading =
    activeCat === 'All'
      ? search.trim()
        ? 'Search results'
        : 'Recommended for you'
      : activeCat;

  return (
    <div className="space-y-3.5">
      {/* Closed notice */}
      {!isOpen && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-semibold text-amber-900">
          Kitchen is currently closed. You can browse the menu, and ordering will resume once we reopen.
        </div>
      )}

      {/* Search + VEG ONLY toggle row */}
      <div className="flex items-stretch gap-2.5">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]"
            strokeWidth={2}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dosa, biryani, coffee..."
            aria-label="Search menu items"
            className="h-full min-h-[46px] w-full rounded-2xl border border-[#E5E7EB] bg-white pl-10 pr-9 text-[14px] text-[#1A1A1A] placeholder:text-[#9CA3AF] shadow-[0_1px_2px_rgba(0,0,0,0.03)] focus:border-[#EA580C] focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#9CA3AF] hover:bg-gray-100 hover:text-gray-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={vegOnly}
          onClick={() => setVegOnly((v) => !v)}
          className={`flex shrink-0 flex-col items-center justify-center rounded-2xl border px-3 py-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors ${
            vegOnly
              ? 'border-[#15803D] bg-[#F0FDF4]'
              : 'border-[#E5E7EB] bg-white hover:bg-gray-50'
          }`}
        >
          <span className="text-[9.5px] font-extrabold tracking-wide text-[#15803D]">VEG ONLY</span>
          <span
            className={`relative mt-1 inline-flex h-[18px] w-9 items-center rounded-full border transition-colors ${
              vegOnly ? 'border-[#15803D] bg-[#15803D]' : 'border-[#D1D5DB] bg-[#E5E7EB]'
            }`}
          >
            <span
              className={`h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                vegOnly ? 'translate-x-[18px]' : 'translate-x-[2px]'
              }`}
            />
          </span>
        </button>
      </div>

      {/* Horizontal Category Pills */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0">
        {categories.map((cat) => {
          const active = cat === activeCat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCat(cat)}
              className={`shrink-0 rounded-2xl border px-4 py-2 text-[13.5px] font-bold transition-all ${
                active
                  ? 'border-[#F2994A] bg-[#FFF1E4] text-[#C25A14] shadow-sm'
                  : 'border-[#E5E7EB] bg-white text-[#1A1A1A] hover:border-[#D1D5DB]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Section Header */}
      <div className="flex items-baseline justify-between pt-1">
        <h2 className="text-[19px] font-extrabold tracking-tight text-[#1A1A1A]">{heading}</h2>
        <span className="text-[13px] font-medium text-[#6B7280]">
          {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      {/* Loading skeleton */}
      {loading && (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="flex h-[112px] animate-pulse items-center gap-3 rounded-2xl bg-white p-3 shadow-sm"
            >
              <div className="h-[88px] w-[88px] rounded-2xl bg-[#FFF2DC]" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-3/4 rounded bg-gray-200" />
                <div className="h-3 w-1/2 rounded bg-gray-100" />
                <div className="h-3 w-2/3 rounded bg-gray-100" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && filteredItems.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-6 py-10 text-center">
          <p className="text-[15px] font-bold text-[#1A1A1A]">No dishes match your filter</p>
          <p className="mt-1 text-[13px] text-[#6B7280]">
            Try clearing your search or turning off Veg Only.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setVegOnly(false);
              setActiveCat('All');
            }}
            className="mt-3 rounded-xl bg-[#FFF1E4] px-4 py-2 text-[13px] font-bold text-[#C25A14]"
          >
            Show all dishes
          </button>
        </div>
      )}

      {/* Dish Cards */}
      {!loading && (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const qty = cart[item.id] || 0;
            const bg = FALLBACK_COLORS[item.cat] || '#FFF2DC';
            const soldOut = item.available === false;

            return (
              <article
                key={item.id}
                className={`flex items-stretch gap-3 rounded-2xl border border-[#ECEEF2] bg-white p-2.5 shadow-[0_1px_4px_rgba(16,24,40,0.04)] transition-shadow hover:shadow-[0_4px_12px_rgba(16,24,40,0.06)] ${
                  soldOut ? 'opacity-65' : ''
                }`}
              >
                {/* Dish thumbnail */}
                <div
                  className="relative h-[88px] w-[88px] shrink-0 overflow-hidden rounded-2xl sm:h-[94px] sm:w-[94px]"
                  style={{ backgroundColor: bg }}
                >
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-3xl">🍽️</div>
                  )}
                  {item.bestseller && !soldOut && (
                    <span className="absolute left-1 top-1 rounded-md bg-[#FACC15] px-1.5 py-[2px] text-[8.5px] font-extrabold tracking-wide text-[#1F1600] shadow-sm">
                      BESTSELLER
                    </span>
                  )}
                  {soldOut && (
                    <span className="absolute inset-x-1 bottom-1 rounded-md bg-black/75 py-0.5 text-center text-[9px] font-bold uppercase tracking-wider text-white">
                      Sold Out
                    </span>
                  )}
                </div>

                {/* Info + Price/Add Row */}
                <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <DietaryMark type={item.type} />
                      <h3 className="truncate text-[15.5px] font-extrabold leading-tight text-[#1A1A1A]">
                        {item.name}
                      </h3>
                    </div>
                    {item.tamilName && (
                      <p className="font-tamil mt-0.5 truncate text-[12.5px] font-semibold leading-snug text-[#B45309]">
                        {item.tamilName}
                      </p>
                    )}
                    {item.desc && (
                      <p className="mt-0.5 line-clamp-1 text-[12px] text-[#6B7280]">{item.desc}</p>
                    )}
                  </div>

                  {/* Bottom row: Rating | Price + MRP | ADD / stepper */}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-[#0F9D58] px-1.5 py-[2px] text-[11px] font-bold text-white">
                      <span>★</span>
                      <span>{Number(item.rating || 4.8).toFixed(1)}</span>
                    </span>

                    <div className="ml-auto flex items-baseline gap-1.5 pr-1">
                      <span className="text-[15.5px] font-extrabold text-[#1A1A1A]">
                        {formatInr(item.price)}
                      </span>
                      {item.mrp && item.mrp > item.price ? (
                        <span className="text-[12px] font-medium text-[#9CA3AF] line-through">
                          {formatInr(item.mrp)}
                        </span>
                      ) : null}
                    </div>

                    {soldOut || !isOpen ? (
                      <button
                        type="button"
                        disabled
                        className="h-[34px] min-w-[70px] cursor-not-allowed rounded-xl border border-gray-200 bg-gray-100 px-3 text-[12px] font-bold text-gray-400"
                      >
                        {soldOut ? 'OUT' : 'CLOSED'}
                      </button>
                    ) : qty > 0 ? (
                      <div className="flex h-[34px] min-w-[82px] items-center justify-between rounded-xl bg-[#0F9D58] px-1.5 text-white shadow-sm">
                        <button
                          type="button"
                          onClick={() => onChangeQty(item.id, -1)}
                          aria-label={`Remove one ${item.name}`}
                          className="flex h-6 w-6 items-center justify-center rounded-lg text-[18px] font-bold leading-none hover:bg-white/20"
                        >
                          −
                        </button>
                        <span className="px-1 text-[13.5px] font-extrabold tabular-nums">{qty}</span>
                        <button
                          type="button"
                          onClick={() => onChangeQty(item.id, 1)}
                          aria-label={`Add one more ${item.name}`}
                          className="flex h-6 w-6 items-center justify-center rounded-lg text-[18px] font-bold leading-none hover:bg-white/20"
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onChangeQty(item.id, 1)}
                        className="h-[34px] min-w-[70px] rounded-xl border-[1.5px] border-[#0F9D58] bg-white px-4 text-[13px] font-extrabold tracking-wide text-[#0F9D58] transition-colors hover:bg-[#ECFDF5] active:scale-95"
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
      )}

      <p className="pt-2 text-center text-[12px] text-[#6B7280]">
        Prices include packing. GST added at checkout. Pay directly via UPI with zero extra fees.
      </p>
    </div>
  );
}
