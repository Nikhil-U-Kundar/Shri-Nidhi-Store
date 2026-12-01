import { query } from '../../db/pool.js';

export function insert({ gatewayOrderId, userId, amountPaise, request }) {
  return query(
    `INSERT INTO payment_intents (gateway_order_id, user_id, amount_paise, request)
     VALUES ($1, $2, $3, $4)`,
    [gatewayOrderId, userId, amountPaise, JSON.stringify(request)]
  );
}

export async function find(gatewayOrderId) {
  const result = await query(`SELECT * FROM payment_intents WHERE gateway_order_id = $1`, [gatewayOrderId]);
  return result.rows[0];
}

/** Lock the intent so the browser and the webhook cannot both create the order. */
export async function lock(gatewayOrderId, run) {
  const result = await run(`SELECT * FROM payment_intents WHERE gateway_order_id = $1 FOR UPDATE`, [gatewayOrderId]);
  return result.rows[0];
}

export function markPlaced(gatewayOrderId, paymentId, orderId, run) {
  return run(
    `UPDATE payment_intents
     SET status = 'placed', gateway_payment_id = $2, order_id = $3, failure_reason = '', updated_at = CURRENT_TIMESTAMP
     WHERE gateway_order_id = $1`,
    [gatewayOrderId, paymentId, orderId]
  );
}

export function markUnfulfilled(gatewayOrderId, paymentId, reason) {
  return query(
    `UPDATE payment_intents
     SET status = 'unfulfilled', gateway_payment_id = $2, failure_reason = $3, updated_at = CURRENT_TIMESTAMP
     WHERE gateway_order_id = $1 AND status = 'created'`,
    [gatewayOrderId, paymentId, reason]
  );
}

export function markRefunded(gatewayOrderId, refundId) {
  return query(
    `UPDATE payment_intents
     SET status = 'refunded', refund_id = $2, refunded_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE gateway_order_id = $1 AND status = 'unfulfilled'`,
    [gatewayOrderId, refundId]
  );
}

/** Payments that did not become orders: still to refund first, then those already refunded. */
export async function unfulfilled() {
  const result = await query(
    `SELECT p.*, u.name AS customer_name, u.phone AS customer_phone
     FROM payment_intents p LEFT JOIN users u ON u.id = p.user_id
     WHERE p.status IN ('unfulfilled', 'refunded')
     ORDER BY (p.status = 'refunded'), p.updated_at DESC
     LIMIT 200`
  );
  return result.rows;
}
