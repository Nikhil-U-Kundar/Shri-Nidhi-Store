import * as addresses from './addresses.repository.js';
import * as ledger from '../ledger/ledger.repository.js';
import { creditEntry, paymentEntry, withRunningDue } from '../ledger/passbook.js';
import * as users from '../users/users.repository.js';
import { HttpError } from '../../shared/errors.js';
import { digitsOnly } from '../../shared/format.js';

const DEFAULT_CREDIT_LIMIT = 10000;

const mapAddress = (row) => ({
  id: row.id,
  title: row.title,
  text: row.text,
  landmark: row.landmark || '',
  pincode: row.pincode || '',
  isDefault: Boolean(row.is_default),
});

/** The storefront's wallet view: a charge lowers the available credit, a payment restores it. */
const walletEntry = (e, limit) => ({
  id: e.id,
  date: new Date(e.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
  timestamp: new Date(e.date).getTime(),
  desc: e.type === 'credit' ? e.description || e.title : e.title,
  type: e.type === 'credit' ? 'debit' : 'credit',
  amount: e.amount,
  balanceAfter: Math.max(0, limit - e.due),
  referenceOrder: e.type === 'credit' ? e.description : undefined,
});

async function khata(user, limit) {
  if (user.role !== 'customer') return { khataBalance: 0, khataLedger: [], balanceDue: 0 };

  const { balanceDue } = await ledger.getUserBalance(user.id);
  const entries = withRunningDue([
    ...(await ledger.credits(user.id)).map(creditEntry),
    // The wallet view shows the note, not the items a payment covered.
    ...(await ledger.payments(user.id)).map((row) => paymentEntry({ ...row, items: '' })),
  ]);
  return {
    khataBalance: Math.max(0, limit - Math.max(0, balanceDue)),
    khataLedger: entries.reverse().map((e) => walletEntry(e, limit)),
    balanceDue,
  };
}

export async function profile(userId) {
  const user = await users.findById(userId);
  if (!user) throw new HttpError(404, 'User not found');
  const khataCreditLimit = Number(user.khata_credit_limit) || DEFAULT_CREDIT_LIMIT;

  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    role: user.role,
    addresses: (await addresses.listForUser(user.id)).map(mapAddress),
    khataCreditLimit,
    ...(await khata(user, khataCreditLimit)),
  };
}

export async function addAddress(userId, body = {}) {
  const { title = 'Home', text, landmark = '', pincode = '', isDefault = false } = body;
  if (!text || !String(text).trim()) throw new HttpError(400, 'Address text is required');
  if (isDefault) await addresses.clearDefault(userId);

  return mapAddress(
    await addresses.insert(userId, {
      title: String(title).trim() || 'Home',
      text: String(text).trim(),
      landmark: String(landmark || '').trim(),
      pincode: String(pincode || '').trim(),
      isDefault: Boolean(isDefault),
    })
  );
}

export async function removeAddress(id, userId) {
  if (!(await addresses.removeForUser(id, userId))) throw new HttpError(404, 'Address not found');
}

export async function lookupCustomer(rawPhone) {
  const phone = digitsOnly(rawPhone || '').slice(-10);
  if (phone.length < 10) throw new HttpError(400, 'Enter a 10-digit phone');
  const user = await users.findCustomerByPhoneSuffix(phone);
  if (!user) throw new HttpError(404, 'No customer found for this phone');
  const { balanceDue } = await ledger.getUserBalance(user.id);
  return { id: user.id, name: user.name, phone: user.phone, email: user.email, balanceDue };
}
