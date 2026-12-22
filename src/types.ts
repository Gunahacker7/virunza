export type DietaryType = 'veg' | 'nonveg' | 'egg';

export type OrderStatus = 'pending' | 'preparing' | 'ready' | 'served' | 'cancelled';

export interface RestaurantSettings {
  name: string;
  tamilSubtitle: string;
  tagline: string;
  upiId: string;
  gstPct: number;
  isOpen: boolean;
  prepTime: string;
  rating: number;
  ratingCount: string;
  offerText: string;
  offerMinAmount: number;
  hasOwner?: boolean;
  ownerEmail?: string;
  staffEmails?: string[];
}

export interface MenuItem {
  id: string;
  name: string;
  tamilName?: string;
  desc?: string;
  cat: string;
  type: DietaryType;
  price: number;
  mrp?: number;
  rating?: number;
  bestseller?: boolean;
  recommended?: boolean;
  available: boolean;
  imageUrl?: string;
  sortOrder?: number;
  updatedAt?: string;
}

export interface OrderLineItem {
  itemId: string;
  name: string;
  tamilName?: string;
  type?: DietaryType;
  price: number;
  qty: number;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  table: string;
  customerName?: string;
  notes?: string;
  utrRef?: string;
  items: OrderLineItem[];
  subtotal: number;
  gstPct: number;
  gst: number;
  total: number;
  status: OrderStatus;
  paymentVerified: boolean;
  paymentLink?: string;
  trackingToken?: string;
  createdAt: string;
  updatedAt: string;
}

export type LeadStatus = 'new' | 'contacted' | 'demo_done' | 'won' | 'archived';

export interface LeadRecord {
  id: string;
  contactName: string;
  businessName: string;
  contactInfo: string;
  cityRegion: string;
  plan: string;
  notes?: string;
  status: LeadStatus;
  createdAt: string;
  updatedAt: string;
}

export type ActiveTab = 'menu' | 'tableqr' | 'owner';
export type OwnerSubTab = 'kitchen' | 'orders' | 'menu' | 'leads' | 'settings';
