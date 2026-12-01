import crypto from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('pg', async () => ({ default: await import('./fakeDb.js') }));

import orderRoutes from '../src/modules/orders/orders.routes.js';
import paymentRoutes from '../src/modules/payments/payments.routes.js';
import { CUSTOMER, OWNER, broken, client, seed } from './app.js';
import { db } from './fakeDb.js';

const hmac = (text, secret) => crypto.createHmac('sha256', secret).update(text).digest('hex');
const farDate = () => new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
const productRow = { id: 'p1', name: 'Atta', selling_price: '250', stock_quantity: '10', is_visible: true };
const body = () => ({
  items: [{ productId: 'p1', qty: 2 }], deliveryAddress: 'x', deliveryDate: farDate(),
  deliveryTimeSlot: 's1', paymentMethod: 'UPI (Google Pay)',
});
const intent = (over = {}) => ({
  gateway_order_id: 'order_1', user_id: 'u1', amount_paise: 50000, status: 'created', request: body(), ...over,
});
const orderRow = { id: 'db1', order_number: 'ORD-1', created_at: new Date().toISOString(), total: '500' };
const rules = (record = intent(), ...extra) => [
  ...extra,
  [/store_settings/, []],
  [/delivery_slots/, [{ id: 's1', label: '9-11', start_hm: '09:00', end_hm: '11:00' }]],
  [/FROM products WHERE id/, [productRow]],
  [/FROM payment_intents WHERE gateway_order_id/, [record]],
  [/INSERT INTO orders/, [orderRow]],
  [/FROM orders WHERE id/, [orderRow]],
];

/** Stand in for api.razorpay.com. */
function gatewayReplies(payment = {}) {
  const calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url, options) => {
    calls.push({ url, ...options });
    const paid = { id: 'pay_1', order_id: 'order_1', amount: 50000, currency: 'INR', status: 'captured', ...payment };
    const reply = url.endsWith('/orders') ? { id: 'order_1' } : url.endsWith('/capture') ? { ...paid, status: 'captured' } : paid;
    return new Response(JSON.stringify(reply), { status: 200 });
  }));
  return calls;
}

const signed = {
  razorpay_order_id: 'order_1',
  razorpay_payment_id: 'pay_1',
  razorpay_signature: hmac('order_1|pay_1', 'key-secret'),
};
const api = (user = CUSTOMER) => client(paymentRoutes, user);

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_id');
  vi.stubEnv('RAZORPAY_KEY_SECRET', 'key-secret');
  vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', 'hook-secret');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  seed(...rules());
});

describe('payments switched off', () => {
  it('says so and refuses to start', async () => {
    vi.stubEnv('RAZORPAY_KEY_SECRET', '');
    expect((await api().get('/api/payments/config')).body).toEqual({ enabled: false, keyId: '' });
    expect((await api().post('/api/payments/start').send(body())).status).toBe(503);
  });
});

describe('starting a payment', () => {
  it('publishes the key id but never the secret', async () => {
    const res = await api().get('/api/payments/config');
    expect(res.body).toEqual({ enabled: true, keyId: 'rzp_test_id' });
  });

  it('charges the database price in paise and saves the request without writing an order', async () => {
    const calls = gatewayReplies();
    const res = await api().post('/api/payments/start').send({ ...body(), amount: 1 });
    expect(res.body).toMatchObject({ orderId: 'order_1', amount: 50000, currency: 'INR' });
    expect(JSON.parse(calls[0].body)).toMatchObject({ amount: 50000, currency: 'INR' });
    expect(db.find(/INSERT INTO payment_intents/).params.slice(0, 3)).toEqual(['order_1', 'u1', 50000]);
    expect(db.find(/INSERT INTO orders/)).toBeUndefined();
  });

  it('needs sign-in and an online method', async () => {
    expect((await api(null).post('/api/payments/start').send(body())).status).toBe(401);
    const cod = await api().post('/api/payments/start').send({ ...body(), paymentMethod: 'Cash on Delivery' });
    expect(cod.status).toBe(400);
  });

  it('reports a gateway that cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect((await api().post('/api/payments/start').send(body())).status).toBe(502);
  });

  it('cannot be skipped by posting an order directly', async () => {
    const res = await client(orderRoutes, CUSTOMER).post('/api/orders').send(body());
    expect(res.status).toBe(400);
    expect(db.find(/INSERT INTO orders/)).toBeUndefined();
  });
});

