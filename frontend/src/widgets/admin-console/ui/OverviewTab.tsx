import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  LayoutGrid,
  Package,
  ReceiptText,
  ShoppingBag,
  ShoppingCart,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/entities/user';
import { useCatalog } from '@/entities/product';
import { useOrders } from '@/entities/order';
import { useBilling } from '@/entities/bill';
import { khataApi, type KhataCustomer } from '@/entities/khata';
import { LOW_STOCK_THRESHOLD } from '@/shared/config';
import { useNavigation } from '@/shared/lib/navigation';
import { AddProductDialog } from '@/features/product-admin';
import { rupees, salesSeries, timeAgo } from '../model/salesSeries';
import { SalesChart } from './SalesChart';

const CARD = 'rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5';

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values, 1);
  const points = values.map((v, i) => `${(i * 60) / (values.length - 1)},${22 - (v / max) * 20}`).join(' ');
  return (
    <svg aria-hidden="true" viewBox="0 0 60 24" className="hidden h-6 w-16 shrink-0 self-end sm:block">
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

interface StatCardProps {
  label: string;
  value: string | number;
  note: string;
  icon: LucideIcon;
  iconClass: string;
  trend?: { values: number[]; color: string };
}

function StatCard({ label, value, note, icon: Icon, iconClass, trend }: StatCardProps) {
  return (
    <div className={`${CARD} space-y-2`}>
      <div className="flex items-center gap-3">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white ${iconClass}`}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold text-stone-600">{label}</p>
          <p className="text-xl font-black text-stone-900 tabular-nums sm:text-2xl">{value}</p>
        </div>
        {trend && <Sparkline {...trend} />}
      </div>
      <p className="text-[11px] text-stone-500">{note}</p>
    </div>
  );
}

export function OverviewTab() {
  const { user } = useAuth();
  const { products } = useCatalog();
  const { orders } = useOrders();
  const { bills } = useBilling();
  const { setAdminTab } = useNavigation();
  const [showAddProduct, setShowAddProduct] = useState(false);

  const [customers, setCustomers] = useState<KhataCustomer[] | null>(null);
  useEffect(() => {
    khataApi
      .customers()
      .then((list) => setCustomers(list ?? []))
      .catch(() => {
        /* the card shows a dash; the khata tab reports load failures */
      });
  }, []);

  const sales = [...orders, ...bills];
  const week = salesSeries(sales, 'weekly');
  const today = week[6];
  const yesterday = week[5];
  const change = yesterday.value ? Math.round(((today.value - yesterday.value) / yesterday.value) * 100) : null;
  const salesNote =
    change === null ? `Sales today: ${today.count}` : `${change >= 0 ? '↑' : '↓'} ${Math.abs(change)}% vs yesterday`;

  const pendingOrders = orders.filter((o) => o.status !== 'Delivered').length;
  const lowStockCount = products.filter((p) => p.stock <= LOW_STOCK_THRESHOLD).length;
  const owing = customers?.filter((c) => c.balanceDue > 0) ?? [];
  const khataTotal = owing.reduce((sum, c) => sum + c.balanceDue, 0);

  const activity = [
    ...orders.map((o) => ({
      key: `order-${o.id}`,
      at: o.timestamp,
      text: `Order #${o.id} · ${rupees(o.total)}`,
      icon: ShoppingCart,
      tone: 'bg-green-100 text-green-600',
    })),
    ...bills.map((b) => ({
      key: `bill-${b.id}`,
      at: b.timestamp,
      text: `Counter bill ${b.billNumber} · ${rupees(b.total)}`,
      icon: ReceiptText,
      tone: 'bg-emerald-100 text-emerald-600',
    })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 4);

  const actions = [
    { label: 'Add Product', icon: ShoppingCart, tile: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-600', run: () => setShowAddProduct(true) },
    { label: 'Manage Orders', icon: Package, tile: 'bg-green-50 text-green-700', dot: 'bg-green-500', run: () => setAdminTab('orders') },
    { label: 'View Reports', icon: BarChart3, tile: 'bg-violet-50 text-violet-700', dot: 'bg-violet-500', run: () => setAdminTab('reports') },
    { label: 'Manage Customers', icon: Users, tile: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500', run: () => setAdminTab('khata') },
  ];

  const alerts = pendingOrders + lowStockCount;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-stone-800">Welcome back! 👋</p>
          <h2 className="mt-1 text-xl font-black tracking-tight text-stone-900 sm:text-2xl">Store Operations Command Center</h2>
          <p className="text-xs text-stone-500">Live metrics, stock levels and delivery dispatch</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setAdminTab(pendingOrders ? 'orders' : 'inventory')}
            aria-label={`${alerts} alerts`}
            className="relative flex h-10 w-10 cursor-pointer items-center justify-center border border-stone-200 bg-white text-stone-900 shadow-sm"
          >
            <Bell className="h-5 w-5" />
            {alerts > 0 && (
              <span className="absolute -top-1.5 -right-1.5 rounded-full bg-red-500 px-1.5 text-[10px] font-black text-white">{alerts}</span>
            )}
          </button>
          <span aria-hidden="true" className="hidden h-10 w-10 items-center justify-center rounded-full bg-stone-800 text-sm font-bold text-white sm:flex">
            {(user.name || 'S').charAt(0).toUpperCase()}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Today's Store Sales"
          value={rupees(today.value)}
          note={salesNote}
          icon={ShoppingBag}
          iconClass="bg-emerald-600"
          trend={{ values: week.map((d) => d.value), color: '#0d6efd' }}
        />
        <StatCard
          label="Pending Orders"
          value={pendingOrders}
          note="Awaiting packing / rider dispatch"
          icon={Package}
          iconClass="bg-green-500"
          trend={{ values: salesSeries(orders, 'weekly').map((d) => d.count), color: '#22c55e' }}
        />
        <StatCard
          label="Low Stock Alerts"
          value={lowStockCount}
          note={lowStockCount ? 'Needs distributor reorder' : 'No stock shortage'}
          icon={AlertTriangle}
          iconClass="bg-amber-500"
        />
        <StatCard
          label="Total Khata Credit"
          value={customers ? rupees(khataTotal) : '—'}
          note={customers ? `Customers with dues: ${owing.length}` : 'Khata balances not loaded'}
          icon={Wallet}
          iconClass="bg-violet-500"
        />
      </div>

      <SalesChart sales={sales} />

      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-[1.4fr_1.5fr_1fr]">
        <section className={`${CARD} space-y-3`}>
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-stone-900">
              <Zap className="h-4 w-4 text-emerald-600" /> Recent Activity
            </h3>
            <button type="button" onClick={() => setAdminTab('orders')} className="flex cursor-pointer items-center gap-1 text-[11px] font-bold text-emerald-600">
              View All <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          {activity.length === 0 ? (
            <p className="text-xs text-stone-500">No orders or bills yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {activity.map(({ key, at, text, icon: Icon, tone }) => (
                <li key={key} className="flex items-center gap-2.5 text-xs">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${tone}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-stone-800">{text}</span>
                  <span className="shrink-0 text-[11px] text-stone-500">{timeAgo(at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${CARD} space-y-3`}>
          <h3 className="flex items-center gap-2 text-sm font-bold text-stone-900">
            <LayoutGrid className="h-4 w-4 text-emerald-600" /> Quick Actions
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {actions.map(({ label, icon: Icon, tile, dot, run }) => (
              <button key={label} type="button" onClick={run} className={`flex cursor-pointer flex-col items-center gap-2 px-2 py-4 text-center text-[11px] font-bold transition hover:brightness-95 ${tile}`}>
                <span className={`flex h-9 w-9 items-center justify-center rounded-full text-white ${dot}`}>
                  <Icon className="h-4 w-4" />
                </span>
                {label}
              </button>
            ))}
          </div>
        </section>

        {/* Not a .bg-white card, so the glass styles leave its gradient alone. */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-700 to-stone-900 p-5 text-white shadow-sm lg:col-span-2 2xl:col-span-1">
          <h3 className="text-base leading-snug font-black">Boost Your Sales Today!</h3>
          <p className="mt-2 max-w-48 text-[11px] text-emerald-100">Keep shelves stocked and follow up on khata dues.</p>
          <button type="button" onClick={() => setAdminTab('khata')} className="mt-4 flex cursor-pointer items-center gap-1.5 bg-white px-3 py-1.5 text-[11px] font-bold text-stone-900">
            <BookOpen className="h-3 w-3" /> Open Khata
          </button>
          <ShoppingCart aria-hidden="true" className="absolute -right-2 -bottom-2 h-24 w-24 text-white/20" />
        </section>
      </div>

      {showAddProduct && <AddProductDialog onClose={() => setShowAddProduct(false)} />}
    </div>
  );
}
