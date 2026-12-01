import bcrypt from 'bcryptjs';
import * as ledger from './ledger.repository.js';
import { creditEntry, paymentEntry, withRunningDue } from './passbook.js';
import * as users from '../users/users.repository.js';
import { storeDate } from '../schedule/schedule.service.js';
import { shopOwnerName } from '../../config/env.js';
import { HttpError } from '../../shared/errors.js';
import { digitsOnly, formatPhone, isSameDay, maskPhone, roundMoney } from '../../shared/format.js';

const STORE_NAME = 'Shree Nidhi Store';
const customerNotFound = () => new HttpError(404, 'Customer not found');

const initialsFrom = (name = '') =>
  name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

async function daysPending(userId) {
  const oldest = await ledger.oldestCreditDate(userId);
  if (!oldest) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(oldest).getTime()) / (1000 * 60 * 60 * 24)));
}

async function lastActivity(userId) {
  const all = [
    ...(await ledger.credits(userId)).map((row) => ({ ...row, kind: 'credit' })),
    ...(await ledger.payments(userId)).map((row) => ({ ...row, kind: 'paid' })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));
  if (!all.length) return { text: 'No activity yet', type: 'none' };

  const latest = all[0];
  if (latest.kind === 'paid') {
    const mode = (latest.payment_mode || 'cash').toUpperCase();
    const when = isSameDay(latest.date) ? 'Today' : new Date(latest.date).toLocaleDateString('en-IN');
    return {
      text: `Recent: Received ₹${Number(latest.amount).toLocaleString('en-IN')} via ${mode} (${when} • Paid)`,
      type: 'paid',
    };
  }
  return {
    text: `Pending for ${await daysPending(userId)} days • ${String(latest.grocery_item || 'Credit').slice(0, 24)}...`,
    type: 'pending',
  };
}

export async function summary() {
  const customers = await users.listCustomerIds();
  let totalOutstanding = 0;
  let pendingCount = 0;
  for (const customer of customers) {
    const { balanceDue } = await ledger.getUserBalance(customer.id);
    totalOutstanding += Math.max(0, balanceDue);
    if (balanceDue > 0) pendingCount += 1;
  }
  return {
    totalOutstanding: roundMoney(totalOutstanding),
    customerCount: customers.length,
    pendingCount,
    todayReceived: await ledger.receivedToday(),
    todayCredit: await ledger.creditGivenToday(),
  };
}

export async function listCustomers({ q, filter }) {
  let customers = await users.listCustomers();
  if (q) {
    customers = customers.filter(
      (u) => u.name.toLowerCase().includes(q) || String(u.phone).includes(q) || u.email.toLowerCase().includes(q)
    );
  }

  let list = [];
  for (const u of customers) {
    const bal = await ledger.getUserBalance(u.id);
    const activity = await lastActivity(u.id);
    list.push({
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      phoneMasked: maskPhone(u.phone),
      phoneFormatted: formatPhone(u.phone),
      balanceDue: bal.balanceDue,
      totalPaid: bal.totalPaid,
      totalCredit: bal.totalCredit,
      status: bal.balanceDue > 0 ? 'pending' : 'clear',
      recentActivity: activity.text,
      activityType: activity.type,
      daysPending: await daysPending(u.id),
      initials: initialsFrom(u.name),
    });
  }

  if (filter === 'pending' || filter === 'clear') list = list.filter((c) => c.status === filter);
  list.sort((a, b) => b.balanceDue - a.balanceDue);
  return list;
}

export async function createCustomer({ name, email, phone, password = 'password123' } = {}) {
  if (!name || !email) throw new HttpError(400, 'Name and email are required');
  if (await users.findByEmail(email)) throw new HttpError(409, 'Customer email already exists');
  return users.insertCustomer({
    email,
    passwordHash: await bcrypt.hash(password, 10),
    name,
    phone: phone || '',
  });
}

/** A customer record the viewer is allowed to see: their own, or any for the owner. */
async function visibleCustomer(id, viewer) {
  const user = await users.findById(id);
  if (!user || user.role !== 'customer') throw customerNotFound();
  if (viewer.role !== 'admin' && viewer.id !== user.id) throw new HttpError(403, 'Forbidden');
  return user;
}

