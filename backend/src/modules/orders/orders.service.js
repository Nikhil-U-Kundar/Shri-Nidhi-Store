import * as orders from './orders.repository.js';
import * as products from '../catalog/products.repository.js';
import * as ledger from '../ledger/ledger.repository.js';
import * as users from '../users/users.repository.js';
import { resolveSchedule } from '../schedule/schedule.service.js';
import { withTransaction } from '../../db/pool.js';
import { HttpError } from '../../shared/errors.js';
import { itemsLabel, roundMoney } from '../../shared/format.js';

const ORDER_STATUSES = ['Order Placed', 'Confirmed', 'Preparing', 'Out for Delivery', 'Delivered'];
const KHATA_METHODS = ['Kirana Khata (Store Credit)', 'Kirana Khata'];
const DEFAULT_CREDIT_LIMIT = 10000;
const PAID_ONLINE = 'Paid Online via Gateway';

export const isOnlineMethod = (method) => /UPI|Card|Online/.test(String(method || ''));

function formatRelativeDate(iso) {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

const mapOrder = (row, items = []) => ({
  id: row.order_number,
  dbId: row.id,
  date: formatRelativeDate(row.created_at),
  timestamp: new Date(row.created_at).getTime(),
  items: items.map((it) => ({ name: it.name, qty: Number(it.qty), price: Number(it.price), unit: it.unit || '' })),
  subtotal: Number(row.subtotal),
  deliveryFee: Number(row.delivery_fee),
  total: Number(row.total),
  status: row.status,
  paymentMethod: row.payment_method,
  paymentStatus: row.payment_status,
  deliveryAddress: row.delivery_address,
  deliveryMode: row.delivery_mode,
  customerName: row.customer_name,
  customerPhone: row.customer_phone,
  estimatedDelivery: row.estimated_delivery,
});

const withItems = async (row) => mapOrder(row, await orders.items(row.id));

/** The owner sees every order; customers see their own. */
export async function listOrders(viewer) {
  const rows = await orders.list(viewer.role === 'admin' ? null : viewer.id);
  const list = [];
  for (const row of rows) list.push(await withItems(row));
  return list;
}

export async function getOrder(orderNumber, viewer) {
  const row = await orders.findByNumber(orderNumber);
  if (!row) throw new HttpError(404, 'Order not found');
  if (viewer.role !== 'admin' && row.user_id !== viewer.id) throw new HttpError(403, 'Forbidden');
  return withItems(row);
}

export async function updateStatus(orderNumber, rawStatus) {
  const status = String(rawStatus || '').trim();
  if (!ORDER_STATUSES.includes(status)) throw new HttpError(400, 'Invalid order status');
  const row = await orders.setStatus(orderNumber, status);
  if (!row) throw new HttpError(404, 'Order not found');
  return withItems(row);
}

/** Price the basket from the database, never from the client. `read` decides whether rows are locked. */
async function priceLines(items, read) {
  const lines = [];
  for (const item of items) {
    const qty = Math.max(1, Math.floor(Number(item.qty || item.quantity) || 1));
    const productId = item.productId || item.id;
    const product = await read(productId);
    if (!product || !product.is_visible) throw new HttpError(400, `Product unavailable: ${productId}`);
    if (Number(product.stock_quantity) < qty) {
      throw new HttpError(400, `Not enough stock for ${product.name} (available ${product.stock_quantity})`);
    }
    lines.push({
      productId: product.id,
      name: product.name,
      qty,
      price: Number(product.selling_price),
      unit: product.pack_label || item.unit || '',
    });
  }
  return lines;
}

async function takeStock(lines, note, userId, run) {
  for (const line of lines) {
    await products.reduceStock(line.productId, line.qty, run);
    await products.logStock({ productId: line.productId, change: -line.qty, reason: 'sale', note, userId }, run);
  }
}

const chargeKhata = (userId, lines, total, note, run) =>
  ledger.addCredit(
    { userId, item: itemsLabel(lines) || 'Store order', amount: total, note, paymentMode: 'khata' },
    run
  );

/** Check everything about an order request that does not depend on prices or stock. */
async function validateOrder(body, user) {
  const {
    items = [],
    deliveryAddress = '',
    deliveryMode = 'Home Delivery',
    deliveryDate,
    deliveryTimeSlot,
    paymentMethod = 'Cash on Delivery',
    notes = '',
  } = body;

  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'Cart is empty');
  const customerName = String(body.customerName || user.name || '').trim();
  const customerPhone = String(body.customerPhone || user.phone || '').trim();
  if (!customerName || !customerPhone) throw new HttpError(400, 'Customer name and phone are required');
  if (!String(deliveryAddress).trim()) throw new HttpError(400, 'Delivery address is required');

  const schedule = await resolveSchedule({ deliveryDate, slotId: deliveryTimeSlot });
  if (!schedule.ok) throw new HttpError(400, schedule.message);

  return { items, customerName, customerPhone, deliveryAddress, deliveryMode, paymentMethod, notes, schedule };
}

