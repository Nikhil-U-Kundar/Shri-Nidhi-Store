import crypto from 'node:crypto';
import * as gateway from './razorpay.gateway.js';
import * as intents from './payments.repository.js';
import * as orders from '../orders/orders.service.js';
import * as users from '../users/users.repository.js';
import { razorpay } from '../../config/env.js';
import { withTransaction } from '../../db/pool.js';
import { HttpError } from '../../shared/errors.js';

const PAID_EVENTS = ['payment.authorized', 'payment.captured', 'order.paid'];

export const config = () => ({
  enabled: gateway.isEnabled(),
  keyId: gateway.isEnabled() ? razorpay().keyId : '',
});

function requireGateway() {
  if (!gateway.isEnabled()) throw new HttpError(503, 'Online payment is not available yet');
}

/** Price the basket, open a Razorpay order for that amount and remember what it pays for. */
export async function start(body = {}, user) {
  requireGateway();
  if (!orders.isOnlineMethod(body.paymentMethod)) throw new HttpError(400, 'Choose an online payment method');

  const { total } = await orders.quoteOrder(body, user);
  const amount = Math.round(total * 100);
  const created = await gateway.createOrder({ amount, receipt: crypto.randomUUID() });
  await intents.insert({ gatewayOrderId: created.id, userId: user.id, amountPaise: amount, request: body });

  return { keyId: razorpay().keyId, orderId: created.id, amount, currency: 'INR' };
}

/** Ask Razorpay what really happened; capture the money if it is only authorized. */
async function confirmPayment(gatewayOrderId, paymentId, amount) {
  let payment = await gateway.fetchPayment(paymentId);
  if (payment.order_id !== gatewayOrderId || payment.amount !== amount || payment.currency !== 'INR') {
    throw new HttpError(400, 'Payment does not match this order');
  }
  if (payment.status === 'authorized') {
    try {
      payment = await gateway.capturePayment(paymentId, amount);
    } catch (err) {
      // The webhook or auto-capture may have got there first.
      payment = await gateway.fetchPayment(paymentId);
      if (payment.status !== 'captured') throw err;
    }
  }
  if (payment.status !== 'captured') throw new HttpError(402, 'Payment has not completed');
}

/**
 * Turn a paid intent into a store order, exactly once. If the order can no longer be made
 * (sold out, slot gone, price changed) it is flagged for the owner to refund.
 */
async function settle(intent, paymentId) {
  const gatewayOrderId = intent.gateway_order_id;
  await confirmPayment(gatewayOrderId, paymentId, intent.amount_paise);
  const user = await users.findById(intent.user_id);

  let orderId;
  try {
    orderId = await withTransaction(async (tx) => {
      const locked = await intents.lock(gatewayOrderId, tx.query);
      if (locked.status === 'placed') return locked.order_id;
      // Flagged or refunded: never turn it into an order afterwards.
      if (locked.status !== 'created') throw new HttpError(409, locked.failure_reason);
      if (!user) throw new HttpError(409, 'The account no longer exists');

      const order = await orders.writePaidOrder(tx.query, locked.request, user, locked.amount_paise / 100);
      await intents.markPlaced(gatewayOrderId, paymentId, order.id, tx.query);
      return order.id;
    });
  } catch (err) {
    if (!(err instanceof HttpError)) throw err; // database trouble: leave it to be retried
    await intents.markUnfulfilled(gatewayOrderId, paymentId, err.message);
    console.error(`Paid but not ordered: ${gatewayOrderId} ${paymentId}: ${err.message}`);
    throw new HttpError(409, `Payment received, but the order could not be placed: ${err.message}. The store will refund you.`);
  }
  return orders.orderById(orderId);
}

/** Called by the browser after Razorpay Checkout succeeds. */
export async function verify(body = {}, user) {
  requireGateway();
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = body;
  if (!gateway.isCheckoutSignatureValid(orderId, paymentId, signature)) {
    throw new HttpError(400, 'Payment signature is invalid');
  }
  const intent = await intents.find(orderId);
  if (!intent || intent.user_id !== user.id) throw new HttpError(404, 'Payment not found');
  return settle(intent, paymentId);
}

/** Razorpay's server-to-server notice. Covers shoppers who close the tab after paying. */
export async function webhook(rawBody, signature, event = {}) {
  requireGateway();
  if (!rawBody || !gateway.isWebhookSignatureValid(rawBody, signature)) {
    throw new HttpError(400, 'Invalid webhook signature');
  }
  if (!PAID_EVENTS.includes(event.event)) return;

  const payment = event.payload?.payment?.entity;
  const intent = payment?.order_id ? await intents.find(payment.order_id) : null;
  if (!intent || intent.status !== 'created') return;
  try {
    await settle(intent, payment.id);
  } catch (err) {
    // A flagged order is handled; anything else must fail so Razorpay sends it again.
    if (err.status !== 409) throw err;
  }
}

/** The owner sends the money back for a payment that never became an order. */
export async function refund(gatewayOrderId) {
  requireGateway();
  const intent = await intents.find(gatewayOrderId);
  if (!intent) throw new HttpError(404, 'Payment not found');
  if (intent.status === 'refunded') throw new HttpError(409, 'This payment is already refunded');
  if (intent.status !== 'unfulfilled') throw new HttpError(409, 'Only a payment without an order can be refunded');

  const payment = await gateway.fetchPayment(intent.gateway_payment_id);
  if (payment.order_id !== gatewayOrderId) throw new HttpError(409, 'Payment does not match this order');

  // Already refunded from the Razorpay dashboard: just record it.
  if (payment.amount_refunded >= payment.amount) {
    await intents.markRefunded(gatewayOrderId, null);
    return { status: 'processed' };
  }
  if (payment.status !== 'captured') {
    throw new HttpError(409, `This payment cannot be refunded while it is "${payment.status}"`);
  }

  const result = await gateway.refundPayment(intent.gateway_payment_id, `refund-${gatewayOrderId}`);
  if (result.status === 'failed') throw new HttpError(502, 'Razorpay could not refund this payment');
  await intents.markRefunded(gatewayOrderId, result.id);
  return { status: result.status };
}

/** Payments the owner has to refund, and those already refunded. */
export async function needsAttention() {
  return (await intents.unfulfilled()).map((row) => ({
    gatewayOrderId: row.gateway_order_id,
    gatewayPaymentId: row.gateway_payment_id,
    amount: row.amount_paise / 100,
    reason: row.failure_reason,
    status: row.status,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    at: row.updated_at,
  }));
}