export async function customerBalance(id, viewer) {
  const user = await visibleCustomer(id, viewer);
  const bal = await ledger.getUserBalance(user.id);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    phoneFormatted: formatPhone(user.phone),
    phoneMasked: maskPhone(user.phone),
    initials: initialsFrom(user.name),
    verified: true,
    balanceDue: bal.balanceDue,
    totalPaid: bal.totalPaid,
    totalCredit: bal.totalCredit,
  };
}

export async function passbook(id, viewer) {
  const user = await visibleCustomer(id, viewer);
  const entries = withRunningDue([
    ...(await ledger.credits(user.id)).map(creditEntry),
    ...(await ledger.payments(user.id)).map(paymentEntry),
  ]).map(({ due, ...entry }) => ({ ...entry, balanceAfter: due }));
  const bal = await ledger.getUserBalance(user.id);

  return {
    customer: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      phoneFormatted: formatPhone(user.phone),
      initials: initialsFrom(user.name),
    },
    summary: { balanceDue: bal.balanceDue, totalPaid: bal.totalPaid, totalCredit: bal.totalCredit },
    entries: entries.reverse(),
  };
}

/**
 * Optional owner-chosen entry date (YYYY-MM-DD, store time). Entries are stamped at noon IST
 * so the calendar day is stable; future dates are refused. Absent date means "now".
 */
function entryInstant(value) {
  if (value === undefined || value === null || value === '') return null;
  const day = String(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpError(400, 'Date must be YYYY-MM-DD');
  const instant = new Date(`${day}T12:00:00+05:30`);
  if (Number.isNaN(instant.getTime()) || storeDate(instant) !== day) throw new HttpError(400, 'Enter a valid date');
  if (day > storeDate(new Date())) throw new HttpError(400, 'Entry date cannot be in the future');
  return instant.toISOString();
}

async function checkEntry({ userId, amount, date }) {
  if (!userId || !amount || Number(amount) <= 0) throw new HttpError(400, 'Valid userId and amount required');
  const at = entryInstant(date);
  if (!(await users.findCustomerById(userId))) throw customerNotFound();
  return at;
}

export async function recordCredit(body = {}) {
  const at = await checkEntry(body);
  const { userId, amount, groceryItem, note, paymentMode = 'credit' } = body;
  const entry = await ledger.addCredit({
    userId,
    item: groceryItem || note || 'Credit purchase',
    amount: Number(amount),
    note: note || 'Give Credit',
    paymentMode,
    at,
  });
  return { entry, balance: await ledger.getUserBalance(userId) };
}

export async function recordPayment(body = {}) {
  const at = await checkEntry(body);
  const { userId, amount, note, paymentMode = 'cash' } = body;
  const entry = await ledger.addPayment({
    userId,
    amount: Number(amount),
    note: note || 'Payment received',
    paymentMode,
    at,
    items: String(body.items || '').trim().slice(0, 500),
  });
  return { entry, balance: await ledger.getUserBalance(userId) };
}

/** Build SMS and WhatsApp links the owner can open to remind a customer. */
export async function reminder(id) {
  const user = await users.findCustomerById(id);
  if (!user) throw customerNotFound();
  const phone = digitsOnly(user.phone || '');
  if (phone.length < 10) throw new HttpError(400, 'Customer has no valid phone number');

  const { balanceDue } = await ledger.getUserBalance(user.id);
  const message =
    `Namaste ${user.name}, reminder from ${STORE_NAME}. ` +
    `Your outstanding due is ₹${Number(balanceDue).toLocaleString('en-IN')}. ` +
    `Please pay soon. - ${shopOwnerName()}`;
  const waPhone = phone.length === 10 ? `91${phone}` : phone;

  console.log(`[reminder] to ${phone}: ${message}`);

  return {
    ok: true,
    customerId: user.id,
    customerName: user.name,
    phone,
    message,
    smsHref: `sms:${phone}?body=${encodeURIComponent(message)}`,
    whatsappHref: `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`,
  };
}
