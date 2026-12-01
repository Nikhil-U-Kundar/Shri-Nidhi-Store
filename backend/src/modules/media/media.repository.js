import { query } from '../../db/pool.js';

export async function findStoreImage(key) {
  const result = await query(`SELECT content_type, data FROM store_images WHERE key = $1`, [key]);
  return result.rows[0];
}

export function saveStoreImage(key, { contentType, data }) {
  return query(
    `INSERT INTO store_images (key, content_type, data, updated_at)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
     ON CONFLICT (key) DO UPDATE
       SET content_type = EXCLUDED.content_type, data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP`,
    [key, contentType, data]
  );
}

export async function findProductImage(id) {
  const result = await query(`SELECT content_type, data FROM product_images WHERE id = $1`, [id]);
  return result.rows[0];
}

export async function insertProductImage(productId, { contentType, data }) {
  const result = await query(
    `INSERT INTO product_images (product_id, content_type, data) VALUES ($1, $2, $3) RETURNING id`,
    [productId, contentType, data]
  );
  return result.rows[0].id;
}
