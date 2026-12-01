import { Router } from 'express';
import passport from 'passport';
import { requireAuth } from '../../middleware/auth.js';
import * as auth from './auth.service.js';

const router = Router();

router.post('/login', (req, res, next) => {
  // Support both `login` and legacy `email` field from older clients
  if (req.body && !req.body.login && req.body.email) req.body.login = req.body.email;

  passport.authenticate('local', { session: false }, (err, user, info) => {
    if (err) return next(err);
    if (!user) return res.status(401).json({ message: info?.message || 'Login failed' });

    // One sign-in for everyone: the account's own role decides what it can open.
    const { id, email, name, phone, role } = user;
    return res.json({ token: auth.signToken(user), user: { id, email, name, phone, role } });
  })(req, res, next);
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post('/register', async (req, res) => {
  const result = await auth.register(req.body);
  res.status(201).json({ ...result, message: 'Account created. Use your phone number as password to sign in.' });
});

router.get('/shop-info', (_req, res) => {
  res.json(auth.shopInfo());
});

export default router;
