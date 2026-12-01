import { query } from '../../db/pool.js';

export async function listForUser(userId) {
  const result = await query(
    `SELECT * FROM user_addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC`,
    [userId]
  );
  return result.rows;
}

export function clearDefault(userId) {
  return query(`UPDATE user_addresses SET is_default = FALSE WHERE user_id = $1`, [userId]);
}

export async function insert(userId, { title, text, landmark, pincode, isDefault }) {
  const result = await query(
    `INSERT INTO user_addresses (user_id, title, text, landmark, pincode, is_default)
     VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING *`,
    [userId, title, text, landmark, pincode, isDefault]
  );
  return result.rows[0];
}

export async function removeForUser(id, userId) {
  const result = await query(`DELETE FROM user_addresses WHERE id = $1 AND user_id = $2 RETURNING id`, [id, userId]);
  return result.rows.length > 0;
}
