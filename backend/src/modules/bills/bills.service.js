import * as bills from './bills.repository.js';
import * as products from '../catalog/products.repository.js';
import * as ledger from '../ledger/ledger.repository.js';
import * as users from '../users/users.repository.js';
import { withTransaction } from '../../db/pool.js';
import { HttpError } from '../../shared/errors.js';
import { digitsOnly, itemsLabel, roundMoney } from '../../shared/format.js';

const CUSTOMER_TYPES = ['walk-in', 'regular', 'khata'];
const PAYMENT_METHODS = ['Cash', 'UPI', 'Kirana Khata', 'Card'];
const KHATA = 'Kirana Khata';

function mapBill(row, items = []) {
  const created = new Date(row.created_at);
  return {
    id: row.id,
    billNumber: row.bill_number,
    date: created.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    time: created.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
    timestamp: created.getTime(),
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerType: row.customer_type,
    items: items.map((it) => ({
      id: it.id,
      productId: it.product_id,
      name: it.name,
      unit: it.unit || '',
      price: Number(it.price),
      qty: Number(it.qty),
      total: Number(it.total),
    })),
    subtotal: Number(row.subtotal),
    discount: Number(row.discount),
    tax: Number(row.tax),
    total: Number(row.total),
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    cashierName: row.cashier_name || '',
    notes: row.notes || '',
  };
}

/** Every saved bill is listed; the archive is searched client-side. */
export async function listBills() {
  const list = [];
  for (const row of await bills.list()) list.push(mapBill(row, await bills.items(row.id)));
  return list;
}

export async function deleteBill(id) {
  if (!(await bills.remove(id))) throw new HttpError(404, 'Bill not found');
}

/** Resolve each line against the catalog. Loose items have no product; the counter's price wins. */
async function buildLines(items, run) {
  const lines = [];
  for (const item of items) {
    const qty = Math.max(1, Number(item.qty) || 1);
    const productId = item.productId || item.id;
    const product = productId ? ((await products.lockById(productId, run)) ?? null) : null;
    const name = String(item.name || product?.name || '').trim();
    if (!name) continue;

    if (product && Number(product.stock_quantity) < qty) {
      throw new HttpError(400, `Not enough stock for ${product.name} (available ${product.stock_quantity})`);
    }
    const price = item.price != null ? Number(item.price) : Number(product?.selling_price ?? 0);
    const unit = String(item.unit || product?.pack_label || '').trim();
    lines.push({ product, name, unit, price, qty, total: roundMoney(price * qty) });
  }
  return lines;
}

async function khataCustomerId(givenId, phone, run) {
  if (givenId) return givenId;
  const digits = digitsOnly(phone).slice(-10);
  const found = digits.length === 10 ? await users.findCustomerByPhoneSuffix(digits, run) : null;
  if (!found) throw new HttpError(400, 'Khata bill requires a registered customer phone or customerUserId');
  return found.id;
}

/**
 * Save a counter bill. Bill, items, stock and khata debit are one transaction:
 * if any step fails, nothing is recorded.
 */
export async function createBill(body = {}, cashier) {
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw new HttpError(400, 'Bill must have at least one item');

  const customerName = String(body.customerName || 'Walk-in Customer').trim();
  const customerPhone = String(body.customerPhone || '').trim();
  const customerType = CUSTOMER_TYPES.includes(body.customerType) ? body.customerType : 'walk-in';
  const paymentMethod = PAYMENT_METHODS.includes(body.paymentMethod) ? body.paymentMethod : 'Cash';
  const discount = Math.max(0, Number(body.discount) || 0);
  const tax = Math.max(0, Number(body.tax) || 0);
  const now = new Date();
  const billNumber = `SN-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  return withTransaction(async (tx) => {
    const lines = await buildLines(items, tx.query);
    if (!lines.length) throw new HttpError(400, 'Bill must have at least one item');

    const subtotal = roundMoney(lines.reduce((sum, line) => sum + line.total, 0));
    const total = roundMoney(subtotal - discount + tax);
    if (total < 0) throw new HttpError(400, 'Bill total cannot be negative');

    const bill = await bills.insert(
      {
        billNumber,
        userId: body.customerUserId || null,
        customerName,
        customerPhone,
        customerType,
        subtotal,
        discount,
        tax,
        total,
        paymentMethod,
        paymentStatus: paymentMethod === KHATA ? 'Added to Khata' : 'Paid',
        cashierName: String(body.cashierName || cashier.name || '').trim(),
        notes: String(body.notes || '').trim(),
      },
      tx.query
    );

    for (const line of lines) {
      await bills.insertItem(bill.id, line, tx.query);
      if (!line.product) continue;
      const stock = Math.max(0, Number(line.product.stock_quantity) - line.qty);
      await products.setStock(line.product.id, stock, tx.query);
      await products.logStock(
        { productId: line.product.id, change: -line.qty, reason: 'sale', note: `Counter bill ${billNumber}`, userId: cashier.id },
        tx.query
      );
    }

    if (paymentMethod === KHATA) {
      const userId = await khataCustomerId(body.customerUserId, customerPhone, tx.query);
      await ledger.addCredit(
        { userId, item: itemsLabel(lines) || 'Counter bill', amount: total, note: `Bill ${billNumber}`, paymentMode: 'khata' },
        tx.query
      );
      await bills.setCustomer(bill.id, userId, tx.query);
      bill.user_id = userId;
    }

    return mapBill(bill, await bills.items(bill.id, tx.query));
  });
}
