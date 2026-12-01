import { BRAND, STORE } from '@/shared/config';
import type { PaymentProof, PaymentStart } from '../api/paymentApi';

const SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

interface CheckoutOptions {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  image: string;
  theme: { color: string; backdrop_color: string };
  prefill: { name: string; contact: string };
  handler: (proof: PaymentProof) => void;
  modal: { ondismiss: () => void };
}

declare global {
  interface Window {
    Razorpay?: new (options: CheckoutOptions) => { open: () => void };
  }
}

export class PaymentCancelled extends Error {
  constructor() {
    super('Payment cancelled');
  }
}

/** Load Razorpay's script the first time someone pays online. */
function loadScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error('Could not load the payment window. Check your connection.'));
    };
    document.body.append(script);
  });
}

/** Show Razorpay Checkout. Resolves with proof of payment; rejects if the shopper closes it. */
export async function openRazorpayCheckout(
  start: PaymentStart,
  shopper: { name: string; phone: string }
): Promise<PaymentProof> {
  await loadScript();
  const Razorpay = window.Razorpay;
  if (!Razorpay) throw new Error('The payment window is unavailable.');

  const digits = shopper.phone.replace(/\D/g, '').slice(-10);
  return new Promise((resolve, reject) => {
    new Razorpay({
      key: start.keyId,
      order_id: start.orderId,
      amount: start.amount,
      currency: start.currency,
      name: STORE.name,
      description: BRAND.tagline,
      image: new URL(BRAND.logo, window.location.origin).href,
      theme: { color: BRAND.color, backdrop_color: BRAND.backdrop },
      prefill: { name: shopper.name, contact: digits.length === 10 ? `+91${digits}` : '' },
      handler: resolve,
      modal: { ondismiss: () => reject(new PaymentCancelled()) },
    }).open();
  });
}
