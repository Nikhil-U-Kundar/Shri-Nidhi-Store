import { Router } from 'express';
import { requireAuth, requireAdmin } from '../../middleware/auth.js';
import * as orders from './orders.service.js';

const router = Router();

router.get('/orders', requireAuth, async (req, res) => {
  res.json({ orders: await orders.listOrders(req.user) });
});

router.get('/orders/:orderNumber', requireAuth, async (req, res) => {
  res.json({ order: await orders.getOrder(req.params.orderNumber, req.user) });
});

router.post('/orders', requireAuth, async (req, res) => {
  res.status(201).json({ order: await orders.placeOrder(req.body, req.user) });
});

router.patch('/orders/:orderNumber/status', requireAuth, requireAdmin, async (req, res) => {
  res.json({ order: await orders.updateStatus(req.params.orderNumber, req.body?.status) });
});

router.post('/checkout/khata', requireAuth, async (req, res) => {
  res.status(201).json(await orders.checkoutToKhata(req.body, req.user));
});

export default router;
