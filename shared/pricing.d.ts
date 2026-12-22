export type CurrencyCode = 'INR' | 'USD' | 'GBP' | 'CAD' | 'AED' | 'SGD' | 'EUR';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  locale: string;
  taxLabel: string;
  defaultTaxPct: number;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta>;

export interface UpiLinkParams {
  pa: string;
  pn: string;
  am: number;
  tn?: string;
}

export interface BillLine {
  price: number;
  qty: number;
}

export interface BillTotals {
  sub: number;
  gst: number;
  total: number;
}

export function getCurrencyMeta(code?: string): CurrencyMeta;
export function upiLink(params: UpiLinkParams): string;
export function billTotals(lines: BillLine[], gstPct?: number): BillTotals;
export function tableUrl(base: string, table: string | number, paramName?: string): string;
export function formatInr(amount: number): string;
export function formatMoney(amount: number, currencyCode?: string): string;
