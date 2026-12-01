import * as products from './products.repository.js';
import { HttpError } from '../../shared/errors.js';
import { roundMoney } from '../../shared/format.js';

const notFound = () => new HttpError(404, 'Product not found');
const text = (value) => String(value).trim();
const optionalText = (value) => String(value || '').trim();
const count = (value) => Math.max(0, Number(value));
const numberOrNull = (value) => (value === '' || value == null ? null : Number(value));

function mapProduct(row) {
  if (!row) return null;
  const selling = Number(row.selling_price);
  const cost = Number(row.wholesale_cost);
  const margin = roundMoney(selling - cost);
  const marginPct = selling > 0 ? Math.round(((selling - cost) / selling) * 1000) / 10 : 0;
  const stock = Number(row.stock_quantity);
  const threshold = Number(row.low_stock_threshold);
  const mrp = row.mrp != null ? Number(row.mrp) : selling;
  const discount = mrp > selling && mrp > 0 ? Math.round(((mrp - selling) / mrp) * 100) : 0;
  return {
    id: row.id,
    categoryId: row.category_id,
    categoryName: row.category_name || '',
    categorySlug: row.category_slug || '',
    name: row.name,
    brand: row.brand || '',
    imageUrl: row.image_url || '',
    packLabel: row.pack_label,
    weightValue: row.weight_value != null ? Number(row.weight_value) : null,
    weightUnit: row.weight_unit || '',
    sellingPrice: selling,
    mrp: row.mrp != null ? Number(row.mrp) : null,
    wholesaleCost: cost,
    stockQuantity: stock,
    lowStockThreshold: threshold,
    isLowStock: stock <= threshold,
    isVisible: Boolean(row.is_visible),
    badgeText: row.badge_text || '',
    description: row.description || '',
    rating: row.rating != null ? Number(row.rating) : 4.5,
    reviewsCount: row.reviews_count != null ? Number(row.reviews_count) : 0,
    featured: Boolean(row.featured),
    isOffer: Boolean(row.is_offer) || discount > 0,
    mfg: row.mfg || '',
    origin: row.origin || 'India',
    expiry: row.expiry || '',
    fssaiNumber: row.fssai_number || '',
    discount,
    margin,
    marginPct,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Request field, column it is stored in, and how a supplied value is cleaned. */
const PATCHABLE = [
  ['categoryId', 'category_id', (v) => v || null],
  ['name', 'name', text],
  ['brand', 'brand', text],
  ['imageUrl', 'image_url', text],
  ['packLabel', 'pack_label', text],
  ['weightValue', 'weight_value', (v) => v],
  ['weightUnit', 'weight_unit', (v) => v],
  ['sellingPrice', 'selling_price', Number],
  ['mrp', 'mrp', numberOrNull],
  ['wholesaleCost', 'wholesale_cost', Number],
  ['stockQuantity', 'stock_quantity', count],
  ['lowStockThreshold', 'low_stock_threshold', count],
  ['isVisible', 'is_visible', Boolean],
  ['badgeText', 'badge_text', text],
  ['description', 'description', text],
  ['featured', 'featured', Boolean],
  ['isOffer', 'is_offer', Boolean],
  ['mfg', 'mfg', text],
  ['origin', 'origin', text],
  ['expiry', 'expiry', text],
  ['fssaiNumber', 'fssai_number', text],
];

/** Used when a stored row has no value for a column that must not be null. */
const FALLBACKS = { description: '', featured: false, is_offer: false, mfg: '', origin: 'India', expiry: '', fssai_number: '' };

export async function listCategories() {
  const rows = await products.listCategories();
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    sortOrder: r.sort_order,
    productCount: Number(r.product_count),
  }));
}

export async function listProducts(filters) {
  return (await products.search(filters)).map(mapProduct);
}

export async function summary() {
  const row = await products.summary();
  return {
    activeCount: Number(row.active_count),
    lowStockCount: Number(row.low_stock_count),
    catalogValue: roundMoney(Number(row.catalog_value)),
  };
}

export async function createProduct(body = {}) {
  if (!body.name || body.sellingPrice == null) throw new HttpError(400, 'Name and selling price are required');
  const {
    brand = '', packLabel = '1 Piece', weightValue = null, weightUnit = '', wholesaleCost = 0,
    stockQuantity = 0, lowStockThreshold = 5, isVisible = true, origin = 'India',
  } = body;

  const id = await products.insert({
    category_id: body.categoryId || null,
    name: text(body.name),
    brand: text(brand),
    image_url: optionalText(body.imageUrl),
    pack_label: text(packLabel) || '1 Piece',
    weight_value: weightValue,
    weight_unit: weightUnit,
    selling_price: Number(body.sellingPrice),
    mrp: numberOrNull(body.mrp),
    wholesale_cost: Number(wholesaleCost) || 0,
    stock_quantity: Math.max(0, Number(stockQuantity) || 0),
    low_stock_threshold: Math.max(0, Number(lowStockThreshold) || 5),
    is_visible: Boolean(isVisible),
    badge_text: optionalText(body.badgeText),
    description: optionalText(body.description),
    featured: Boolean(body.featured),
    is_offer: Boolean(body.isOffer),
    mfg: optionalText(body.mfg),
    origin: text(origin || 'India'),
    expiry: optionalText(body.expiry),
    fssai_number: optionalText(body.fssaiNumber),
  });
  return mapProduct(await products.findWithCategory(id));
}

export async function updateProduct(id, body = {}) {
  const current = await products.findById(id);
  if (!current) throw notFound();

  const next = {};
  for (const [field, column, clean] of PATCHABLE) {
    const value = body[field] !== undefined ? clean(body[field]) : current[column];
    next[column] = value ?? (column in FALLBACKS ? FALLBACKS[column] : value);
  }
  await products.update(id, next);
  return mapProduct(await products.findWithCategory(id));
}

export async function adjustStock(id, body = {}, userId) {
  const delta = Number(body.delta);
  if (!Number.isFinite(delta) || delta === 0) throw new HttpError(400, 'delta must be a non-zero number');
  const current = await products.findById(id);
  if (!current) throw notFound();

  await products.setStock(id, Math.max(0, Number(current.stock_quantity) + delta));
  await products.logStock({
    productId: id,
    change: delta,
    reason: String(body.reason || 'adjust').trim() || 'adjust',
    note: String(body.note || '').trim(),
    userId,
  });
  return mapProduct(await products.findWithCategory(id));
}

export async function stockLogs(id) {
  return (await products.stockLogs(id)).map((r) => ({
    id: r.id,
    changeAmount: Number(r.change_amount),
    reason: r.reason,
    note: r.note,
    createdBy: r.created_by_name || '',
    createdAt: r.created_at,
  }));
}

export async function deleteProduct(id) {
  if (!(await products.remove(id))) throw notFound();
}
