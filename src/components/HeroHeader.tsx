import type { RestaurantSettings } from '../types';

interface HeroHeaderProps {
  restaurant: RestaurantSettings;
  table: string;
}

export function HeroHeader({ restaurant, table }: HeroHeaderProps) {
  return (
    <header className="hero-gradient no-print relative w-full overflow-hidden px-4 pb-5 pt-[max(1rem,env(safe-area-inset-top))] text-white shadow-sm sm:px-5 sm:pt-5">
      {/* Subtle decorative warm circle accent in top-right */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-10 h-36 w-36 rounded-full bg-[#680A08]/25"
      />

      <div className="relative z-10 mx-auto max-w-[540px]">
        {/* Top Row: Plate emblem | SCAN · ORDER · PAY | OPEN badge */}
        <div className="flex items-center justify-between gap-2">
          {/* Minimalist plate with fork & knife SVG matching reference */}
          <svg
            width="48"
            height="34"
            viewBox="0 0 64 44"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0 drop-shadow-sm"
          >
            {/* Fork */}
            <path
              d="M10 6V16M13 6V16M16 6V16M10 15C10 17.5 11.5 19.5 13 20V38"
              stroke="#E5E7EB"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            {/* Plate outer */}
            <circle cx="32" cy="22" r="16" fill="#FFFFFF" />
            <circle cx="32" cy="22" r="12" fill="#F3F4F6" stroke="#E5E7EB" strokeWidth="1.2" />
            <circle cx="32" cy="22" r="9" fill="#FFFFFF" />
            {/* Knife */}
            <path
              d="M52 38V19C52 12.5 54 7 55.5 6V20.5H52"
              fill="#E5E7EB"
              stroke="#E5E7EB"
              strokeWidth="1.6"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>

          <span className="rounded-full bg-[#5C1A0B]/70 px-3.5 py-1 text-[11px] font-extrabold tracking-[0.14em] text-white backdrop-blur-sm">
            SCAN · ORDER · PAY
          </span>

          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/25 px-3 py-1 text-[11px] font-extrabold tracking-wide text-white backdrop-blur-sm">
            <span
              className={`h-2 w-2 rounded-full ${
                restaurant.isOpen ? 'bg-[#22C55E] shadow-[0_0_6px_#22C55E]' : 'bg-[#FCA5A5]'
              }`}
            />
            {restaurant.isOpen ? 'OPEN' : 'CLOSED'}
          </span>
        </div>

        {/* Title & Tamil Subtitle */}
        <div className="mt-2.5">
          <h1 className="text-[32px] font-extrabold leading-[1.08] tracking-tight text-white sm:text-[36px]">
            {restaurant.name}
          </h1>
          {restaurant.tamilSubtitle && (
            <p className="font-tamil mt-1 text-[15px] font-medium leading-snug text-white/95">
              {restaurant.tamilSubtitle}
            </p>
          )}
          {restaurant.tagline && (
            <p className="mt-0.5 text-[13.5px] font-normal text-white/90">{restaurant.tagline}</p>
          )}
        </div>

        {/* Meta Pills Row */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[12.5px] font-bold text-[#1A1A1A] shadow-sm">
            <span className="text-[#1A1A1A]">★</span>
            <span>{Number(restaurant.rating || 4.8).toFixed(1)}</span>
            <span className="font-semibold text-[#52525B]">({restaurant.ratingCount || '2.4k'})</span>
          </span>
          <span className="inline-flex items-center rounded-full bg-white/22 px-3 py-1 text-[12.5px] font-semibold text-white backdrop-blur-sm">
            {restaurant.prepTime || '15-20 min'}
          </span>
          <span className="inline-flex items-center rounded-full bg-white/22 px-3 py-1 text-[12.5px] font-semibold text-white backdrop-blur-sm">
            {table ? `Table ${table}` : 'Takeaway'}
          </span>
        </div>

        {/* Today's Offer Strip */}
        {restaurant.offerText && (
          <div className="mt-3.5 rounded-xl bg-[#FFF6D6] px-3.5 py-2.5 text-[13px] font-bold text-[#2D1A06] shadow-sm">
            {restaurant.offerText}
          </div>
        )}
      </div>
    </header>
  );
}
