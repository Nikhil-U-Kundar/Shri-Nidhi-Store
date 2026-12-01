import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { rupees, salesSeries, shortRupees, type Sale, type SalesRange } from '../model/salesSeries';

const RANGES: { id: SalesRange; label: string; title: string; hint: string }[] = [
  { id: 'weekly', label: 'Weekly', title: '7-Day', hint: 'Daily sales for the last 7 days' },
  { id: 'monthly', label: 'Monthly', title: '6-Month', hint: 'Monthly sales for the last 6 months' },
  { id: 'yearly', label: 'Yearly', title: '5-Year', hint: 'Yearly sales for the last 5 years' },
];

const WIDTH = 900;
const TOP = 25;
const BASE = 165;

export function SalesChart({ sales }: { sales: Sale[] }) {
  const [range, setRange] = useState<SalesRange>('weekly');
  const { title, hint, label } = RANGES.find((r) => r.id === range)!;
  const series = salesSeries(sales, range);
  const total = series.reduce((sum, p) => sum + p.value, 0);
  const max = Math.max(...series.map((p) => p.value), 1000);
  const points = series.map((p, i) => ({
    ...p,
    x: 55 + (i * (WIDTH - 90)) / (series.length - 1),
    y: BASE - (p.value / max) * (BASE - TOP),
  }));
  const line = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <BarChart3 className="h-5 w-5 text-emerald-600" />
          <div>
            <h3 className="text-sm font-bold text-stone-900">{title} Mandi Sales Trajectory (₹ INR)</h3>
            <p className="text-xs text-stone-500">{hint}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex gap-1">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRange(r.id)}
                aria-pressed={range === r.id}
                className={`cursor-pointer px-3 py-1.5 text-[11px] font-bold transition ${
                  range === r.id ? 'bg-emerald-600 text-white shadow' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <span className="rounded-full bg-green-50 px-3 py-1 text-[11px] font-bold text-green-700">
            {label} Total {rupees(total)}
          </span>
        </div>
      </div>

      <svg className="h-auto w-full overflow-visible" viewBox={`0 0 ${WIDTH} 195`} role="img" aria-label={`${title} sales trend`}>
        <defs>
          <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0d6efd" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#0d6efd" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((step) => {
          const y = BASE - step * (BASE - TOP);
          return (
            <g key={step}>
              <line x1="35" y1={y} x2={WIDTH} y2={y} stroke="#e6eefb" />
              <text x="0" y={y + 3} fontSize="9" fill="#5d6c8f">
                {shortRupees(max * step)}
              </text>
            </g>
          );
        })}
        <polygon points={`${points[0].x},${BASE} ${line} ${points[points.length - 1].x},${BASE}`} fill="url(#salesFill)" />
        <polyline points={line} fill="none" stroke="#0d6efd" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((p) => (
          <g key={p.label}>
            <circle cx={p.x} cy={p.y} r="4.5" fill="#0d6efd" stroke="#ffffff" strokeWidth="2" />
            <text x={p.x} y={p.y - 10} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0c1c47">
              {shortRupees(p.value)}
            </text>
            <text x={p.x} y="188" textAnchor="middle" fontSize="10" fontWeight="600" fill="#5d6c8f">
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </section>
  );
}
