import { Router } from 'express';
import { requireAuth, requireAdmin } from '../../middleware/auth.js';
import * as payments from './payments.service.js';

const router = Router();

/** Public: whether online payment is switched on, and the publishable key id. */
router.get('/payments/config', (_req, res) => {
  res.json(payments.config());
});

router.post('/payments/start', requireAuth, async (req, res) => {
  res.status(201).json(await payments.start(req.body, req.user));
});

router.post('/payments/verify', requireAuth, async (req, res) => {
  res.status(201).json({ order: await payments.verify(req.body, req.user) });
});

/** No sign-in: the signature over the raw body proves it came from Razorpay. */
router.post('/payments/webhook', async (req, res) => {
  await payments.webhook(req.rawBody, req.headers['x-razorpay-signature'], req.body);
  res.json({ ok: true });
});

router.get('/admin/payments/attention', requireAuth, requireAdmin, async (_req, res) => {
  res.json({ payments: await payments.needsAttention() });
});

router.post('/admin/payments/:gatewayOrderId/refund', requireAuth, requireAdmin, async (req, res) => {
  res.json(await payments.refund(req.params.gatewayOrderId));
});

export default router;