describe('verifying a payment', () => {
  const verify = (over = {}) => api().post('/api/payments/verify').send({ ...signed, ...over });

  it('creates a paid order once the signature and Razorpay agree', async () => {
    gatewayReplies();
    const res = await verify();
    expect(res.status).toBe(201);
    expect(db.find(/INSERT INTO orders/).params[7]).toBe('Paid Online via Gateway');
    expect(db.find(/SET status = 'placed'/).params).toEqual(['order_1', 'pay_1', 'db1']);
  });

  it('captures an authorized payment first', async () => {
    const calls = gatewayReplies({ status: 'authorized' });
    expect((await verify()).status).toBe(201);
    expect(calls.some((c) => c.url.endsWith('/payments/pay_1/capture'))).toBe(true);
  });

  it('rejects a forged signature before calling anyone', async () => {
    const calls = gatewayReplies();
    expect((await verify({ razorpay_signature: 'f'.repeat(64) })).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it.each([
    ['another order', { order_id: 'order_2' }, 400],
    ['a smaller amount', { amount: 100 }, 400],
    ['an unfinished payment', { status: 'created' }, 402],
  ])('refuses %s', async (_name, payment, status) => {
    gatewayReplies(payment);
    expect((await verify()).status).toBe(status);
    expect(db.find(/INSERT INTO orders/)).toBeUndefined();
  });

  it("hides another customer's payment", async () => {
    gatewayReplies();
    seed(...rules(intent({ user_id: 'someone-else' })));
    expect((await verify()).status).toBe(404);
  });

  it('does not create a second order', async () => {
    gatewayReplies();
    seed(...rules(intent({ status: 'placed', order_id: 'db1' })));
    expect((await verify()).body.order.id).toBe('ORD-1');
    expect(db.find(/INSERT INTO orders/)).toBeUndefined();
  });

  it('flags money that cannot become an order', async () => {
    gatewayReplies();
    seed(...rules(intent(), [/FROM products WHERE id/, [{ ...productRow, stock_quantity: '0' }]]));
    const res = await verify();
    expect(res.status).toBe(409);
    expect(res.body.message).toContain('refund');
    expect(db.find(/SET status = 'unfulfilled'/).params[2]).toContain('Not enough stock');
  });

  it('flags a price change instead of ordering at a different total', async () => {
    gatewayReplies();
    seed(...rules(intent(), [/FROM products WHERE id/, [{ ...productRow, selling_price: '260' }]]));
    expect((await verify()).body.message).toContain('Prices changed');
  });

  it('leaves the payment open to retry when the database fails', async () => {
    gatewayReplies();
    seed(...rules(intent(), [/INSERT INTO orders/, broken()]));
    expect((await verify()).status).toBe(500);
    expect(db.find(/SET status = 'unfulfilled'/)).toBeUndefined();
  });
});

describe('webhook', () => {
  const event = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1' } } } };
  const send = (payload = event, secret = 'hook-secret') => {
    const raw = JSON.stringify(payload);
    return api(null)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', hmac(raw, secret))
      .send(raw);
  };

  it('creates the order without a signed-in browser', async () => {
    gatewayReplies();
    expect((await send()).status).toBe(200);
    expect(db.find(/INSERT INTO orders/)).toBeTruthy();
  });

  it('rejects a wrong signature', async () => {
    expect((await send(event, 'wrong')).status).toBe(400);
    expect(db.find(/payment_intents/)).toBeUndefined();
  });

  it('ignores other events and finished payments', async () => {
    const calls = gatewayReplies();
    expect((await send({ ...event, event: 'payment.failed' })).status).toBe(200);
    seed(...rules(intent({ status: 'placed' })));
    expect((await send()).status).toBe(200);
    expect(calls).toHaveLength(0);
  });

  it('accepts a flagged order but asks Razorpay to retry a real failure', async () => {
    gatewayReplies();
    seed(...rules(intent(), [/FROM products WHERE id/, [{ ...productRow, stock_quantity: '0' }]]));
    expect((await send()).status).toBe(200);
    seed(...rules(intent(), [/INSERT INTO orders/, broken()]));
    expect((await send()).status).toBe(500);
  });
});

describe('owner follow-up', () => {
  it('lists payments needing a refund', async () => {
    seed([/status IN \('unfulfilled'/, [{ gateway_order_id: 'order_1', amount_paise: 50000, failure_reason: 'sold out' }]]);
    expect((await api().get('/api/admin/payments/attention')).status).toBe(403);
    const res = await api(OWNER).get('/api/admin/payments/attention');
    expect(res.body.payments[0]).toMatchObject({ amount: 500, reason: 'sold out' });
  });
});

describe('refunds', () => {
  const flagged = (over = {}) =>
    intent({ status: 'unfulfilled', gateway_payment_id: 'pay_1', failure_reason: 'sold out', ...over });
  const refund = (user = OWNER) => api(user).post('/api/admin/payments/order_1/refund');
  const razorpayWith = (payment = {}, result = { id: 'rfnd_1', status: 'processed' }) => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, options) => {
      calls.push({ url, ...options });
      const paid = { order_id: 'order_1', amount: 50000, amount_refunded: 0, status: 'captured', ...payment };
      return new Response(JSON.stringify(url.endsWith('/refund') ? result : paid), { status: 200 });
    }));
    return calls;
  };
  const refunds = (calls) => calls.filter((c) => c.url.endsWith('/refund'));

  it('is for the owner only', async () => {
    expect((await refund(CUSTOMER)).status).toBe(403);
    expect((await refund(null)).status).toBe(401);
  });

  it('refunds in full with an idempotency key and records it', async () => {
    seed(...rules(flagged()));
    const calls = razorpayWith();
    expect((await refund()).body).toEqual({ status: 'processed' });
    expect(refunds(calls)[0].url).toContain('/payments/pay_1/refund');
    expect(refunds(calls)[0].headers['X-Refund-Idempotency']).toBe('refund-order_1');
    expect(JSON.parse(refunds(calls)[0].body)).toEqual({ speed: 'normal' });
    expect(db.find(/SET status = 'refunded'/).params).toEqual(['order_1', 'rfnd_1']);
  });

  it('records a refund already made in the dashboard without sending another', async () => {
    seed(...rules(flagged()));
    const calls = razorpayWith({ amount_refunded: 50000, status: 'refunded' });
    expect((await refund()).status).toBe(200);
    expect(refunds(calls)).toHaveLength(0);
  });

  it.each(['created', 'placed', 'refunded'])('refuses a %s payment', async (status) => {
    seed(...rules(flagged({ status })));
    const calls = razorpayWith();
    expect((await refund()).status).toBe(409);
    expect(calls).toHaveLength(0);
  });

  it('keeps the payment on the list when Razorpay fails', async () => {
    seed(...rules(flagged()));
    razorpayWith({}, { id: 'rfnd_1', status: 'failed' });
    expect((await refund()).status).toBe(502);
    expect(db.find(/SET status = 'refunded'/)).toBeUndefined();
  });

  it('never creates an order for a refunded payment', async () => {
    seed(...rules(flagged({ status: 'refunded' })));
    gatewayReplies();
    expect((await api().post('/api/payments/verify').send(signed)).status).toBe(409);
    expect(db.find(/INSERT INTO orders/)).toBeUndefined();
  });
});
