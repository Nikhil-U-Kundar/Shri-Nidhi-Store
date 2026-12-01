import { query } from '../../db/pool.js';

export function upsertSession(s, run) {
  return run(
    `INSERT INTO checkout_sessions
       (id, user_id, current_step, status, contact_name, contact_phone, delivery_address,
        delivery_mode, delivery_date, delivery_slot_id, payment_method, items_total)
     VALUES ($1, $2, $3, $4, COALESCE($5, ''), COALESCE($6, ''), COALESCE($7, ''),
             COALESCE($8, ''), $9, $10, COALESCE($11, ''), COALESCE($12, 0))
     ON CONFLICT (id) DO UPDATE SET
       updated_at       = CURRENT_TIMESTAMP,
       user_id          = COALESCE(checkout_sessions.user_id, EXCLUDED.user_id),
       current_step     = EXCLUDED.current_step,
       status           = CASE WHEN EXCLUDED.status = 'placed' THEN 'placed' ELSE checkout_sessions.status END,
       contact_name     = COALESCE($5, checkout_sessions.contact_name),
       contact_phone    = COALESCE($6, checkout_sessions.contact_phone),
       delivery_address = COALESCE($7, checkout_sessions.delivery_address),
       delivery_mode    = COALESCE($8, checkout_sessions.delivery_mode),
       delivery_date    = COALESCE($9::date, checkout_sessions.delivery_date),
       delivery_slot_id = COALESCE($10::uuid, checkout_sessions.delivery_slot_id),
       payment_method   = COALESCE($11, checkout_sessions.payment_method),
       items_total      = COALESCE($12::numeric, checkout_sessions.items_total)`,
    [
      s.id, s.userId, s.step, s.status, s.contactName, s.contactPhone, s.deliveryAddress,
      s.deliveryMode, s.deliveryDate, s.deliverySlotId, s.paymentMethod, s.itemsTotal,
    ]
  );
}

export function linkOrder(sessionId, orderNumber, run) {
  return run(
    `UPDATE checkout_sessions SET order_id = (SELECT id FROM orders WHERE order_number = $2)
     WHERE id = $1`,
    [sessionId, orderNumber]
  );
}

export function insertStep(sessionId, step, details, run) {
  return run(`INSERT INTO checkout_steps (session_id, step, details) VALUES ($1, $2, $3)`, [
    sessionId,
    step,
    JSON.stringify(details),
  ]);
}

export async function recentSessions() {
  const result = await query(
    `SELECT s.*, o.order_number
     FROM checkout_sessions s LEFT JOIN orders o ON o.id = s.order_id
     ORDER BY s.updated_at DESC LIMIT 500`
  );
  return result.rows;
}

export async function allSteps() {
  const result = await query(
    `SELECT session_id, step, details, created_at FROM checkout_steps ORDER BY created_at ASC`
  );
  return result.rows;
}
