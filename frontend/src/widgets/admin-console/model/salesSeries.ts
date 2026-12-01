export type SalesRange = 'weekly' | 'monthly' | 'yearly';

export interface Sale {
  timestamp: number;
  total: number;
}

export interface SalesPoint {
  label: string;
  value: number;
  count: number;
}

/** Start of the day, month or year that is `back` periods before `now`. */
function periodStart(range: SalesRange, now: Date, back: number): Date {
  if (range === 'weekly') return new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
  if (range === 'monthly') return new Date(now.getFullYear(), now.getMonth() - back, 1);
  return new Date(now.getFullYear() - back, 0, 1);
}

const PERIODS: Record<SalesRange, number> = { weekly: 7, monthly: 6, yearly: 5 };

const LABELS: Record<SalesRange, Intl.DateTimeFormatOptions> = {
  weekly: { weekday: 'short' },
  monthly: { month: 'short' },
  yearly: { year: 'numeric' },
};

/** Sales totalled per day, month or year, oldest first and ending with the current period. */
export function salesSeries(sales: Sale[], range: SalesRange, now = new Date()): SalesPoint[] {
  return Array.from({ length: PERIODS[range] }, (_, i) => {
    const back = PERIODS[range] - 1 - i;
    const start = periodStart(range, now, back);
    const end = periodStart(range, now, back - 1).getTime();
    const inside = sales.filter((s) => s.timestamp >= start.getTime() && s.timestamp < end);
    return {
      label: start.toLocaleDateString('en-IN', LABELS[range]),
      value: inside.reduce((sum, s) => sum + s.total, 0),
      count: inside.length,
    };
  });
}

export const rupees = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;

export const shortRupees = (value: number) =>
  value >= 1000 ? `₹${(value / 1000).toFixed(1).replace(/\.0$/, '')}k` : `₹${Math.round(value)}`;

export function timeAgo(timestamp: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} hr ago`;
  const days = Math.floor(minutes / (24 * 60));
  return days === 1 ? '1 day ago' : `${days} days ago`;
}