function totalsFor(lines, settings) {
  const subtotal = roundMoney(lines.reduce((sum, line) => sum + line.price * line.qty, 0));
  const { free_delivery_threshold: threshold, delivery_fee: fee } = settings;
  const deliveryFee = subtotal === 0 || subtotal >= Number(threshold) ? 0 : Number(fee);
  return { subtotal, deliveryFee, total: roundMoney(subtotal + deliveryFee) };
}

/** What a basket would cost right now. Writes nothing; used to start an online payment. */
export async function quoteOrder(body, user) {
  const request = await validateOrder(body, user);
  const lines = await priceLines(request.items, (id) => products.findById(id));
  return totalsFor(lines, request.schedule.settings);
}

/**
 * Write an order inside the caller's transaction. `expectedTotal` is what was already paid:
 * if prices have moved since, nothing is written.
 */
async function writeOrder(run, request, user, { paymentStatus, expectedTotal }) {
  const { schedule, paymentMethod } = request;
  const isKhata = KHATA_METHODS.includes(paymentMethod);
  const orderNumber = `ORD-${Math.floor(100000 + Math.random() * 900000)}`;
  const lines = await priceLines(request.items, (id) => products.lockById(id, run));
  const { subtotal, deliveryFee, total } = totalsFor(lines, schedule.settings);
  if (expectedTotal !== undefined && total !== expectedTotal) {
    throw new HttpError(409, 'Prices changed since you paid');
  }

  if (isKhata) {
    await users.lockById(user.id, run);
    const { balanceDue } = await ledger.getUserBalance(user.id, run);
    const limit = Number(user.khata_credit_limit) || DEFAULT_CREDIT_LIMIT;
    const available = Math.max(0, limit - Math.max(0, balanceDue));
    if (available < total) {
      throw new HttpError(400, `Insufficient Khata credit. Available ₹${available.toLocaleString('en-IN')}`);
    }
  }

  const order = await orders.insert(
    {
      orderNumber,
      userId: user.id,
      customerName: request.customerName,
      customerPhone: request.customerPhone,
      deliveryAddress: String(request.deliveryAddress).trim(),
      deliveryMode: String(request.deliveryMode).trim() || 'Scheduled Home Delivery',
      paymentMethod: String(paymentMethod).trim(),
      paymentStatus,
      subtotal,
      deliveryFee,
      total,
      estimatedDelivery: `${schedule.date} · ${schedule.slot.label}`,
      notes: String(request.notes || '').trim(),
      deliveryDate: schedule.date,
      deliverySlot: schedule.slot.label,
    },
    run
  );

  for (const line of lines) await orders.insertItem(order.id, line, run);
  await takeStock(lines, `Online order ${orderNumber}`, user.id, run);
  if (isKhata) await chargeKhata(user.id, lines, total, `Order ${orderNumber}`, run);
  await orders.clearCart(user.id, run);
  return order;
}

/** Cash on delivery and khata orders. Online orders are only created by a verified payment. */
export async function placeOrder(body = {}, user) {
  if (isOnlineMethod(body.paymentMethod)) {
    throw new HttpError(400, 'Online payments must go through the payment gateway');
  }
  const request = await validateOrder(body, user);
  const paymentStatus = KHATA_METHODS.includes(request.paymentMethod) ? 'Settled via Ledger' : 'Pending Cash at Doorstep';
  return withItems(await withTransaction((tx) => writeOrder(tx.query, request, user, { paymentStatus })));
}

/** Create the order for money already received. Runs inside the payment's transaction. */
export async function writePaidOrder(run, body, user, expectedTotal) {
  const request = await validateOrder(body, user);
  return writeOrder(run, request, user, { paymentStatus: PAID_ONLINE, expectedTotal });
}

export async function orderById(id) {
  return withItems(await orders.findById(id));
}

/** Older cart-to-khata checkout. The ledger entry and stock changes succeed or fail together. */
export async function checkoutToKhata(body = {}, user) {
  if (user.role !== 'customer') throw new HttpError(403, 'Only customers can checkout to khata');
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw new HttpError(400, 'Cart is empty');
  const note = String(body.note || 'Online store order').trim();

  return withTransaction(async (tx) => {
    const lines = await priceLines(
      items.map((item) => ({ productId: item.productId, qty: item.quantity })),
      (id) => products.lockById(id, tx.query)
    );
    const total = roundMoney(lines.reduce((sum, line) => sum + line.price * line.qty, 0));
    const entry = await chargeKhata(user.id, lines, total, note, tx.query);
    await takeStock(lines, `Khata order for ${user.name}`, user.id, tx.query);
    await orders.clearCart(user.id, tx.query);

    return {
      ok: true,
      amount: total,
      creditId: entry.id,
      groceryItem: itemsLabel(lines),
      message: 'Order added to your khata ledger',
    };
  });
}
