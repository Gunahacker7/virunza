import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BedDouble,
  Check,
  CheckCircle2,
  ChefHat,
  Globe,
  IndianRupee,
  Printer,
  QrCode,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
} from 'lucide-react';
import { formatMoney } from '../../shared/pricing.js';
import { submitSalesLead } from '../lib/api';

interface LandingPageProps {
  onOpenDemo: () => void;
  onOpenHotelDemo: (currency?: string) => void;
}

type RegionKey = 'IN' | 'US' | 'UK' | 'CA' | 'SG' | 'UAE';

const REGION_CONFIG: Record<
  RegionKey,
  {
    label: string;
    currency: string;
    defaultDaily: number;
    defaultBill: number;
    minBill: number;
    maxBill: number;
    stepBill: number;
    starter: { setup: string; price: string };
    growth: { setup: string; price: string; monthlyNum: number };
    annual: { setup: string; price: string; note: string };
    payLabel: string;
  }
> = {
  IN: {
    label: 'India (₹)',
    currency: 'INR',
    defaultDaily: 40,
    defaultBill: 220,
    minBill: 80,
    maxBill: 1000,
    stepBill: 10,
    starter: { setup: '₹999 one-time setup', price: '₹499' },
    growth: { setup: '₹1,999 one-time setup', price: '₹899', monthlyNum: 899 },
    annual: { setup: '₹0 setup fee (save ₹1,999)', price: '₹5,999', note: 'Effective cost ~₹499/month' },
    payLabel: 'Direct UPI',
  },
  US: {
    label: 'US ($)',
    currency: 'USD',
    defaultDaily: 30,
    defaultBill: 35,
    minBill: 12,
    maxBill: 120,
    stepBill: 2,
    starter: { setup: '$99 one-time setup', price: '$39' },
    growth: { setup: '$149 one-time setup', price: '$69', monthlyNum: 69 },
    annual: { setup: '$0 setup fee (save $149)', price: '$499', note: 'Effective cost ~$42/month' },
    payLabel: 'Room Folio / Card',
  },
  UK: {
    label: 'UK (£)',
    currency: 'GBP',
    defaultDaily: 30,
    defaultBill: 28,
    minBill: 10,
    maxBill: 100,
    stepBill: 2,
    starter: { setup: '£79 one-time setup', price: '£29' },
    growth: { setup: '£129 one-time setup', price: '£55', monthlyNum: 55 },
    annual: { setup: '£0 setup fee (save £129)', price: '£399', note: 'Effective cost ~£33/month' },
    payLabel: 'Room Folio / Card',
  },
  CA: {
    label: 'Canada (CA$)',
    currency: 'CAD',
    defaultDaily: 30,
    defaultBill: 45,
    minBill: 15,
    maxBill: 150,
    stepBill: 5,
    starter: { setup: 'CA$129 one-time setup', price: 'CA$49' },
    growth: { setup: 'CA$199 one-time setup', price: 'CA$89', monthlyNum: 89 },
    annual: { setup: 'CA$0 setup fee (save CA$199)', price: 'CA$649', note: 'Effective cost ~CA$54/month' },
    payLabel: 'Room Folio / Card',
  },
  SG: {
    label: 'Singapore (S$)',
    currency: 'SGD',
    defaultDaily: 35,
    defaultBill: 42,
    minBill: 12,
    maxBill: 150,
    stepBill: 2,
    starter: { setup: 'S$129 one-time setup', price: 'S$49' },
    growth: { setup: 'S$189 one-time setup', price: 'S$89', monthlyNum: 89 },
    annual: { setup: 'S$0 setup fee (save S$189)', price: 'S$649', note: 'Effective cost ~S$54/month' },
    payLabel: 'Room Folio / Card',
  },
  UAE: {
    label: 'UAE (AED)',
    currency: 'AED',
    defaultDaily: 35,
    defaultBill: 110,
    minBill: 40,
    maxBill: 400,
    stepBill: 10,
    starter: { setup: 'AED 299 one-time setup', price: 'AED 149' },
    growth: { setup: 'AED 499 one-time setup', price: 'AED 249', monthlyNum: 249 },
    annual: { setup: 'AED 0 setup fee (save AED 499)', price: 'AED 1,799', note: 'Effective cost ~AED 150/month' },
    payLabel: 'Room Folio / Card',
  },
};

