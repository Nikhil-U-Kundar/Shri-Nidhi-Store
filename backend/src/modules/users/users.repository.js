/** Every query on the users table. */
import { query } from '../../db/pool.js';

export async function findById(id) {
  const result = await query(`SELECT * FROM users WHERE id = $1 LIMIT 1`, [id]);
  return result.rows[0];
}

export async function findByEmail(email) {
  const result = await query(`SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`, [email]);
  return result.rows[0];
}

export async function findByPhoneDigits(digits) {
  const result = await query(
    `SELECT * FROM users
     WHERE regexp_replace(COALESCE(phone, ''), '\\D', '', 'g') = $1
     LIMIT 1`,
    [digits]
  );
  return result.rows[0];
}

export async function findCustomerById(id) {
  const result = await query(`SELECT * FROM users WHERE id = $1 AND role = 'customer' LIMIT 1`, [id]);
  return result.rows[0];
}

/** Match a customer on the last ten digits of their phone. */
export async function findCustomerByPhoneSuffix(digits, run = query) {
  const result = await run(
    `SELECT id, name, phone, email FROM users
     WHERE role = 'customer'
       AND regexp_replace(COALESCE(phone, ''), '\\D', '', 'g') LIKE '%' || $1
     LIMIT 1`,
    [digits]
  );
  return result.rows[0];
}

export async function listCustomers() {
  const result = await query(`SELECT * FROM users WHERE role = 'customer' ORDER BY name ASC`);
  return result.rows;
}

export async function listCustomerIds() {
  const result = await query(`SELECT id FROM users WHERE role = 'customer'`);
  return result.rows;
}

export async function insertCustomer({ email, passwordHash, name, phone }) {
  const result = await query(
    `INSERT INTO users (email, password, name, phone, role)
     VALUES ($1, $2, $3, $4, 'customer')
     RETURNING id, email, name, phone, role, created_at, updated_at`,
    [email, passwordHash, name, phone]
  );
  return result.rows[0];
}

/** Hold the customer row so concurrent credit orders cannot spend the same limit. */
export function lockById(id, run) {
  return run(`SELECT id FROM users WHERE id = $1 FOR UPDATE`, [id]);
}
