import { Router } from 'express';
import { requireAuth, requireAdmin } from '../../middleware/auth.js';
import * as bills from './bills.service.js';

const router = Router();
const owner = [requireAuth, requireAdmin];

router.get('/bills', owner, async (_req, res) => {
  res.json({ bills: await bills.listBills() });
});

router.post('/bills', owner, async (req, res) => {
  res.status(201).json({ bill: await bills.createBill(req.body, req.user) });
});

router.delete('/bills/:id', owner, async (req, res) => {
  await bills.deleteBill(req.params.id);
  res.json({ ok: true });
});

export default router;
