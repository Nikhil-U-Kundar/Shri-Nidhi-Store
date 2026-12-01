import * as checkout from './checkout.repository.js';
import { withTransaction } from '../../db/pool.js';
import { HttpError } from '../../shared/errors.js';

const STEPS = ['contact', 'address', 'delivery', 'payment', 'placed'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_DETAILS_BYTES = 8 * 1024;

const text = (value, max = 200) => (value === undefined || value === null ? null : String(value).trim().slice(0, max));

/**
 * Save one checkout step. Each call creates or updates the checkout session and adds a
 * step record, so the trail is kept even when the shopper never places the order.
 */
export async function saveStep({ sessionId, step, details = {} } = {}, userId = null) {
  if (!UUID.test(String(sessionId || ''))) throw new HttpError(400, 'Invalid checkout session');
  if (!STEPS.includes(step)) throw new HttpError(400, 'Unknown checkout step');
  if (JSON.stringify(details).length > MAX_DETAILS_BYTES) throw new HttpError(413, 'Checkout details are too large');

  const d = details && typeof details === 'object' ? details : {};
  const placed = step === 'placed';
  const session = {
    id: sessionId,
    userId,
    step,
    status: placed ? 'placed' : 'in_progress',
    contactName: text(d.contactName, 120),
    contactPhone: text(d.contactPhone, 20),
    deliveryAddress: text(d.deliveryAddress, 500),
    deliveryMode: text(d.deliveryMode, 80),
    deliveryDate: /^\d{4}-\d{2}-\d{2}$/.test(String(d.deliveryDate || '')) ? d.deliveryDate : null,
    deliverySlotId: UUID.test(String(d.deliverySlotId || '')) ? d.deliverySlotId : null,
    paymentMethod: text(d.paymentMethod, 80),
    itemsTotal: Number.isFinite(Number(d.itemsTotal)) ? Number(d.itemsTotal) : null,
  };

  await withTransaction(async (tx) => {
    await checkout.upsertSession(session, tx.query);
    if (placed && d.orderNumber) await checkout.linkOrder(sessionId, text(d.orderNumber, 40), tx.query);
    await checkout.insertStep(sessionId, step, d, tx.query);
  });
}

/** Every checkout session with its steps, newest first. */
export async function listCheckouts() {
  const sessions = await checkout.recentSessions();
  const bySession = new Map();
  for (const st of await checkout.allSteps()) {
    if (!bySession.has(st.session_id)) bySession.set(st.session_id, []);
    bySession.get(st.session_id).push({ step: st.step, details: st.details, at: st.created_at });
  }

  return sessions.map((s) => ({
    id: s.id,
    status: s.status,
    currentStep: s.current_step,
    updatedAt: s.updated_at,
    contactName: s.contact_name,
    contactPhone: s.contact_phone,
    deliveryAddress: s.delivery_address,
    deliveryMode: s.delivery_mode,
    deliveryDate: s.delivery_date,
    paymentMethod: s.payment_method,
    itemsTotal: Number(s.items_total),
    orderNumber: s.order_number,
    steps: bySession.get(s.id) || [],
  }));
}
