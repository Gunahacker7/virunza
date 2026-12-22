import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, orderBy, query, type Unsubscribe } from 'firebase/firestore';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  ExternalLink,
  Inbox,
  LogOut,
  Pencil,
  Plus,
  ReceiptIndianRupee,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
  UtensilsCrossed,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DietaryMark } from './DietaryMark';
import {
  auth,
  db,
  getStandaloneUrl,
  handleFirestoreError,
  isPopupBlockedOrEmbedded,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from '../lib/firebase';
import {
  claimOwnerAccess,
  createMenuItem,
  deleteMenuItem,
  fetchOwnerLeads,
  fetchOwnerOrdersFallback,
  resetDemoMenu,
  updateMenuItem,
  updateOrderStatus,
  updateOwnerLeadStatus,
  updateRestaurantSettings,
} from '../lib/api';
import { formatInr } from '../../shared/pricing.js';
import type {
  DietaryType,
  LeadRecord,
  LeadStatus,
  MenuItem,
  OrderRecord,
  OrderStatus,
  OwnerSubTab,
  RestaurantSettings,
} from '../types';

interface OwnerViewProps {
  restaurant: RestaurantSettings;
  menuItems: MenuItem[];
  onRestaurantUpdated: (r: RestaurantSettings) => void;
  onMenuChanged: () => void;
}

const IMAGE_PRESETS = [
  { label: 'Masala Dosa', url: '/images/masala-dosa.jpg' },
  { label: 'Idli Sambar', url: '/images/idli-sambar.jpg' },
  { label: 'Pongal Vadai', url: '/images/pongal-vadai.jpg' },
  { label: 'Full Meals', url: '/images/meals-full.jpg' },
  { label: 'Chicken Biryani', url: '/images/chicken-biryani.jpg' },
  { label: 'Mutton Biryani', url: '/images/mutton-biryani.jpg' },
  { label: 'Egg Fried Rice', url: '/images/egg-fried-rice.jpg' },
  { label: 'Chicken 65', url: '/images/chicken-65.jpg' },
  { label: 'Paneer Masala', url: '/images/paneer-butter-masala.jpg' },
  { label: 'Filter Coffee', url: '/images/filter-coffee.jpg' },
  { label: 'Lime Soda', url: '/images/fresh-lime-soda.jpg' },
  { label: 'Gulab Jamun', url: '/images/gulab-jamun.jpg' },
];

const EMPTY_FORM = {
  name: '',
  tamilName: '',
  desc: '',
  cat: 'Tiffin',
  type: 'veg' as DietaryType,
  price: '',
  mrp: '',
  rating: '4.8',
  bestseller: false,
  available: true,
  imageUrl: '/images/masala-dosa.jpg',
};

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore autoplay restriction
  }
}