function detectInitialRegion(): RegionKey {
  if (typeof window === 'undefined') return 'US';
  const p = new URLSearchParams(window.location.search);
  const raw = (p.get('region') || p.get('currency') || '').toUpperCase();
  const map: Record<string, RegionKey> = {
    IN: 'IN',
    INR: 'IN',
    US: 'US',
    USD: 'US',
    UK: 'UK',
    GB: 'UK',
    GBP: 'UK',
    CA: 'CA',
    CAD: 'CA',
    SG: 'SG',
    SGD: 'SG',
    UAE: 'UAE',
    AE: 'UAE',
    AED: 'UAE',
  };
  return map[raw] || 'US';
}

export function LandingPage({ onOpenDemo, onOpenHotelDemo }: LandingPageProps) {
  const initialRegion = useMemo(detectInitialRegion, []);
  const [region, setRegion] = useState<RegionKey>(initialRegion);
  const cfg = REGION_CONFIG[region];
  const [dailyOrders, setDailyOrders] = useState(cfg.defaultDaily);
  const [avgBill, setAvgBill] = useState(cfg.defaultBill);
  const [leadForm, setLeadForm] = useState({
    contactName: '',
    businessName: '',
    contactInfo: '',
    cityRegion: '',
    plan: `Growth (${REGION_CONFIG[initialRegion].label})`,
    notes: '',
  });
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState('');
  const [leadDone, setLeadDone] = useState(false);

  function choosePlan(planName: string) {
    setLeadForm((prev) => ({ ...prev, plan: `${planName} (${cfg.label})` }));
    setLeadDone(false);
    const el = document.getElementById('setup-form');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }

  async function handleLeadSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLeadError('');
    setLeadSubmitting(true);
    try {
      await submitSalesLead(leadForm);
      setLeadDone(true);
      setLeadForm({
        contactName: '',
        businessName: '',
        contactInfo: '',
        cityRegion: '',
        plan: `Growth (${cfg.label})`,
        notes: '',
      });
    } catch (err) {
      setLeadError(err instanceof Error ? err.message : 'Unable to send inquiry.');
    } finally {
      setLeadSubmitting(false);
    }
  }

  function switchRegion(r: RegionKey) {
    setRegion(r);
    setDailyOrders(REGION_CONFIG[r].defaultDaily);
    setAvgBill(REGION_CONFIG[r].defaultBill);
    setLeadForm((prev) => {
      const tier = prev.plan.split(' (')[0] || 'Growth';
      const validTier = tier === 'Starter' || tier === 'Growth' || tier === 'Annual Saver' ? tier : 'Growth';
      return { ...prev, plan: `${validTier} (${REGION_CONFIG[r].label})` };
    });
  }

  const savings = useMemo(() => {
    const monthlyGmv = dailyOrders * avgBill * 30;
    const aggregatorFee = Math.round(monthlyGmv * 0.22);
    const netSavings = Math.max(0, aggregatorFee - cfg.growth.monthlyNum);
    return { monthlyGmv, aggregatorFee, netSavings };
  }, [dailyOrders, avgBill, cfg.growth.monthlyNum]);

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-[#1A1A1A]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-gray-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="hero-gradient flex h-9 w-9 items-center justify-center rounded-xl text-[18px] font-black tracking-tight text-white shadow-sm">
              V
            </span>
            <div className="leading-none">
              <span className="text-[19px] font-black tracking-[0.06em] text-[#1A1A1A]">VIR<span className="text-[#D94E0F]">UNZA</span></span>
              <span className="block text-[9.5px] font-bold tracking-[0.12em] text-gray-400">SCAN · ORDER · PAY</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenHotelDemo(region === 'IN' ? 'USD' : cfg.currency)}
              className="hidden items-center gap-1.5 rounded-xl border border-gray-200 px-3.5 py-2 text-[13px] font-bold text-[#0F172A] hover:bg-gray-50 sm:inline-flex"
            >
              <BedDouble className="h-4 w-4" />
              <span>Hotel Demo</span>
            </button>
            <button
              type="button"
              onClick={onOpenDemo}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F9D58] px-4 py-2 text-[13px] font-extrabold text-white shadow-sm hover:bg-[#0B8549]"
            >
              <span>Restaurant Demo</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="hero-gradient relative overflow-hidden px-4 py-14 text-white sm:px-6 sm:py-20">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/10" />
        <div className="mx-auto max-w-5xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#5C1A0B]/70 px-4 py-1.5 text-[11.5px] font-extrabold tracking-[0.12em]">
            <Sparkles className="h-3.5 w-3.5 text-[#FACC15]" />
            0% COMMISSION · HOTELS &amp; RESTAURANTS WORLDWIDE
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-[34px] font-extrabold leading-[1.1] tracking-tight sm:text-[50px]">
            Turn every room &amp; table into a fast, queue-free ordering experience
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-[16px] leading-relaxed text-white/90 sm:text-[18px]">
            Guests scan a QR code, browse your digital menu, order straight to your kitchen screen, and pay directly via <strong>{cfg.payLabel}</strong> — with zero app downloads and zero per-order commission.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onOpenHotelDemo(region === 'IN' ? 'USD' : cfg.currency)}
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-[15px] font-extrabold text-[#0F172A] shadow-lg transition hover:bg-[#FFF6D6]"
            >
              <BedDouble className="h-4.5 w-4.5" />
              <span>Try Hotel Room-Service Demo</span>
            </button>
            <button
              type="button"
              onClick={onOpenDemo}
              className="inline-flex items-center gap-2 rounded-2xl border border-white/40 bg-white/15 px-6 py-3.5 text-[15px] font-extrabold text-white backdrop-blur-sm transition hover:bg-white/25"
            >
              <span>Try Restaurant Table 5 Demo</span>
              <ArrowRight className="h-4.5 w-4.5" />
            </button>
          </div>
          <p className="mt-4 text-[12.5px] font-semibold text-white/80">
            Ready in 24 hours · Supports US, UK, Canada, UAE, Singapore &amp; India
          </p>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
        <div className="text-center">
          <h2 className="text-[26px] font-extrabold tracking-tight sm:text-[32px]">
            Built for independent hotels &amp; busy restaurants
          </h2>
          <p className="mt-2 text-[15px] text-[#6B7280]">
            No clunky hardware, no app store installs, no 20–30% commission cuts.
          </p>
        </div>

        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: Smartphone,
              title: 'Zero App Download',
              desc: 'Guests scan with their phone camera and land straight on your menu with Room # or Table # pre-locked.',
            },
            {
              icon: IndianRupee,
              title: 'Local Payments Built In',
              desc: 'Charge to Room Folio or Card on Delivery for global hotels — or zero-fee direct UPI for India.',
            },
            {
              icon: ChefHat,
              title: 'Real-Time Kitchen Board',
              desc: 'Orders appear instantly in Preparing → Ready → Delivered columns with chime alerts.',
            },
            {
              icon: Printer,
              title: 'Printable Room & Table QRs',
              desc: 'Generate branded QR tent cards for 1–24 rooms or tables in one click with print-ready layout.',
            },
            {
              icon: Zap,
              title: 'Instant Menu & Offer Control',
              desc: 'Update pricing, toggle Sold Out, or swap daily promos from any phone in seconds.',
            },
            {
              icon: ShieldCheck,
              title: 'Server-Verified Totals',
              desc: 'Sales Tax / VAT / GST and order totals are recomputed server-side so prices cannot be tampered with.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-2xl border border-[#ECEEF2] bg-white p-5 shadow-sm"
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFF1E4] text-[#C25A14]">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-3.5 text-[16px] font-extrabold text-[#1A1A1A]">{feat.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#6B7280]">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Region Selector + Commission Savings Calculator */}
      <section className="mx-auto max-w-5xl px-4 pb-14 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-center gap-2">
          <Globe className="h-4 w-4 text-gray-500" />
          <span className="mr-1 text-[13px] font-bold text-gray-600">Pricing Region:</span>
          {(['US', 'UK', 'CA', 'SG', 'UAE', 'IN'] as RegionKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => switchRegion(key)}
              className={`rounded-full px-4 py-1.5 text-[13px] font-extrabold transition ${
                region === key
                  ? 'bg-[#0F172A] text-white shadow-sm'
                  : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              {REGION_CONFIG[key].label}
            </button>
          ))}
        </div>

        <div className="rounded-3xl border border-[#F2994A]/40 bg-[#FFF8EC] p-6 shadow-sm sm:p-8">
          <div className="grid items-center gap-8 md:grid-cols-2">
            <div>
              <span className="rounded-full bg-[#FACC15] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#1F1600]">
                Savings Calculator
              </span>
              <h2 className="mt-3 text-[24px] font-extrabold tracking-tight sm:text-[28px]">
                See how much commission you keep every month
              </h2>
              <p className="mt-1.5 text-[14px] text-[#5C3A06]/80">
                Compare typical 22% platform commissions against a flat {cfg.growth.price}/mo Growth plan.
              </p>

              <div className="mt-5 space-y-4">
                <label className="block text-[13px] font-bold text-[#1A1A1A]">
                  <div className="flex justify-between">
                    <span>Direct orders per day</span>
                    <span className="text-[#C25A14]">{dailyOrders} orders</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={200}
                    step={5}
                    value={dailyOrders}
                    onChange={(e) => setDailyOrders(Number(e.target.value))}
                    className="mt-2 w-full accent-[#D94E0F]"
                  />
                </label>

                <label className="block text-[13px] font-bold text-[#1A1A1A]">
                  <div className="flex justify-between">
                    <span>Average bill value</span>
                    <span className="text-[#C25A14]">{formatMoney(avgBill, cfg.currency)}</span>
                  </div>
                  <input
                    type="range"
                    min={cfg.minBill}
                    max={cfg.maxBill}
                    step={cfg.stepBill}
                    value={avgBill}
                    onChange={(e) => setAvgBill(Number(e.target.value))}
                    className="mt-2 w-full accent-[#D94E0F]"
                  />
                </label>
              </div>
            </div>

            <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-amber-200">
              <p className="text-[12px] font-bold uppercase tracking-wider text-gray-500">
                Estimated Monthly Sales
              </p>
              <p className="mt-1 text-[22px] font-extrabold text-[#1A1A1A]">
                {formatMoney(savings.monthlyGmv, cfg.currency)}
              </p>
              <div className="my-4 h-px bg-gray-100" />
              <p className="text-[12.5px] font-bold text-[#D93848]">
                Typical 22% app commission: {formatMoney(savings.aggregatorFee, cfg.currency)}/mo
              </p>
              <p className="mt-3 text-[12px] font-bold uppercase tracking-wider text-[#0F9D58]">
                Extra Profit Kept With Virunza
              </p>
              <p className="mt-1 text-[34px] font-extrabold tracking-tight text-[#0F9D58]">
                {formatMoney(savings.netSavings, cfg.currency)}
                <span className="text-[15px] font-bold text-gray-500">/mo</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
        <div className="text-center">
          <h2 className="text-[28px] font-extrabold tracking-tight sm:text-[34px]">
            Simple, transparent pricing ({cfg.label})
          </h2>
          <p className="mt-2 text-[15px] text-[#6B7280]">
            Flat monthly pricing. Zero per-order cut. Cancel anytime.
          </p>
        </div>

        <div className="mt-9 grid gap-5 md:grid-cols-3">
          {[
            {
              name: 'Starter',
              setup: cfg.starter.setup,
              price: cfg.starter.price,
              period: '/month',
              highlight: false,
              features: [
                'Up to 30 menu items & categories',
                'Up to 15 printable Room/Table QR cards',
                `${cfg.payLabel} checkout`,
                'Live guest order status tracker',
                'Veg filter & instant search',
              ],
            },
            {
              name: 'Growth',
              setup: cfg.growth.setup,
              price: cfg.growth.price,
              period: '/month',
              highlight: true,
              badge: 'MOST POPULAR',
              features: [
                'Unlimited menu items & categories',
                'Up to 60 Room/Table QR cards',
                'Real-time Kitchen Live Board + alerts',
                'Offer banners & regional tax controls',
                'Up to 3 staff Google logins',
                'Priority setup & support',
              ],
            },
            {
              name: 'Annual Saver',
              setup: cfg.annual.setup,
              price: cfg.annual.price,
              period: '/year',
              highlight: false,
              features: [
                'Everything in Growth for 12 months',
                'Free onboarding & menu digitization',
                cfg.annual.note,
                'Quarterly menu refreshes included',
                'First priority on payment upgrades',
              ],
            },
          ].map((plan) => (
            <div
              key={plan.name}
              className={`relative flex flex-col rounded-3xl p-6 shadow-sm ${
                plan.highlight
                  ? 'border-2 border-[#0F9D58] bg-white shadow-[0_12px_32px_rgba(15,157,88,0.14)]'
                  : 'border border-[#ECEEF2] bg-white'
              }`}
            >
              {plan.badge && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[#0F9D58] px-3.5 py-1 text-[10.5px] font-extrabold tracking-wider text-white">
                  {plan.badge}
                </span>
              )}
              <h3 className="text-[19px] font-extrabold text-[#1A1A1A]">{plan.name}</h3>
              <p className="mt-0.5 text-[12.5px] font-semibold text-[#C25A14]">{plan.setup}</p>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="text-[34px] font-extrabold tracking-tight text-[#1A1A1A]">
                  {plan.price}
                </span>
                <span className="text-[14px] font-semibold text-gray-500">{plan.period}</span>
              </div>

              <ul className="mt-5 flex-1 space-y-2.5 text-[13.5px] text-gray-700">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0F9D58]" strokeWidth={2.6} />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => choosePlan(plan.name)}
                className={`mt-6 w-full rounded-2xl py-3 text-[14.5px] font-extrabold transition ${
                  plan.highlight
                    ? 'bg-[#0F9D58] text-white hover:bg-[#0B8549]'
                    : 'border-[1.5px] border-[#0F9D58] bg-white text-[#0F9D58] hover:bg-[#ECFDF5]'
                }`}
              >
                Request {plan.name} Setup
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Setup Request / Lead Capture Form */}
      <section id="setup-form" className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
        <div className="rounded-3xl border border-[#ECEEF2] bg-white p-6 shadow-sm sm:p-8">
          <div className="text-center">
            <span className="rounded-full bg-[#ECFDF5] px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#0F9D58]">
              Go Live in 24 Hours
            </span>
            <h2 className="mt-3 text-[24px] font-extrabold tracking-tight sm:text-[28px]">
              Request your branded QR menu setup
            </h2>
            <p className="mt-1.5 text-[14px] text-[#6B7280]">
              Leave your details below — we&apos;ll send back a custom preview branded with your hotel or restaurant menu.
            </p>
          </div>

          {leadDone ? (
            <div className="mt-6 rounded-2xl bg-[#ECFDF5] p-6 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#0F9D58]" />
              <h3 className="mt-2 text-[18px] font-extrabold text-[#065F46]">Request received!</h3>
              <p className="mt-1 text-[13.5px] text-[#047857]">
                We&apos;ll reach out shortly with your personalized demo link and onboarding checklist.
              </p>
              <button
                type="button"
                onClick={() => setLeadDone(false)}
                className="mt-4 rounded-xl bg-white px-4 py-2 text-[13px] font-bold text-[#0F9D58] shadow-sm"
              >
                Submit another request
              </button>
            </div>
          ) : (
            <form onSubmit={handleLeadSubmit} className="mt-6 grid gap-3.5 sm:grid-cols-2">
              <label className="block text-[12.5px] font-bold text-gray-700">
                Your name *
                <input
                  required
                  maxLength={80}
                  value={leadForm.contactName}
                  onChange={(e) => setLeadForm({ ...leadForm, contactName: e.target.value })}
                  placeholder="Alex / Karthik"
                  className="mt-1 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-[14px] focus:border-[#0F9D58] focus:outline-none"
                />
              </label>

              <label className="block text-[12.5px] font-bold text-gray-700">
                Hotel / Restaurant name *
                <input
                  required
                  maxLength={100}
                  value={leadForm.businessName}
                  onChange={(e) => setLeadForm({ ...leadForm, businessName: e.target.value })}
                  placeholder="Harborview Boutique Hotel"
                  className="mt-1 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-[14px] focus:border-[#0F9D58] focus:outline-none"
                />
              </label>

              <label className="block text-[12.5px] font-bold text-gray-700">
                WhatsApp / Phone or Email *
                <input
                  required
                  maxLength={160}
                  value={leadForm.contactInfo}
                  onChange={(e) => setLeadForm({ ...leadForm, contactInfo: e.target.value })}
                  placeholder="+1 555-0123 or gm@hotel.com"
                  className="mt-1 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-[14px] focus:border-[#0F9D58] focus:outline-none"
                />
              </label>

              <label className="block text-[12.5px] font-bold text-gray-700">
                City / Country
                <input
                  maxLength={80}
                  value={leadForm.cityRegion}
                  onChange={(e) => setLeadForm({ ...leadForm, cityRegion: e.target.value })}
                  placeholder="Austin, US / Chennai, IN"
                  className="mt-1 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-[14px] focus:border-[#0F9D58] focus:outline-none"
                />
              </label>

              <label className="block text-[12.5px] font-bold text-gray-700 sm:col-span-2">
                Selected plan
                <select
                  value={leadForm.plan}
                  onChange={(e) => setLeadForm({ ...leadForm, plan: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-[14px] font-semibold focus:border-[#0F9D58] focus:outline-none"
                >
                  <option value={`Starter (${cfg.label})`}>Starter — {cfg.starter.price}/mo</option>
                  <option value={`Growth (${cfg.label})`}>Growth — {cfg.growth.price}/mo (Most Popular)</option>
                  <option value={`Annual Saver (${cfg.label})`}>Annual Saver — {cfg.annual.price}/yr</option>
                </select>
              </label>

              <label className="block text-[12.5px] font-bold text-gray-700 sm:col-span-2">
                Number of rooms / tables &amp; notes (optional)
                <input
                  maxLength={300}
                  value={leadForm.notes}
                  onChange={(e) => setLeadForm({ ...leadForm, notes: e.target.value })}
                  placeholder="e.g. 18 rooms + cafe dining, want bilingual menu"
                  className="mt-1 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-[14px] focus:border-[#0F9D58] focus:outline-none"
                />
              </label>

              {leadError && (
                <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[12.5px] font-semibold text-red-700 sm:col-span-2">
                  {leadError}
                </p>
              )}

              <button
                type="submit"
                disabled={leadSubmitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0F9D58] py-3.5 text-[15px] font-extrabold text-white shadow-sm transition hover:bg-[#0B8549] disabled:opacity-60 sm:col-span-2"
              >
                <Send className="h-4 w-4" />
                <span>{leadSubmitting ? 'Sending request...' : 'Request Free Custom Demo'}</span>
              </button>
            </form>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 border-t border-gray-100 pt-5 text-[13px] font-bold">
            <a
              href="https://wa.me/919884776652?text=Hi%20Gunasekar%2C%20I%20want%20to%20set%20up%20Virunza%20QR%20ordering%20for%20my%20business."
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366]/15 px-4 py-2 text-[#128C7E] hover:bg-[#25D366]/25"
            >
              WhatsApp: +91 9884776652
            </a>
            <a
              href="tel:+919884776652"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gray-100 px-4 py-2 text-gray-800 hover:bg-gray-200"
            >
              Call: +91 9884776652
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-gray-200 bg-white px-4 py-6 text-center text-[12.5px] text-gray-500">
        Virunza · Built by Gunasekar E · Chennai, India · Zero commission for hotels &amp; restaurants
      </footer>
    </div>
  );
}
