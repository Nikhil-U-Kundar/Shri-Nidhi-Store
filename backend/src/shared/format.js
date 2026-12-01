export const digitsOnly = (value = '') => String(value).replace(/\D/g, '');

export const roundMoney = (value) => Math.round(value * 100) / 100;

export function maskPhone(phone = '') {
  const digits = digitsOnly(phone);
  if (digits.length < 5) return phone || '—';
  return `+91 ${digits.slice(-10, -5)}-XXXXX`;
}

export function formatPhone(phone = '') {
  const digits = digitsOnly(phone);
  if (digits.length >= 10) {
    const d = digits.slice(-10);
    return `+91 ${d.slice(0, 5)}${d.slice(5)}`;
  }
  return phone || '—';
}

export function isSameDay(isoDate, ref = new Date()) {
  const d = new Date(isoDate);
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

export function safeUser(row) {
  if (!row) return null;
  const { password, ...rest } = row;
  return rest;
}

/** "Rice x2, Sugar x1", short enough for the ledger's item column. */
export const itemsLabel = (lines) =>
  lines
    .map((l) => `${l.name} x${l.qty}`)
    .join(', ')
    .slice(0, 250);
