/** Turning khata rows into passbook entries. Pure functions, shared by the ledger and the profile. */
import { roundMoney } from '../../shared/format.js';

const PAYMENT_TITLES = { upi: 'UPI Payment Received', bank: 'Bank Transfer Received' };

export const creditEntry = (r) => ({
  id: r.id,
  type: 'credit',
  title: r.note || 'Grocery Purchase',
  description: r.grocery_item,
  amount: Number(r.amount),
  date: r.date,
  payment_mode: r.payment_mode,
  note: r.note,
});

export const paymentEntry = (r) => ({
  id: r.id,
  type: 'payment',
  title: PAYMENT_TITLES[r.payment_mode] || 'Cash Paid at Counter',
  description: r.items || r.note || 'Payment received',
  items: r.items || '',
  amount: Number(r.amount),
  date: r.date,
  payment_mode: r.payment_mode,
  note: r.note,
});

/** Oldest first, each entry carrying the amount owed after it. */
export function withRunningDue(entries) {
  let due = 0;
  return [...entries]
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .map((entry) => {
      due = roundMoney(due + (entry.type === 'credit' ? entry.amount : -entry.amount));
      return { ...entry, due };
    });
}
