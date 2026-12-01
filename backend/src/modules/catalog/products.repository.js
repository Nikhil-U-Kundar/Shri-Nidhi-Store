import { query } from '../../db/pool.js';

const PRODUCT_SELECT = `
  SELECT p.*, c.name AS category_name, c.slug AS category_slug
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id
`;

/** Columns written on create and update, in parameter order. */
const COLUMNS = [
  'category_id', 'name', 'brand', 'image_url', 'pack_label', 'weight_value', 'weight_unit',
  'selling_price', 'mrp', 'wholesale_cost', 'stock_quantity', 'low_stock_threshold', 'is_visible', 'badge_text',
  'description', 'featured', 'is_offer', 'mfg', 'origin', 'expiry', 'fssai_number',
];

export async function listCategories() {
  const result = await query(
    `SELECT c.*,
            COUNT(p.id) FILTER (WHERE p.is_visible = TRUE)::int AS product_count
     FROM categories c
     LEFT JOIN products p ON p.category_id = c.id
     GROUP BY c.id
     ORDER BY c.sort_order ASC, c.name ASC`
  );
  return result.rows;
}

export async function search({ q, category, visibleOnly, lowStock }) {
  const clauses = [];
  const params = [];

  if (visibleOnly) clauses.push(`p.is_visible = TRUE`);
  if (category && category !== 'all') {
    params.push(category);
    clauses.push(`(c.slug = $${params.length} OR c.id::text = $${params.length})`);
  }
  if (q) {
    params.push(`%${q}%`);
    clauses.push(
      `(p.name ILIKE $${params.length} OR p.brand ILIKE $${params.length} OR p.pack_label ILIKE $${params.length} OR c.name ILIKE $${params.length})`
    );
  }
  if (lowStock) clauses.push(`p.stock_quantity <= p.low_stock_threshold`);

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const result = await query(`${PRODUCT_SELECT} ${where} ORDER BY p.created_at DESC`, params);
  return result.rows;
}

export async function findWithCategory(id) {
  const result = await query(`${PRODUCT_SELECT} WHERE p.id = $1`, [id]);
  return result.rows[0];
}

export async function findById(id, run = query) {
  const result = await run(`SELECT * FROM products WHERE id = $1`, [id]);
  return result.rows[0];
}

/** Read a product and lock its row until the transaction ends. */
export async function lockById(id, run) {
  const result = await run(`SELECT * FROM products WHERE id = $1 FOR UPDATE`, [id]);
  return result.rows[0];
}

export async function summary() {
  const result = await query(
    `SELECT
       COUNT(*) FILTER (WHERE is_visible = TRUE)::int AS active_count,
       COUNT(*) FILTER (WHERE stock_quantity <= low_stock_threshold)::int AS low_stock_count,
       COALESCE(SUM(selling_price * stock_quantity) FILTER (WHERE is_visible = TRUE), 0)::float AS catalog_value
     FROM products`
  );
  return result.rows[0];
}

export async function insert(values) {
  const placeholders = COLUMNS.map((_, i) => `$${i + 1}`).join(',');
  const result = await query(
    `INSERT INTO products (${COLUMNS.join(', ')}) VALUES (${placeholders}) RETURNING id`,
    COLUMNS.map((column) => values[column])
  );
  return result.rows[0].id;
}

export async function update(id, values) {
  const assignments = COLUMNS.map((column, i) => `${column} = $${i + 1}`).join(', ');
  await query(
    `UPDATE products SET ${assignments}, updated_at = CURRENT_TIMESTAMP WHERE id = $${COLUMNS.length + 1}`,
    [...COLUMNS.map((column) => values[column]), id]
  );
}

export async function remove(id) {
  const result = await query(`DELETE FROM products WHERE id = $1 RETURNING id`, [id]);
  return result.rows.length > 0;
}

export function setStock(id, stock, run = query) {
  return run(`UPDATE products SET stock_quantity = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`, [stock, id]);
}

export function reduceStock(id, qty, run = query) {
  return run(
    `UPDATE products SET stock_quantity = stock_quantity - $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
    [qty, id]
  );
}

export function setImageUrl(id, url) {
  return query(`UPDATE products SET image_url = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`, [url, id]);
}

export function logStock({ productId, change, reason, note, userId }, run = query) {
  return run(
    `INSERT INTO stock_logs (product_id, change_amount, reason, note, created_by)
     VALUES ($1, $2, $3, $4, $5)`,
    [productId, change, reason, note, userId]
  );
}

export async function stockLogs(productId) {
  const result = await query(
    `SELECT sl.*, u.name AS created_by_name
     FROM stock_logs sl
     LEFT JOIN users u ON u.id = sl.created_by
     WHERE sl.product_id = $1
     ORDER BY sl.created_at DESC
     LIMIT 50`,
    [productId]
  );
  return result.rows;
}
