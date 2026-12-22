import { useMemo, useState } from 'react';
import { Printer, QrCode } from 'lucide-react';
import { QrCanvas } from './QrCanvas';
import { tableUrl } from '../../shared/pricing.js';
import type { RestaurantSettings } from '../types';

interface TableQrViewProps {
  restaurant: RestaurantSettings;
}

export function TableQrView({ restaurant }: TableQrViewProps) {
  const defaultBase =
    typeof window !== 'undefined' ? window.location.origin + '/' : 'https://example.com/';
  const [baseUrl, setBaseUrl] = useState(defaultBase);
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [singleTable, setSingleTable] = useState(5);
  const [rangeFrom, setRangeFrom] = useState(1);
  const [rangeTo, setRangeTo] = useState(6);

  const tables = useMemo(() => {
    if (mode === 'single') {
      return [Math.max(1, Number(singleTable) || 1)];
    }
    const start = Math.max(1, Math.min(100, Number(rangeFrom) || 1));
    const end = Math.max(start, Math.min(start + 23, Number(rangeTo) || start));
    const list: number[] = [];
    for (let t = start; t <= end; t++) list.push(t);
    return list;
  }, [mode, singleTable, rangeFrom, rangeTo]);

  return (
    <div className="space-y-4">
      {/* Controls (hidden when printing) */}
      <div className="no-print rounded-2xl border border-[#ECEEF2] bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E4] text-[#C25A14]">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-[18px] font-extrabold text-[#1A1A1A]">Printable Table QR Cards</h2>
            <p className="mt-0.5 text-[13px] text-[#6B7280]">
              Customers scan once to open the menu with their table number pre-selected and pay by UPI.
            </p>
          </div>
        </div>

        {/* Mode toggle */}
        <div className="mt-4 inline-flex w-full rounded-xl bg-[#F3F4F6] p-1">
          <button
            type="button"
            onClick={() => setMode('single')}
            className={`flex-1 rounded-lg py-2 text-[13px] font-bold transition ${
              mode === 'single' ? 'bg-white text-[#1A1A1A] shadow-sm' : 'text-[#6B7280]'
            }`}
          >
            Single Table
          </button>
          <button
            type="button"
            onClick={() => setMode('batch')}
            className={`flex-1 rounded-lg py-2 text-[13px] font-bold transition ${
              mode === 'batch' ? 'bg-white text-[#1A1A1A] shadow-sm' : 'text-[#6B7280]'
            }`}
          >
            Batch Print (Range)
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <label className="block text-[12.5px] font-bold text-[#374151]">
            Menu URL
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://your-restaurant.cloud.run/"
              className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-[14px] font-medium focus:border-[#EA580C] focus:outline-none"
            />
          </label>

          {mode === 'single' ? (
            <label className="block text-[12.5px] font-bold text-[#374151]">
              Table number
              <input
                type="number"
                min={1}
                max={200}
                value={singleTable}
                onChange={(e) => setSingleTable(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-[14px] font-bold focus:border-[#EA580C] focus:outline-none"
              />
            </label>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-[12.5px] font-bold text-[#374151]">
                From table
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={rangeFrom}
                  onChange={(e) => setRangeFrom(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-[14px] font-bold focus:border-[#EA580C] focus:outline-none"
                />
              </label>
              <label className="block text-[12.5px] font-bold text-[#374151]">
                To table (max 24/sheet)
                <input
                  type="number"
                  min={rangeFrom}
                  max={rangeFrom + 23}
                  value={rangeTo}
                  onChange={(e) => setRangeTo(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-[14px] font-bold focus:border-[#EA580C] focus:outline-none"
                />
              </label>
            </div>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#D93848] py-3.5 text-[14.5px] font-extrabold text-white shadow-sm transition hover:bg-[#BE2B39]"
          >
            <Printer className="h-4.5 w-4.5" />
            <span>Print {tables.length === 1 ? 'Table Card' : `${tables.length} Table Cards`}</span>
          </button>
        </div>
      </div>

      {/* Printable Preview Cards */}
      <div
        className={`print-area grid gap-4 ${
          tables.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {tables.map((t) => {
          const url = tableUrl(baseUrl, t);
          return (
            <div
              key={t}
              className="print-card overflow-hidden rounded-3xl border-2 border-dashed border-[#D94E0F]/50 bg-white text-center shadow-sm"
            >
              <div className="hero-gradient px-4 py-3 text-white">
                <p className="text-[10px] font-extrabold tracking-[0.16em] text-white/90">
                  SCAN · ORDER · PAY
                </p>
                <h3 className="mt-0.5 text-[24px] font-extrabold leading-tight">{restaurant.name}</h3>
                {restaurant.tamilSubtitle && (
                  <p className="font-tamil text-[12px] text-white/90">{restaurant.tamilSubtitle}</p>
                )}
              </div>

              <div className="px-5 py-5">
                <p className="text-[12px] font-extrabold uppercase tracking-wider text-[#C2410C]">
                  Scan for Menu &amp; UPI Payment
                </p>
                <div className="my-3 flex justify-center">
                  <QrCanvas value={url} size={tables.length > 1 ? 156 : 210} />
                </div>
                <span className="inline-block rounded-full bg-[#0F9D58] px-6 py-1.5 text-[18px] font-extrabold tracking-wide text-white">
                  TABLE {t}
                </span>
                <p className="mt-2.5 break-all text-[10.5px] text-gray-400">{url}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
