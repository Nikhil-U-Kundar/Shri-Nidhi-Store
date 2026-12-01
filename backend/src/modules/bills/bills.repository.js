import { query } from '../../db/pool.js';

export async function list() {
  return (await query(`SELECT * FROM bills ORDER BY created_at DESC`)).rows;
}

export async function items(billId, run = query) {
  return (await run(`SELECT * FROM bill_items WHERE bill_id = $1 ORDER BY created_at ASC`, [billId])).rows;
}

export async function insert(b, run) {
  const result = await run(
    `INSERT INTO bills (
       bill_number, user_id, customer_name, customer_phone, customer_type,
       subtotal, discount, tax, total, payment_method, payment_status,
       cashier_name, notes
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING *`,
    [
      b.billNumber, b.userId, b.customerName, b.customerPhone, b.customerType,
      b.subtotal, b.discount, b.tax, b.total, b.paymentMethod, b.paymentStatus,
      b.cashierName, b.notes,
    ]
  );
  return result.rows[0];
}

export function insertItem(billId, line, run) {
  return run(
    `INSERT INTO bill_items (bill_id, product_id, name, unit, price, qty, total)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [billId, line.product?.id || null, line.name, line.unit, line.price, line.qty, line.total]
  );
}

export function setCustomer(billId, userId, run) {
  return run(`UPDATE bills SET user_id = $1 WHERE id = $2`, [userId, billId]);
}

export async function remove(id) {
  const result = await query(`DELETE FROM bills WHERE id = $1 RETURNING id`, [id]);
  return result.rows.length > 0;
}
