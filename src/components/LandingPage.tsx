import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChefHat,
  IndianRupee,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
} from 'lucide-react';
import { formatInr } from '../../shared/pricing.js';

interface LandingPageProps {
  onOpenDemo: () => void;
}

export function LandingPage({ onOpenDemo }: LandingPageProps) {
  const [dailyOrders, setDailyOrders] = useState(40);
  const [avgBill, setAvgBill] = useState(220);

  const savings = useMemo(() => {
    const monthlyGmv = dailyOrders * avgBill * 30;
    const aggregatorFee = Math.round(monthlyGmv * 0.22); // typical ~22% commission
    const netSavings = Math.max(0, aggregatorFee - 899);
    return { monthlyGmv, aggregatorFee, netSavings };
  }, [dailyOrders, avgBill]);

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-[#1A1A1A]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-gray-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="hero-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm">
              <QrCode className="h-5 w-5" />
            </span>
            <span className="text-[17px] font-extrabold tracking-tight">Menu QR Pay</span>
          </div>
          <div className="flex items-center gap-2.5">
            <a
              href="#pricing"
              className="hidden rounded-xl px-3.5 py-2 text-[13.5px] font-bold text-gray-700 hover:bg-gray-100 sm:inline-block"
            >
              Pricing
            </a>
            <button
              type="button"
              onClick={onOpenDemo}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F9D58] px-4 py-2 text-[13.5px] font-extrabold text-white shadow-sm hover:bg-[#0B8549]"
            >
              <span>Live Demo</span>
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
            0% COMMISSION · DIRECT UPI SETTLEMENT
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-[34px] font-extrabold leading-[1.1] tracking-tight sm:text-[50px]">
            Turn every table into a fast, queue-free ordering counter
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-[16px] leading-relaxed text-white/90 sm:text-[18px]">
            Customers scan your table QR, browse your bilingual menu, pay straight into your bank UPI, and track live order status — with zero app downloads and zero commission per order.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenDemo}
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-[15px] font-extrabold text-[#1A1A1A] shadow-lg transition hover:bg-[#FFF6D6]"
            >
              <span>Try Table 5 Live Demo</span>
              <ArrowRight className="h-4.5 w-4.5" />
            </button>
            <a
              href="#pricing"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/40 bg-white/15 px-6 py-3.5 text-[15px] font-extrabold text-white backdrop-blur-sm transition hover:bg-white/25"
            >
              <span>View Plans</span>
            </a>
          </div>
          <p className="mt-4 text-[12.5px] font-semibold text-white/80">
            Ready in 24 hours · Ideal for messes, tiffin centres, biryani shops, cafes &amp; bakeries
          </p>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
        <div className="text-center">
          <h2 className="text-[26px] font-extrabold tracking-tight sm:text-[32px]">
            Everything a busy restaurant needs
          </h2>
          <p className="mt-2 text-[15px] text-[#6B7280]">
            Built specifically for fast Indian dine-in and takeaway workflows.
          </p>
        </div>

        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: Smartphone,
              title: 'Zero App Download',
              desc: 'Works instantly with any phone camera. Guests land directly on your menu with their table number locked in.',
            },
            {
              icon: IndianRupee,
              title: 'Direct UPI Payment',
              desc: 'Pre-filled dynamic UPI QR and one-tap GPay / PhonePe / Paytm button. Money lands straight in your bank.',
            },
            {
              icon: ChefHat,
              title: 'Live Kitchen Board',
              desc: 'Real-time order columns (Verify UPI → Preparing → Ready) with sound alerts on any phone or tablet.',
            },
            {
              icon: Printer,
              title: 'Batch Table QR Cards',
              desc: 'Print branded table cards for Tables 1–24 in one click with zero designer fees.',
            },
            {
              icon: Zap,
              title: 'Instant Menu & Offer Control',
              desc: 'Change prices, toggle Sold Out, or launch today’s offer banner in seconds from your phone.',
            },
            {
              icon: ShieldCheck,
              title: 'Server-Verified Billing',
              desc: 'GST and order totals are locked server-side so customers can never tamper with dish prices.',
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

      {/* Commission Savings Calculator */}
      <section className="mx-auto max-w-5xl px-4 pb-14 sm:px-6">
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
                Compare typical 22% platform commissions against a flat ₹899/mo Growth plan.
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
                    <span className="text-[#C25A14]">{formatInr(avgBill)}</span>
                  </div>
                  <input
                    type="range"
                    min={80}
                    max={1000}
                    step={10}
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
                {formatInr(savings.monthlyGmv)}
              </p>
              <div className="my-4 h-px bg-gray-100" />
              <p className="text-[12.5px] font-bold text-[#D93848]">
                Typical 22% app commission: {formatInr(savings.aggregatorFee)}/mo
              </p>
              <p className="mt-3 text-[12px] font-bold uppercase tracking-wider text-[#0F9D58]">
                Extra Profit Kept With Menu QR Pay
              </p>
              <p className="mt-1 text-[36px] font-extrabold tracking-tight text-[#0F9D58]">
                {formatInr(savings.netSavings)}
                <span className="text-[16px] font-bold text-gray-500">/mo</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
        <div className="text-center">
          <h2 className="text-[28px] font-extrabold tracking-tight sm:text-[34px]">
            Simple, honest pricing
          </h2>
          <p className="mt-2 text-[15px] text-[#6B7280]">
            No hidden fees. No per-order cut. Cancel anytime.
          </p>
        </div>

        <div className="mt-9 grid gap-5 md:grid-cols-3">
          {[
            {
              name: 'Starter',
              setup: '₹999 one-time setup',
              price: '₹499',
              period: '/month',
              highlight: false,
              features: [
                'Up to 30 menu items (English + Tamil)',
                'Up to 10 printable Table QR cards',
                'Direct UPI QR + intent checkout',
                'Live order status tracker',
                'Veg-only filter & search',
              ],
            },
            {
              name: 'Growth',
              setup: '₹1,999 one-time setup',
              price: '₹899',
              period: '/month',
              highlight: true,
              badge: 'MOST POPULAR',
              features: [
                'Unlimited menu items & categories',
                'Up to 40 Table QR cards (batch print)',
                'Real-time Kitchen Live Board + alerts',
                'Today’s offer banner & GST controls',
                'Up to 3 staff Google logins',
                'Priority WhatsApp support',
              ],
            },
            {
              name: 'Annual Saver',
              setup: '₹0 setup fee (save ₹1,999)',
              price: '₹5,999',
              period: '/year',
              highlight: false,
              features: [
                'Everything in Growth for 12 months',
                'Free onboarding & menu digitization',
                'Effective cost ~₹499/month',
                'Quarterly menu refreshes included',
                'First priority on v3 upgrades',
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
                <span className="text-[36px] font-extrabold tracking-tight text-[#1A1A1A]">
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
                onClick={onOpenDemo}
                className={`mt-6 w-full rounded-2xl py-3 text-[14.5px] font-extrabold transition ${
                  plan.highlight
                    ? 'bg-[#0F9D58] text-white hover:bg-[#0B8549]'
                    : 'border-[1.5px] border-[#0F9D58] bg-white text-[#0F9D58] hover:bg-[#ECFDF5]'
                }`}
              >
                Try Live Demo &amp; Get Started
              </button>
            </div>
          ))}
        </div>
        <p className="mt-5 text-center text-[12.5px] text-gray-500">
          Optional add-on: Printed &amp; laminated Table QR tent cards from ₹99/table.
        </p>
      </section>

      <footer className="border-t border-gray-200 bg-white px-4 py-6 text-center text-[12.5px] text-gray-500">
        Menu QR Pay · Scan → Order → Direct UPI Pay · Zero commission per order
      </footer>
    </div>
  );
}
