/** Khata queries: credit taken (users_balance_details) and payments (user_paid_details). */
import { query } from '../../db/pool.js';
import { roundMoney } from '../../shared/format.js';

export async function getUserBalance(userId, run = query) {
  const credits = await run(
    `SELECT COALESCE(SUM(amount), 0)::float AS total
     FROM users_balance_details WHERE user_id = $1`,
    [userId]
  );
  const paid = await run(
    `SELECT COALESCE(SUM(amount), 0)::float AS total
     FROM user_paid_details WHERE user_id = $1`,
    [userId]
  );
  const totalCredit = Number(credits.rows[0].total);
  const totalPaid = Number(paid.rows[0].total);
  return { totalCredit, totalPaid, balanceDue: roundMoney(totalCredit - totalPaid) };
}

export async function credits(userId) {
  return (await query(`SELECT * FROM users_balance_details WHERE user_id = $1`, [userId])).rows;
}

export async function payments(userId) {
  return (await query(`SELECT * FROM user_paid_details WHERE user_id = $1`, [userId])).rows;
}

export async function oldestCreditDate(userId) {
  const result = await query(
    `SELECT date FROM users_balance_details
     WHERE user_id = $1
     ORDER BY date ASC
     LIMIT 1`,
    [userId]
  );
  return result.rows[0]?.date;
}

export async function receivedToday() {
  const result = await query(
    `SELECT COALESCE(SUM(amount), 0)::float AS total
     FROM user_paid_details
     WHERE date::date = CURRENT_DATE`
  );
  return Number(result.rows[0].total);
}

export async function creditGivenToday() {
  const result = await query(
    `SELECT COALESCE(SUM(amount), 0)::float AS total
     FROM users_balance_details
     WHERE date::date = CURRENT_DATE`
  );
  return Number(result.rows[0].total);
}

/** Record goods taken on credit. `at` is an ISO instant, or null for now. */
export async function addCredit({ userId, item, amount, note, paymentMode, at = null }, run = query) {
  const result = await run(
    `INSERT INTO users_balance_details
     (user_id, grocery_item, amount, date, note, payment_mode)
     VALUES ($1, $2, $3, COALESCE($6::timestamptz, NOW()), $4, $5)
     RETURNING *`,
    [userId, item, amount, note, paymentMode, at]
  );
  return result.rows[0];
}

export async function addPayment({ userId, amount, note, paymentMode, at, items }) {
  const result = await query(
    `INSERT INTO user_paid_details
     (user_id, amount, date, note, payment_mode, items)
     VALUES ($1, $2, COALESCE($5::timestamptz, NOW()), $3, $4, $6)
     RETURNING *`,
    [userId, amount, note, paymentMode, at, items]
  );
  return result.rows[0];
}
