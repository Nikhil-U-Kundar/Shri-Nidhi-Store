import { Router } from 'express';
import { requireAuth, requireAdmin } from '../../middleware/auth.js';
import * as ledger from './ledger.service.js';

const router = Router();
const owner = [requireAuth, requireAdmin];

router.get('/admin/summary', owner, async (_req, res) => {
  res.json(await ledger.summary());
});

router.get('/admin/customers', owner, async (req, res) => {
  const customers = await ledger.listCustomers({
    q: String(req.query.q || '').toLowerCase().trim(),
    filter: String(req.query.filter || 'all'),
  });
  res.json({ customers, total: customers.length });
});

router.post('/admin/customers', owner, async (req, res) => {
  res.status(201).json({ customer: await ledger.createCustomer(req.body) });
});

router.get('/customers/:id', requireAuth, async (req, res) => {
  res.json({ customer: await ledger.customerBalance(req.params.id, req.user) });
});

router.get('/customers/:id/passbook', requireAuth, async (req, res) => {
  res.json(await ledger.passbook(req.params.id, req.user));
});

router.post('/transactions/credit', owner, async (req, res) => {
  res.status(201).json(await ledger.recordCredit(req.body));
});

router.post('/transactions/payment', owner, async (req, res) => {
  res.status(201).json(await ledger.recordPayment(req.body));
});

router.post('/customers/:id/reminder', owner, async (req, res) => {
  res.json(await ledger.reminder(req.params.id));
});

export default router;
