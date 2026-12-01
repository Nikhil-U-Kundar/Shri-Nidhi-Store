/** Store identity and commercial rules shared across the storefront and admin console. */
export const STORE = {
  name: 'Sri Nidhi Store',
  legalName: 'SRI NIDHI STORE & GENERAL STORE',
  phoneDisplay: '8970128830',
  phoneTel: '+918970128830',
  address: 'Belapu, industrial Area, Belapu - 574116',
  /** Opening hours, shown in the header and footer. */
  hours: '5:30 AM – 11:00 PM',
  pincode: '574116',
  /** Short address printed on bills and receipts. */
  billAddress: 'Belapu, industrial Area',
} as const;

/** The store's look, for places that cannot use our stylesheet (the payment window). */
export const BRAND = {
  tagline: 'General Store · Best Mandi Prices',
  /** The brand blue (emerald-700 in app/styles/index.css). */
  color: '#0a5cd8',
  /** Navy (stone-950) at 70%, the same dimming as our dialogs. */
  backdrop: 'rgba(7, 18, 51, 0.7)',
  logo: '/images/store-logo.png',
} as const;

export const DELIVERY = {
  freeThreshold: 499,
  fee: 40,
} as const;

/** Stock at or below this count is flagged as low. */
export const LOW_STOCK_THRESHOLD = 5;
