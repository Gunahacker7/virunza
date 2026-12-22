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

export function upiLink(params: UpiLinkParams): string;
export function billTotals(lines: BillLine[], gstPct?: number): BillTotals;
export function tableUrl(base: string, table: string | number): string;
export function formatInr(amount: number): string;
