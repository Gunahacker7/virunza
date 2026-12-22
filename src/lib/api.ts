import { auth } from './firebase';
import type { LeadRecord, LeadStatus, MenuItem, OrderRecord, OrderStatus, RestaurantSettings } from '../types';

async function authHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google first.');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchPublicStore(): Promise<{
  restaurant: RestaurantSettings;
  menuItems: MenuItem[];
}> {
  const res = await fetch('/api/public/store');
  return parseJson(res);
}

export async function submitPublicOrder(payload: {
  table: string;
  customerName: string;
  notes: string;
  utrRef: string;
  items: { itemId: string; qty: number }[];
}): Promise<OrderRecord> {
  const res = await fetch('/api/public/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchTrackedOrder(orderId: string, token: string): Promise<OrderRecord> {
  const res = await fetch(
    `/api/public/orders/${encodeURIComponent(orderId)}?token=${encodeURIComponent(token)}`
  );
  return parseJson(res);
}

export async function claimOwnerAccess(): Promise<{
  role: 'owner' | 'staff';
  restaurant: RestaurantSettings;
}> {
  const headers = await authHeaders();
  const res = await fetch('/api/owner/claim', { method: 'POST', headers });
  return parseJson(res);
}

export async function updateRestaurantSettings(
  settings: Partial<RestaurantSettings>
): Promise<{ restaurant: RestaurantSettings }> {
  const headers = await authHeaders();
  const res = await fetch('/api/owner/settings', {
    method: 'PUT',
    headers,
    body: JSON.stringify(settings),
  });
  return parseJson(res);
}

export async function createMenuItem(item: Omit<MenuItem, 'id'>): Promise<MenuItem> {
  const headers = await authHeaders();
  const res = await fetch('/api/owner/menu', {
    method: 'POST',
    headers,
    body: JSON.stringify(item),
  });
  return parseJson(res);
}

export async function updateMenuItem(id: string, item: Partial<MenuItem>): Promise<MenuItem> {
  const headers = await authHeaders();
  const res = await fetch(`/api/owner/menu/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(item),
  });
  return parseJson(res);
}

export async function deleteMenuItem(id: string): Promise<{ ok: boolean }> {
  const headers = await authHeaders();
  const res = await fetch(`/api/owner/menu/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  return parseJson(res);
}

export async function resetDemoMenu(): Promise<{ ok: boolean; count: number }> {
  const headers = await authHeaders();
  const res = await fetch('/api/owner/menu/reset', {
    method: 'POST',
    headers,
  });
  return parseJson(res);
}

export async function updateOrderStatus(
  id: string,
  payload: { status?: OrderStatus; paymentVerified?: boolean }
): Promise<OrderRecord> {
  const headers = await authHeaders();
  const res = await fetch(`/api/owner/orders/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchOwnerOrdersFallback(): Promise<{ orders: OrderRecord[] }> {
  const headers = await authHeaders();
  const res = await fetch('/api/owner/orders', { headers });
  return parseJson(res);
}

export async function submitSalesLead(payload: {
  contactName: string;
  businessName: string;
  contactInfo: string;
  cityRegion: string;
  plan: string;
  notes?: string;
}): Promise<{ ok: boolean; id: string }> {
  const res = await fetch('/api/public/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchOwnerLeads(): Promise<{ leads: LeadRecord[] }> {
  const headers = await authHeaders();
  const res = await fetch('/api/owner/leads', { headers });
  return parseJson(res);
}

export async function updateOwnerLeadStatus(
  id: string,
  status: LeadStatus
): Promise<LeadRecord> {
  const headers = await authHeaders();
  const res = await fetch(`/api/owner/leads/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });
  return parseJson(res);
}
