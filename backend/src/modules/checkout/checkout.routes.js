import { Router } from 'express';
import { requireAuth, requireAdmin, optionalAuth } from '../../middleware/auth.js';
import * as checkout from './checkout.service.js';

const router = Router();

router.post('/checkout/steps', optionalAuth, async (req, res) => {
  await checkout.saveStep(req.body, req.user?.id ?? null);
  res.status(201).json({ ok: true });
});

router.get('/admin/checkouts', requireAuth, requireAdmin, async (_req, res) => {
  res.json({ checkouts: await checkout.listCheckouts() });
});

export default router;
