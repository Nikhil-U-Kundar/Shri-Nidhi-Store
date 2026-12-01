import passport from 'passport';
import { Strategy as LocalStrategy } from 'passport-local';
import { Strategy as JwtStrategy, ExtractJwt } from 'passport-jwt';
import bcrypt from 'bcryptjs';
import * as users from '../modules/users/users.repository.js';
import { digitsOnly, safeUser } from '../shared/format.js';
import { jwtSecret } from './env.js';

export function configurePassport() {
  passport.use(
    new LocalStrategy(
      { usernameField: 'login', passwordField: 'password', passReqToCallback: true },
      async (req, login, password, done) => {
        try {
          const role = req.body.role || 'customer';
          const loginValue = String(login || '').trim();

          const user =
            role === 'admin' || loginValue.includes('@')
              ? await users.findByEmail(loginValue)
              : await users.findByPhoneDigits(digitsOnly(loginValue));

          if (!user || !(await bcrypt.compare(password, user.password))) {
            return done(null, false, {
              message: role === 'admin' ? 'Invalid email or password' : 'Invalid phone number or password',
            });
          }
          return done(null, safeUser(user));
        } catch (err) {
          return done(err);
        }
      }
    )
  );

  passport.use(
    new JwtStrategy(
      { jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), secretOrKey: jwtSecret() },
      async (payload, done) => {
        try {
          const user = await users.findById(payload.id);
          if (!user) return done(null, false);
          return done(null, safeUser(user));
        } catch (err) {
          return done(err, false);
        }
      }
    )
  );
}
