/** The only code that talks to Razorpay. https://razorpay.com/docs/api/ */
import crypto from 'node:crypto';
import { razorpay } from '../../config/env.js';
import { HttpError } from '../../shared/errors.js';

const API = 'https://api.razorpay.com/v1';
const TIMEOUT_MS = 15_000;

export const isEnabled = () => Boolean(razorpay().keyId && razorpay().keySecret);

async function call(path, body, headers = {}) {
  const { keyId, keySecret } = razorpay();
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
        'Content-Type': 'application/json',
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(502, 'Could not reach the payment gateway. Please try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('Razorpay error', res.status, data?.error?.code, data?.error?.description);
    throw new HttpError(502, 'The payment gateway rejected the request.');
  }
  return data;
}

/** Amounts are in paise. */
export const createOrder = ({ amount, receipt }) => call('/orders', { amount, currency: 'INR', receipt });

export const fetchPayment = (paymentId) => call(`/payments/${encodeURIComponent(paymentId)}`);

export const capturePayment = (paymentId, amount) =>
  call(`/payments/${encodeURIComponent(paymentId)}/capture`, { amount, currency: 'INR' });

/**
 * Refund the whole payment. The idempotency key makes a repeated request return the
 * first refund instead of making another.
 */
export const refundPayment = (paymentId, idempotencyKey) =>
  call(`/payments/${encodeURIComponent(paymentId)}/refund`, { speed: 'normal' }, { 'X-Refund-Idempotency': idempotencyKey });

function matches(payload, signature, secret) {
  if (!secret) return false;
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(payload).digest('hex'));
  const given = Buffer.from(String(signature || ''));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

export const isCheckoutSignatureValid = (orderId, paymentId, signature) =>
  matches(`${orderId}|${paymentId}`, signature, razorpay().keySecret);

export const isWebhookSignatureValid = (rawBody, signature) =>
  matches(rawBody, signature, razorpay().webhookSecret);
