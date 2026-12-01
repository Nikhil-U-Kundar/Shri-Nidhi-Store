import { query } from '../../db/pool.js';

export async function list(userId) {
  const where = userId ? `WHERE user_id = $1` : '';
  const result = await query(`SELECT * FROM orders ${where} ORDER BY created_at DESC`, userId ? [userId] : []);
  return result.rows;
}

export async function findByNumber(orderNumber) {
  const result = await query(`SELECT * FROM orders WHERE order_number = $1 LIMIT 1`, [orderNumber]);
  return result.rows[0];
}

export async function findById(id) {
  const result = await query(`SELECT * FROM orders WHERE id = $1`, [id]);
  return result.rows[0];
}

export async function items(orderId) {
  const result = await query(`SELECT * FROM order_items WHERE order_id = $1 ORDER BY created_at ASC`, [orderId]);
  return result.rows;
}

export async function insert(o, run) {
  const result = await run(
    `INSERT INTO orders (
       order_number, user_id, customer_name, customer_phone, delivery_address,
       delivery_mode, payment_method, payment_status, status, subtotal,
       delivery_fee, total, estimated_delivery, notes,
       delivery_date, delivery_slot, is_preorder
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Order Placed',$9,$10,$11,$12,$13,$14,$15,true)
     RETURNING *`,
    [
      o.orderNumber, o.userId, o.customerName, o.customerPhone, o.deliveryAddress,
      o.deliveryMode, o.paymentMethod, o.paymentStatus, o.subtotal,
      o.deliveryFee, o.total, o.estimatedDelivery, o.notes,
      o.deliveryDate, o.deliverySlot,
    ]
  );
  return result.rows[0];
}

export function insertItem(orderId, { productId, name, qty, price, unit }, run) {
  return run(
    `INSERT INTO order_items (order_id, product_id, name, qty, price, unit)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [orderId, productId, name, qty, price, unit]
  );
}

export async function setStatus(orderNumber, status) {
  const result = await query(
    `UPDATE orders SET status = $1, updated_at = CURRENT_TIMESTAMP
     WHERE order_number = $2 RETURNING *`,
    [status, orderNumber]
  );
  return result.rows[0];
}

export function clearCart(userId, run) {
  return run(`DELETE FROM cart_items WHERE user_id = $1`, [userId]);
}
