import { Router } from 'express';
import { requireAuth, requireAdmin } from '../../middleware/auth.js';
import * as profile from './profile.service.js';

const router = Router();

router.get('/profile/me', requireAuth, async (req, res) => {
  res.json({ user: await profile.profile(req.user.id) });
});

router.post('/profile/addresses', requireAuth, async (req, res) => {
  res.status(201).json({ address: await profile.addAddress(req.user.id, req.body) });
});

router.delete('/profile/addresses/:id', requireAuth, async (req, res) => {
  await profile.removeAddress(req.params.id, req.user.id);
  res.json({ ok: true });
});

router.get('/admin/customers/lookup', requireAuth, requireAdmin, async (req, res) => {
  res.json({ customer: await profile.lookupCustomer(req.query.phone) });
});

export default router;
