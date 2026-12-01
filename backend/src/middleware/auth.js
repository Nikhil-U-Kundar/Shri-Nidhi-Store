import passport from 'passport';

export const requireAuth = passport.authenticate('jwt', { session: false });

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }
  return next();
}

/** Attach the signed-in user when a valid token is sent; guests continue without one. */
export function optionalAuth(req, res, next) {
  passport.authenticate('jwt', { session: false }, (_err, user) => {
    req.user = user || null;
    next();
  })(req, res, next);
}