export function OwnerView({
  restaurant,
  menuItems,
  onRestaurantUpdated,
  onMenuChanged,
}: OwnerViewProps) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<'none' | 'owner' | 'staff'>('none');
  const [accessError, setAccessError] = useState('');
  const [showOpenInBrowser, setShowOpenInBrowser] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [subTab, setSubTab] = useState<OwnerSubTab>('kitchen');

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [toast, setToast] = useState('');

  // Menu form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [savingItem, setSavingItem] = useState(false);

  // Settings form
  const [settingsForm, setSettingsForm] = useState({
    name: restaurant.name,
    tamilSubtitle: restaurant.tamilSubtitle,
    tagline: restaurant.tagline,
    upiId: restaurant.upiId,
    gstPct: String(restaurant.gstPct),
    isOpen: restaurant.isOpen,
    prepTime: restaurant.prepTime,
    offerText: restaurant.offerText,
    offerMinAmount: String(restaurant.offerMinAmount || 0),
    staffEmailsText: (restaurant.staffEmails || []).join(', '),
  });
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setSettingsForm({
      name: restaurant.name,
      tamilSubtitle: restaurant.tamilSubtitle,
      tagline: restaurant.tagline,
      upiId: restaurant.upiId,
      gstPct: String(restaurant.gstPct),
      isOpen: restaurant.isOpen,
      prepTime: restaurant.prepTime,
      offerText: restaurant.offerText,
      offerMinAmount: String(restaurant.offerMinAmount || 0),
      staffEmailsText: (restaurant.staffEmails || []).join(', '),
    });
  }, [restaurant]);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  }

  // Track Firebase auth state and claim/verify restaurant role
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAccessError('');
      if (!u) {
        setRole('none');
        setOrders([]);
        setAuthReady(true);
        return;
      }
      try {
        const res = await claimOwnerAccess();
        setRole(res.role);
        onRestaurantUpdated(res.restaurant);
      } catch (err) {
        setRole('none');
        setAccessError(err instanceof Error ? err.message : 'Unable to verify restaurant access.');
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Attach authenticated real-time listeners for orders & restaurant config
  useEffect(() => {
    if (!user || role === 'none') return;
    setOrdersLoading(true);
    let prevPendingIds = new Set<string>();
    let firstSnapshot = true;

    const ordersQuery = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(150));
    const unsubOrders: Unsubscribe = onSnapshot(
      ordersQuery,
      (snap) => {
        const list: OrderRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        }));
        const pendingNow = new Set(list.filter((o) => o.status === 'pending').map((o) => o.id));
        if (!firstSnapshot && soundOn) {
          for (const pid of pendingNow) {
            if (!prevPendingIds.has(pid)) {
              playChime();
              notify('New table order received!');
              break;
            }
          }
        }
        prevPendingIds = pendingNow;
        firstSnapshot = false;
        setOrders(list);
        setOrdersLoading(false);
      },
      async (err) => {
        handleFirestoreError(err, OperationType.LIST, 'orders');
        try {
          const fallback = await fetchOwnerOrdersFallback();
          setOrders(fallback.orders);
        } catch {
          // ignore
        } finally {
          setOrdersLoading(false);
        }
      }
    );

    const unsubRest = onSnapshot(
      doc(db, 'restaurants', 'default'),
      (snap) => {
        if (snap.exists()) {
          onRestaurantUpdated(snap.data() as RestaurantSettings);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'restaurants/default');
      }
    );

    return () => {
      unsubOrders();
      unsubRest();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, role, soundOn]);

  useEffect(() => {
    if (!user || role !== 'owner') return;
    setLeadsLoading(true);
    fetchOwnerLeads()
      .then((res) => setLeads(res.leads))
      .catch(() => setLeads([]))
      .finally(() => setLeadsLoading(false));
  }, [user, role]);

  async function handleLeadStatus(leadId: string, status: LeadStatus) {
    try {
      const updated = await updateOwnerLeadStatus(leadId, status);
      setLeads((prev) => prev.map((l) => (l.id === leadId ? updated : l)));
      notify(`Lead updated → ${status}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update inquiry.');
    }
  }

  async function handleSignIn() {
    setSigningIn(true);
    setAccessError('');
    setShowOpenInBrowser(false);
    try {
      await signInWithGoogle();
    } catch (err) {
      if (isPopupBlockedOrEmbedded(err)) {
        setShowOpenInBrowser(true);
      }
      setAccessError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSigningIn(false);
    }
  }

  async function handleOrderAction(order: OrderRecord, status: OrderStatus, paymentVerified?: boolean) {
    try {
      const updated = await updateOrderStatus(order.id, {
        status,
        ...(paymentVerified !== undefined ? { paymentVerified } : {}),
      });
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...updated } : o)));
      notify(`Order ${order.orderNumber} → ${status}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !Number(form.price)) {
      notify('Dish name and price are required.');
      return;
    }
    setSavingItem(true);
    try {
      const payload = {
        name: form.name.trim(),
        tamilName: form.tamilName.trim(),
        desc: form.desc.trim(),
        cat: form.cat.trim() || 'Specials',
        type: form.type,
        price: Number(form.price),
        mrp: Number(form.mrp) || 0,
        rating: Number(form.rating) || 4.8,
        bestseller: form.bestseller,
        recommended: true,
        available: form.available,
        imageUrl: form.imageUrl.trim(),
      };
      if (editingId) {
        await updateMenuItem(editingId, payload);
        notify('Dish updated!');
      } else {
        await createMenuItem(payload);
        notify('Dish added to menu!');
      }
      setEditingId(null);
      setForm(EMPTY_FORM);
      onMenuChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save dish.');
    } finally {
      setSavingItem(false);
    }
  }

  async function handleDeleteItem(item: MenuItem) {
    if (!window.confirm(`Delete "${item.name}" from the menu?`)) return;
    try {
      await deleteMenuItem(item.id);
      notify('Dish removed.');
      onMenuChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  async function handleToggleAvailability(item: MenuItem) {
    try {
      await updateMenuItem(item.id, { available: item.available === false });
      notify(`${item.name} marked ${item.available === false ? 'Available' : 'Sold Out'}`);
      onMenuChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function handleResetMenu() {
    if (!window.confirm('Restore all 12 default Anbu Mess menu items?')) return;
    try {
      await resetDemoMenu();
      notify('Default menu restored!');
      onMenuChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Reset failed.');
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const staffEmails = settingsForm.staffEmailsText
        .split(/[,\n]/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const res = await updateRestaurantSettings({
        name: settingsForm.name.trim(),
        tamilSubtitle: settingsForm.tamilSubtitle.trim(),
        tagline: settingsForm.tagline.trim(),
        upiId: settingsForm.upiId.trim(),
        gstPct: Number(settingsForm.gstPct) || 0,
        isOpen: settingsForm.isOpen,
        prepTime: settingsForm.prepTime.trim(),
        offerText: settingsForm.offerText.trim(),
        offerMinAmount: Number(settingsForm.offerMinAmount) || 0,
        staffEmails,
      });
      onRestaurantUpdated(res.restaurant);
      notify('Settings saved!');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSavingSettings(false);
    }
  }

  const metrics = useMemo(() => {
    const valid = orders.filter((o) => o.status !== 'cancelled');
    const revenue = valid.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const pending = orders.filter((o) => o.status === 'pending').length;
    const activeKitchen = orders.filter((o) => o.status === 'preparing' || o.status === 'ready').length;
    return {
      revenue,
      totalCount: valid.length,
      pending,
      activeKitchen,
      avg: valid.length ? Math.round(revenue / valid.length) : 0,
    };
  }, [orders]);

  // SIGN-IN GATE
  if (!authReady) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
        <p className="text-[14px] font-semibold text-gray-500">Checking session…</p>
      </div>
    );
  }

  if (!user || role === 'none') {
    const standalone = typeof window !== 'undefined' ? getStandaloneUrl() : '';
    return (
      <div className="mx-auto max-w-[440px] rounded-3xl border border-[#ECEEF2] bg-white p-6 text-center shadow-sm sm:p-7">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF1E4] text-[#C25A14]">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-[21px] font-extrabold text-[#1A1A1A]">Owner &amp; Kitchen Portal</h2>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#6B7280]">
          Sign in with your Google account to manage live table orders, verify UPI payments, edit dishes, and configure restaurant settings.
        </p>

        {accessError && (
          <div role="alert" className="mt-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-[12.5px] font-semibold text-red-700">
            {accessError}
          </div>
        )}

        {!user ? (
          <button
            type="button"
            disabled={signingIn}
            onClick={handleSignIn}
            className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#1A1A1A] py-3.5 text-[14.5px] font-bold text-white shadow-sm transition hover:bg-black disabled:opacity-60"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.18-2.07H12z"
              />
              <path
                fill="#34A853"
                d="M12 22c2.75 0 5.05-.91 6.73-2.47l-3.3-2.56c-.91.61-2.08.98-3.43.98-2.64 0-4.88-1.78-5.68-4.18H2.91v2.64A10 10 0 0 0 12 22z"
              />
              <path
                fill="#FBBC05"
                d="M6.32 13.77A6.01 6.01 0 0 1 6 12c0-.61.11-1.2.32-1.77V7.59H2.91A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.41l3.25-2.64z"
              />
              <path
                fill="#4285F4"
                d="M12 6.05c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.99 14.75 2 12 2a10 10 0 0 0-9.09 5.59l3.41 2.64c.8-2.4 3.04-4.18 5.68-4.18z"
              />
            </svg>
            <span>{signingIn ? 'Signing in…' : 'Sign in with Google'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => signOutUser()}
            className="mt-5 w-full rounded-2xl border border-gray-300 py-3 text-[14px] font-bold text-gray-700 hover:bg-gray-50"
          >
            Sign out ({user.email})
          </button>
        )}

        {(showOpenInBrowser || (typeof window !== 'undefined' && window.self !== window.top)) && (
          <a
            href={standalone}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center justify-center gap-1.5 text-[12.5px] font-bold text-[#C25A14] hover:underline"
          >
            <span>Open in Browser to Sign In</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-4">
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#1A1A1A] px-5 py-2.5 text-[13px] font-bold text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* Account Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#ECEEF2] bg-white px-4 py-3 shadow-sm">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFF1E4] text-[13px] font-extrabold text-[#C25A14]">
            {(user.displayName || user.email || 'O').slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-extrabold text-[#1A1A1A]">
              {user.displayName || 'Restaurant Manager'}{' '}
              <span className="ml-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#0F9D58]">
                {role}
              </span>
            </p>
            <p className="truncate text-[11.5px] text-gray-500">{user.email}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-gray-200 px-3 py-1.5 text-[12px] font-bold text-gray-700 hover:bg-gray-50"
            title="Toggle new-order chime"
          >
            {soundOn ? <Volume2 className="h-3.5 w-3.5 text-[#0F9D58]" /> : <VolumeX className="h-3.5 w-3.5 text-gray-400" />}
            <span>{soundOn ? 'Sound on' : 'Muted'}</span>
          </button>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="inline-flex items-center gap-1 rounded-xl border border-gray-200 px-3 py-1.5 text-[12px] font-bold text-gray-700 hover:bg-gray-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div
        className={`grid w-full gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-gray-100 sm:gap-1.5 sm:p-1.5 ${
          role === 'owner' ? 'grid-cols-5' : 'grid-cols-4'
        }`}
      >
        {[
          { id: 'kitchen', label: 'Kitchen', icon: ChefHat, badge: metrics.pending },
          { id: 'orders', label: 'Orders', icon: ReceiptIndianRupee, badge: 0 },
          { id: 'menu', label: 'Menu', icon: UtensilsCrossed, badge: 0 },
          ...(role === 'owner'
            ? [{ id: 'leads', label: 'Leads', icon: Inbox, badge: leads.filter((l) => l.status === 'new').length }]
            : []),
          { id: 'settings', label: 'Settings', icon: Settings, badge: 0 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as OwnerSubTab)}
              className={`relative flex min-w-0 items-center justify-center gap-1 rounded-xl px-1 py-2.5 text-[11px] font-extrabold transition sm:gap-1.5 sm:px-2 sm:text-[12.5px] ${
                active ? 'bg-[#D93848] text-white shadow-sm' : 'text-[#52525B] hover:bg-gray-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="truncate">{tab.label}</span>
              {tab.badge > 0 && (
                <span
                  className={`absolute -right-0.5 -top-0.5 flex h-4.5 min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold ${
                    active ? 'bg-[#FACC15] text-[#1A1A1A]' : 'bg-[#D93848] text-white'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* KPI Strip */}
      {(subTab === 'kitchen' || subTab === 'orders') && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
            <p className="text-[11.5px] font-bold uppercase tracking-wide text-gray-500">Revenue</p>
            <p className="mt-1 text-[22px] font-extrabold text-[#0F9D58]">{formatInr(metrics.revenue)}</p>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
            <p className="text-[11.5px] font-bold uppercase tracking-wide text-gray-500">Orders</p>
            <p className="mt-1 text-[22px] font-extrabold text-[#1A1A1A]">{metrics.totalCount}</p>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
            <p className="text-[11.5px] font-bold uppercase tracking-wide text-gray-500">To Verify</p>
            <p className="mt-1 text-[22px] font-extrabold text-[#D93848]">{metrics.pending}</p>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
            <p className="text-[11.5px] font-bold uppercase tracking-wide text-gray-500">In Kitchen</p>
            <p className="mt-1 text-[22px] font-extrabold text-[#C25A14]">{metrics.activeKitchen}</p>
          </div>
        </div>
      )}

      {/* KITCHEN LIVE BOARD */}
      {subTab === 'kitchen' && (
        <div className="grid gap-4 md:grid-cols-3">
          {([
            { status: 'pending', title: 'New · Verify UPI', accent: 'border-amber-300 bg-amber-50/50', badge: 'bg-amber-100 text-amber-800' },
            { status: 'preparing', title: 'Preparing', accent: 'border-orange-300 bg-orange-50/50', badge: 'bg-orange-100 text-orange-800' },
            { status: 'ready', title: 'Ready to Serve', accent: 'border-emerald-300 bg-emerald-50/50', badge: 'bg-emerald-100 text-emerald-800' },
          ] as const).map((col) => {
            const colOrders = orders.filter((o) => o.status === col.status);
            return (
              <div key={col.status} className={`rounded-2xl border p-3.5 ${col.accent}`}>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-[14px] font-extrabold text-[#1A1A1A]">{col.title}</h3>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold ${col.badge}`}>
                    {colOrders.length}
                  </span>
                </div>

                {ordersLoading ? (
                  <p className="py-6 text-center text-[13px] text-gray-500">Loading live orders…</p>
                ) : colOrders.length === 0 ? (
                  <p className="rounded-xl bg-white/70 py-6 text-center text-[12.5px] font-medium text-gray-400">
                    All caught up
                  </p>
                ) : (
                  <div className="space-y-3">
                    {colOrders.map((order) => (
                      <div key={order.id} className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-gray-100">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="inline-block rounded-lg bg-[#1A1A1A] px-2.5 py-0.5 text-[12px] font-extrabold text-white">
                              Table {order.table}
                            </span>
                            <p className="mt-1 text-[11.5px] font-semibold text-gray-500">
                              {order.orderNumber}
                              {order.customerName ? ` · ${order.customerName}` : ''}
                            </p>
                          </div>
                          <span className="text-[15px] font-extrabold text-[#0F9D58]">
                            {formatInr(order.total)}
                          </span>
                        </div>

                        {order.utrRef && (
                          <p className="mt-1.5 rounded-lg bg-purple-50 px-2 py-1 text-[11px] font-bold text-purple-800">
                            UPI Ref: {order.utrRef}
                          </p>
                        )}

                        <ul className="mt-2.5 space-y-1 border-t border-dashed border-gray-200 pt-2 text-[13px]">
                          {order.items.map((l) => (
                            <li key={l.itemId} className="flex justify-between gap-2">
                              <span className="font-semibold text-[#1A1A1A]">
                                {l.qty}× {l.name}
                              </span>
                            </li>
                          ))}
                        </ul>

                        {order.notes && (
                          <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-amber-900">
                            Note: {order.notes}
                          </p>
                        )}

                        <div className="mt-3 flex gap-2">
                          {col.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOrderAction(order, 'preparing', true)}
                                className="flex-1 rounded-xl bg-[#0F9D58] py-2 text-[12px] font-extrabold text-white hover:bg-[#0B8549]"
                              >
                                Verify &amp; Cook
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOrderAction(order, 'cancelled', false)}
                                className="rounded-xl border border-red-200 px-3 py-2 text-[12px] font-bold text-red-600 hover:bg-red-50"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                          {col.status === 'preparing' && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(order, 'ready')}
                              className="w-full rounded-xl bg-[#EA580C] py-2 text-[12px] font-extrabold text-white hover:bg-[#C2410C]"
                            >
                              Mark Ready
                            </button>
                          )}
                          {col.status === 'ready' && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(order, 'served')}
                              className="w-full rounded-xl bg-[#1A1A1A] py-2 text-[12px] font-extrabold text-white hover:bg-black"
                            >
                              Mark Served
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ORDERS LOG */}
      {subTab === 'orders' && (
        <div className="rounded-2xl border border-[#ECEEF2] bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[16px] font-extrabold text-[#1A1A1A]">Order History</h3>
            <span className="text-[12.5px] font-semibold text-gray-500">
              Avg order {formatInr(metrics.avg)}
            </span>
          </div>

          {orders.length === 0 ? (
            <p className="py-8 text-center text-[13.5px] text-gray-400">No orders yet.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {orders.map((o) => (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-extrabold text-[#1A1A1A]">{o.orderNumber}</span>
                      <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-bold text-gray-700">
                        Table {o.table}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold uppercase ${
                          o.status === 'served'
                            ? 'bg-emerald-50 text-emerald-700'
                            : o.status === 'cancelled'
                              ? 'bg-red-50 text-red-700'
                              : o.status === 'ready'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {o.paymentVerified ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                        {o.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-gray-600">
                      {o.items.map((l) => `${l.name} × ${l.qty}`).join(', ')}
                    </p>
                    <p className="text-[11px] text-gray-400">
                      {new Date(o.createdAt).toLocaleString('en-IN')}
                      {o.utrRef ? ` · Ref: ${o.utrRef}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[15px] font-extrabold text-[#1A1A1A]">{formatInr(o.total)}</p>
                    <p className="text-[11px] font-semibold text-gray-400">
                      {o.paymentVerified ? 'UPI verified' : 'Pending verify'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MENU CRUD EDITOR */}
      {subTab === 'menu' && (
        <div className="grid w-full min-w-0 gap-4 lg:grid-cols-5">
          {/* Add/Edit Form */}
          <form
            onSubmit={handleSaveItem}
            className="h-fit min-w-0 space-y-3 rounded-2xl border border-[#ECEEF2] bg-white p-4 shadow-sm sm:p-5 lg:col-span-2"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-extrabold text-[#1A1A1A]">
                {editingId ? 'Edit Dish' : 'Add New Dish'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setForm(EMPTY_FORM);
                  }}
                  className="text-[12px] font-bold text-[#D93848]"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <label className="block text-[12px] font-bold text-gray-600">
              English name *
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ghee Roast Dosa"
                className="mt-1 w-full min-w-0 rounded-xl border border-gray-200 px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
              />
            </label>

            <label className="block text-[12px] font-bold text-gray-600">
              Tamil name
              <input
                value={form.tamilName}
                onChange={(e) => setForm({ ...form, tamilName: e.target.value })}
                placeholder="நெய் ரோஸ்ட் தோசை"
                className="font-tamil mt-1 w-full min-w-0 rounded-xl border border-gray-200 px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block min-w-0 text-[12px] font-bold text-gray-600">
                Price (₹) *
                <input
                  required
                  type="number"
                  min={1}
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder="110"
                  className="mt-1 w-full min-w-0 rounded-xl border border-gray-200 px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
                />
              </label>
              <label className="block min-w-0 text-[12px] font-bold text-gray-600">
                MRP / Strike (₹)
                <input
                  type="number"
                  min={0}
                  value={form.mrp}
                  onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                  placeholder="130"
                  className="mt-1 w-full min-w-0 rounded-xl border border-gray-200 px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block min-w-0 text-[12px] font-bold text-gray-600">
                Category
                <input
                  value={form.cat}
                  onChange={(e) => setForm({ ...form, cat: e.target.value })}
                  placeholder="Tiffin"
                  className="mt-1 w-full min-w-0 rounded-xl border border-gray-200 px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
                />
              </label>
              <label className="block min-w-0 text-[12px] font-bold text-gray-600">
                Dietary type
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value as DietaryType })}
                  className="mt-1 w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
                >
                  <option value="veg">Veg</option>
                  <option value="nonveg">Non-veg</option>
                  <option value="egg">Egg</option>
                </select>
              </label>
            </div>

            <label className="block text-[12px] font-bold text-gray-600">
              Description
              <input
                value={form.desc}
                onChange={(e) => setForm({ ...form, desc: e.target.value })}
                placeholder="Golden crispy roast with ghee"
                className="mt-1 w-full min-w-0 rounded-xl border border-gray-200 px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
              />
            </label>

            <label className="block text-[12px] font-bold text-gray-600">
              Dish artwork preset
              <select
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                className="mt-1 w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
              >
                {IMAGE_PRESETS.map((p) => (
                  <option key={p.url} value={p.url}>
                    {p.label}
                  </option>
                ))}
                <option value="">No image</option>
              </select>
            </label>

            <div className="flex flex-wrap gap-4 pt-1 text-[13px] font-bold text-gray-700">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.bestseller}
                  onChange={(e) => setForm({ ...form, bestseller: e.target.checked })}
                  className="h-4 w-4 accent-[#EA580C]"
                />
                Bestseller badge
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.available}
                  onChange={(e) => setForm({ ...form, available: e.target.checked })}
                  className="h-4 w-4 accent-[#0F9D58]"
                />
                Available
              </label>
            </div>

            <button
              type="submit"
              disabled={savingItem}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#0F9D58] py-3 text-[14px] font-extrabold text-white shadow-sm hover:bg-[#0B8549] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {savingItem ? 'Saving…' : editingId ? 'Save Changes' : 'Add Dish'}
            </button>

            {role === 'owner' && (
              <button
                type="button"
                onClick={handleResetMenu}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-gray-200 py-2.5 text-[12.5px] font-bold text-gray-600 hover:bg-gray-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reset demo menu
              </button>
            )}
          </form>

          {/* Existing Items List */}
          <div className="min-w-0 space-y-2.5 lg:col-span-3">
            {menuItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#ECEEF2] bg-white p-3 shadow-sm sm:flex-nowrap sm:gap-3"
              >
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="h-12 w-12 shrink-0 rounded-xl object-cover sm:h-14 sm:w-14"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-xl sm:h-14 sm:w-14">
                    🍽️
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <DietaryMark type={item.type} />
                    <span className="truncate text-[14px] font-extrabold text-[#1A1A1A]">
                      {item.name}
                    </span>
                  </div>
                  <p className="truncate text-[12px] text-gray-500">
                    {item.cat} · <strong>{formatInr(item.price)}</strong>
                    {item.mrp && item.mrp > item.price ? ` (MRP ${formatInr(item.mrp)})` : ''}
                  </p>
                </div>

                <div className="ml-auto flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleToggleAvailability(item)}
                    className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                      item.available !== false
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {item.available !== false ? 'In stock' : 'Sold out'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Edit ${item.name}`}
                    onClick={() => {
                      setEditingId(item.id);
                      setForm({
                        name: item.name,
                        tamilName: item.tamilName || '',
                        desc: item.desc || '',
                        cat: item.cat,
                        type: item.type,
                        price: String(item.price),
                        mrp: item.mrp ? String(item.mrp) : '',
                        rating: String(item.rating || 4.8),
                        bestseller: Boolean(item.bestseller),
                        available: item.available !== false,
                        imageUrl: item.imageUrl || '',
                      });
                    }}
                    className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${item.name}`}
                    onClick={() => handleDeleteItem(item)}
                    className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SALES LEADS (OWNER ONLY) */}
      {subTab === 'leads' && role === 'owner' && (
        <div className="rounded-2xl border border-[#ECEEF2] bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[16px] font-extrabold text-[#1A1A1A]">Setup Inquiries &amp; Leads</h3>
              <p className="text-[12px] text-gray-500">
                Requests submitted from your `/for-restaurants` pricing page appear here.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setLeadsLoading(true);
                fetchOwnerLeads()
                  .then((res) => setLeads(res.leads))
                  .finally(() => setLeadsLoading(false));
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-gray-200 px-3 py-1.5 text-[12px] font-bold text-gray-700 hover:bg-gray-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>

          {leadsLoading ? (
            <p className="py-8 text-center text-[13px] text-gray-500">Loading inquiries…</p>
          ) : leads.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-gray-400">
              No setup inquiries yet. Share your `/for-restaurants` link to start collecting leads!
            </p>
          ) : (
            <div className="divide-y divide-gray-100">
              {leads.map((lead) => (
                <div key={lead.id} className="flex flex-wrap items-start justify-between gap-3 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14.5px] font-extrabold text-[#1A1A1A]">
                        {lead.businessName}
                      </span>
                      <span className="rounded-md bg-[#FFF1E4] px-2 py-0.5 text-[11px] font-bold text-[#C25A14]">
                        {lead.plan}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] font-semibold text-gray-700">
                      {lead.contactName} · {lead.contactInfo}
                      {lead.cityRegion ? ` · ${lead.cityRegion}` : ''}
                    </p>
                    {lead.notes && (
                      <p className="mt-1 text-[12px] text-gray-500">{lead.notes}</p>
                    )}
                    <p className="mt-1 text-[11px] text-gray-400">
                      {new Date(lead.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <select
                    aria-label={`Lead status for ${lead.businessName}`}
                    value={lead.status}
                    onChange={(e) => handleLeadStatus(lead.id, e.target.value as LeadStatus)}
                    className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-[12px] font-extrabold text-[#1A1A1A]"
                  >
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="demo_done">Demo done</option>
                    <option value="won">Won (Paid)</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SETTINGS */}
      {subTab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="mx-auto max-w-[620px] space-y-4 rounded-2xl border border-[#ECEEF2] bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[17px] font-extrabold text-[#1A1A1A]">Restaurant Settings</h3>
              <p className="text-[12.5px] text-gray-500">
                Changes update the customer menu and UPI QR immediately.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gray-100 px-3 py-1.5 text-[12px] font-extrabold">
              <input
                type="checkbox"
                checked={settingsForm.isOpen}
                onChange={(e) => setSettingsForm({ ...settingsForm, isOpen: e.target.checked })}
                className="h-4 w-4 accent-[#0F9D58]"
              />
              <span className={settingsForm.isOpen ? 'text-[#0F9D58]' : 'text-red-600'}>
                {settingsForm.isOpen ? 'OPEN' : 'CLOSED'}
              </span>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-[12px] font-bold text-gray-600">
              Restaurant name
              <input
                required
                value={settingsForm.name}
                onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
                className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
              />
            </label>
            <label className="block text-[12px] font-bold text-gray-600">
              Prep time badge
              <input
                value={settingsForm.prepTime}
                onChange={(e) => setSettingsForm({ ...settingsForm, prepTime: e.target.value })}
                placeholder="15-20 min"
                className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
              />
            </label>
          </div>

          <label className="block text-[12px] font-bold text-gray-600">
            Tamil subtitle
            <input
              value={settingsForm.tamilSubtitle}
              onChange={(e) => setSettingsForm({ ...settingsForm, tamilSubtitle: e.target.value })}
              className="font-tamil mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
            />
          </label>

          <label className="block text-[12px] font-bold text-gray-600">
            Tagline
            <input
              value={settingsForm.tagline}
              onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
              className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-[12px] font-bold text-gray-600 sm:col-span-2">
              Real UPI ID (VPA)
              <input
                required
                value={settingsForm.upiId}
                onChange={(e) => setSettingsForm({ ...settingsForm, upiId: e.target.value })}
                placeholder="restaurant@okhdfcbank"
                className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] font-semibold focus:border-[#EA580C] focus:outline-none"
              />
            </label>
            <label className="block text-[12px] font-bold text-gray-600">
              GST %
              <input
                type="number"
                min={0}
                max={28}
                step={0.5}
                value={settingsForm.gstPct}
                onChange={(e) => setSettingsForm({ ...settingsForm, gstPct: e.target.value })}
                className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] font-semibold focus:border-[#EA580C] focus:outline-none"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-[12px] font-bold text-gray-600 sm:col-span-2">
              Today&apos;s offer banner text
              <input
                value={settingsForm.offerText}
                onChange={(e) => setSettingsForm({ ...settingsForm, offerText: e.target.value })}
                placeholder="Today's offer: Free filter coffee above ₹299"
                className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
              />
            </label>
            <label className="block text-[12px] font-bold text-gray-600">
              Min order (₹)
              <input
                type="number"
                min={0}
                value={settingsForm.offerMinAmount}
                onChange={(e) => setSettingsForm({ ...settingsForm, offerMinAmount: e.target.value })}
                className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] focus:border-[#EA580C] focus:outline-none"
              />
            </label>
          </div>

          <label className="block text-[12px] font-bold text-gray-600">
            Kitchen / Staff Google emails (comma-separated)
            <textarea
              rows={2}
              value={settingsForm.staffEmailsText}
              onChange={(e) => setSettingsForm({ ...settingsForm, staffEmailsText: e.target.value })}
              placeholder="chef@gmail.com, cashier@gmail.com"
              className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[13.5px] focus:border-[#EA580C] focus:outline-none"
            />
          </label>

          {role !== 'owner' ? (
            <p className="rounded-xl bg-amber-50 px-3.5 py-2 text-[12.5px] font-semibold text-amber-800">
              Only the restaurant owner can save settings.
            </p>
          ) : (
            <button
              type="submit"
              disabled={savingSettings}
              className="w-full rounded-2xl bg-[#0F9D58] py-3.5 text-[15px] font-extrabold text-white shadow-sm hover:bg-[#0B8549] disabled:opacity-50"
            >
              {savingSettings ? 'Saving…' : 'Save Settings'}
            </button>
          )}
        </form>
      )}
    </div>
  );
}
