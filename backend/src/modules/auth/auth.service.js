import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import * as users from '../users/users.repository.js';
import { jwtSecret, shopOwnerName, shopOwnerPhone } from '../../config/env.js';
import { HttpError } from '../../shared/errors.js';
import { digitsOnly } from '../../shared/format.js';

const ALREADY_REGISTERED = 'Phone number already registered. Please sign in instead.';

export function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email, role: user.role }, jwtSecret(), { expiresIn: '7d' });
}

export async function register({ name, phone } = {}) {
  if (!name || !String(name).trim()) throw new HttpError(400, 'Username is required');

  const phoneDigits = digitsOnly(phone);
  if (phoneDigits.length < 10) throw new HttpError(400, 'Enter a valid 10-digit phone number');
  if (await users.findByPhoneDigits(phoneDigits)) throw new HttpError(409, ALREADY_REGISTERED);

  try {
    // Password is the phone number itself.
    const user = await users.insertCustomer({
      email: `${phoneDigits}@phone.local`,
      passwordHash: await bcrypt.hash(phoneDigits, 10),
      name: String(name).trim(),
      phone: phoneDigits,
    });
    return { token: signToken(user), user };
  } catch (err) {
    // Two sign-ups for one number at once: the unique index decides.
    if (err.code === '23505') throw new HttpError(409, ALREADY_REGISTERED);
    throw err;
  }
}

export const shopInfo = () => ({
  name: 'Shree Nidhi Store',
  subtitle: 'Village Ledger Passbook',
  ownerName: shopOwnerName(),
  ownerPhone: shopOwnerPhone(),
  isOpen: true,
  verified: true,
});
