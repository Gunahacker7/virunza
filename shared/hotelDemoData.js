export const HOTEL_DEMO_PROFILE = {
  name: 'Harborview Hotel',
  subtitle: 'In-Room Dining & Lounge',
  tagline: 'Freshly prepared & delivered to your room or table.',
  prepTime: '20-25 min',
  rating: 4.9,
  ratingCount: '1.8k',
  offerText: 'Complimentary artisanal coffee with breakfast orders above $25',
  offerMinUsd: 25,
};

/**
 * Base prices are authored in USD; server/UI converts cleanly using rounded
 * display rates for the interactive regional demo switcher.
 */
export const DEMO_FX_RATES = {
  USD: 1,
  GBP: 0.79,
  CAD: 1.36,
  AED: 3.67,
  SGD: 1.34,
  EUR: 0.92,
};

export function convertUsdPrice(usdPrice, currency = 'USD') {
  const code = String(currency || 'USD').toUpperCase();
  const rate = DEMO_FX_RATES[code] ?? 1;
  const raw = Number(usdPrice || 0) * rate;
  if (code === 'AED') return Math.round(raw);
  return Math.round(raw * 2) / 2;
}

export const HOTEL_MENU_ITEMS = [
  {
    id: 'hotel-avocado-toast',
    name: 'Sourdough Avocado Toast',
    desc: 'Poached eggs, whipped feta, chili flakes, microgreens',
    cat: 'Breakfast',
    type: 'egg',
    usdPrice: 14,
    rating: 4.9,
    bestseller: true,
    emoji: '🥑',
    accent: '#ECFDF5',
  },
  {
    id: 'hotel-club-sandwich',
    name: 'Classic Hotel Club Sandwich',
    desc: 'Roasted chicken, crisp bacon, lettuce, tomato, truffle fries',
    cat: 'All-Day',
    type: 'nonveg',
    usdPrice: 18,
    rating: 4.8,
    bestseller: true,
    emoji: '🥪',
    accent: '#FFF7ED',
  },
  {
    id: 'hotel-truffle-pasta',
    name: 'Wild Mushroom Truffle Tagliatelle',
    desc: 'Creamy parmesan emulsion, roasted garlic, thyme',
    cat: 'Mains',
    type: 'veg',
    usdPrice: 22,
    rating: 4.9,
    bestseller: true,
    emoji: '🍝',
    accent: '#FEF3C7',
  },
  {
    id: 'hotel-grilled-salmon',
    name: 'Pan-Seared Atlantic Salmon',
    desc: 'Lemon herb butter, charred asparagus, crushed potatoes',
    cat: 'Mains',
    type: 'nonveg',
    usdPrice: 28,
    rating: 4.9,
    bestseller: false,
    emoji: '🐟',
    accent: '#FEE2E2',
  },
  {
    id: 'hotel-caesar-salad',
    name: 'Crisp Romaine Caesar Salad',
    desc: 'Parmesan crisps, sourdough croutons, house dressing',
    cat: 'All-Day',
    type: 'veg',
    usdPrice: 13,
    rating: 4.7,
    bestseller: false,
    emoji: '🥗',
    accent: '#F0FDF4',
  },
  {
    id: 'hotel-butter-chicken',
    name: 'Signature Butter Chicken Bowl',
    desc: 'Basmati rice, warm garlic naan, cooling mint raita',
    cat: 'Mains',
    type: 'nonveg',
    usdPrice: 21,
    rating: 4.8,
    bestseller: true,
    emoji: '🍛',
    accent: '#FFF1E4',
  },
  {
    id: 'hotel-margherita',
    name: 'Wood-Fired Margherita Flatbread',
    desc: 'San Marzano tomato, fior di latte, fresh basil',
    cat: 'All-Day',
    type: 'veg',
    usdPrice: 16,
    rating: 4.8,
    bestseller: false,
    emoji: '🍕',
    accent: '#FEEAE5',
  },
  {
    id: 'hotel-flat-white',
    name: 'Artisanal Flat White',
    desc: 'Double espresso, silky steamed oat or whole milk',
    cat: 'Drinks',
    type: 'veg',
    usdPrice: 6,
    rating: 4.9,
    bestseller: false,
    emoji: '☕',
    accent: '#F7EFE6',
  },
  {
    id: 'hotel-tiramisu',
    name: 'Espresso Tiramisu',
    desc: 'Whipped mascarpone, ladyfingers, dark cocoa',
    cat: 'Desserts',
    type: 'egg',
    usdPrice: 11,
    rating: 4.9,
    bestseller: false,
    emoji: '🍰',
    accent: '#FDF0E8',
  },
];
