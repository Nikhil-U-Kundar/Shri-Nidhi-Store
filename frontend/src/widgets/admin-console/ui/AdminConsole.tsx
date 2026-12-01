import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, BarChart3, BookOpen, Boxes, CreditCard, FileText, House, LogOut, Menu, Package, ShoppingBag } from 'lucide-react';
import { useAuth } from '@/entities/user';
import { useCatalog } from '@/entities/product';
import { useOrders } from '@/entities/order';
import { paymentApi } from '@/entities/payment';
import { LOW_STOCK_THRESHOLD } from '@/shared/config';
import { useNavigation, type AdminTab } from '@/shared/lib/navigation';
import { SideDrawer } from '@/shared/ui/SideDrawer';
import { BuildBadge } from '@/shared/ui/BuildBadge';
import { OverviewTab } from './OverviewTab';
import { OrdersTab } from './OrdersTab';
import { CatalogTab } from './CatalogTab';
import { KhataTab } from './KhataTab';
import { InventoryTab } from './InventoryTab';
import { ReportsTab } from './ReportsTab';
import { PaymentsTab } from './PaymentsTab';

interface NavItem {
  id: AdminTab;
  label: string;
  icon: typeof Boxes;
  badge?: { value: number; tone: 'amber' | 'red' };
}

interface AdminConsoleProps {
  /** Counter billing screen, supplied by the page. */
  billing: ReactNode;
}

/** Shop-owner console: a sidebar on desktop, and the same hamburger menu as the storefront on phones. */
export function AdminConsole({ billing }: AdminConsoleProps) {
  const { user, logout } = useAuth();
  const { products } = useCatalog();
  const { orders } = useOrders();
  const { adminTab: tab, setAdminTab: setTab } = useNavigation();
  const [isMenuOpen, setMenuOpen] = useState(false);

  const [toRefund, setToRefund] = useState(0);
  useEffect(() => {
    paymentApi
      .flagged()
      .then((list) => setToRefund(list.filter((p) => p.status === 'unfulfilled').length))
      .catch(() => {
        /* the payments tab reports load failures */
      });
  }, [tab]);

  const pendingOrders = orders.filter((o) => o.status !== 'Delivered').length;
  const lowStockCount = products.filter((p) => p.stock <= LOW_STOCK_THRESHOLD).length;

  const items: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: House },
    { id: 'orders', label: 'Orders Pipeline', icon: Package, badge: { value: pendingOrders, tone: 'amber' } },
    { id: 'products', label: 'Catalog (CRUD)', icon: Boxes },
    { id: 'khata', label: 'Khata / Udhar Ledger', icon: BookOpen },
    { id: 'inventory', label: 'Stock & Low Alerts', icon: AlertTriangle, badge: { value: lowStockCount, tone: 'red' } },
    { id: 'reports', label: 'Sales Reports', icon: BarChart3 },
    { id: 'billing', label: 'Counter Billing (POS)', icon: FileText },
    { id: 'payments', label: 'Payments & Refunds', icon: CreditCard, badge: { value: toRefund, tone: 'red' } },
  ];

  const initials = user.name ? user.name.charAt(0).toUpperCase() : 'S';

  const choose = (next: AdminTab) => {
    setTab(next);
    setMenuOpen(false);
  };

  /** Navigation buttons. `onDark` styles them for the desktop sidebar; otherwise for the white phone drawer. */
  const navButtons = (onPick: (next: AdminTab) => void, onDark: boolean) =>
    items.map(({ id, label, icon: Icon, badge }) => {
      const isActive = tab === id;
      const idle = onDark ? 'text-stone-200 hover:bg-white/10' : 'text-stone-800 hover:bg-stone-100';
      return (
        <button
          key={id}
          type="button"
          onClick={() => onPick(id)}
          aria-current={isActive ? 'page' : undefined}
          className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
            isActive ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-lg shadow-emerald-600/30' : idle
          }`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{label}</span>
          </span>
          {badge && badge.value > 0 && (
            <span className={`shrink-0 rounded-full px-1.5 py-px text-[10px] font-black ${badge.tone === 'amber' ? 'bg-amber-400 text-stone-950' : 'bg-red-500 text-white'}`}>
              {badge.value}
            </span>
          )}
        </button>
      );
    });

  return (
    <div className="admin-glass flex min-h-screen flex-col text-stone-900 md:flex-row">
      {/* Phone top bar: brand and the hamburger that opens the admin menu. */}
      <header className="glass-dark sticky top-0 z-40 flex items-center gap-3 border-b border-stone-800 bg-stone-900 px-3 py-2.5 text-white md:hidden">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-expanded={isMenuOpen}
          aria-controls="admin-menu"
          aria-label="Open admin menu"
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stone-700 hover:bg-stone-800"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-black tracking-tight">Sri Nidhi Store Admin</p>
          <p className="text-[10px] font-bold tracking-wider text-emerald-400 uppercase">{items.find((i) => i.id === tab)?.label}</p>
        </div>
      </header>

      {isMenuOpen && (
        <SideDrawer id="admin-menu" label="Admin menu" onClose={() => setMenuOpen(false)}>
          <nav aria-label="Admin sections" className="space-y-1 p-3">
            {navButtons(choose, false)}
          </nav>
          <div className="mt-auto border-t border-stone-100 p-3">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                logout();
              }}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-3 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </SideDrawer>
      )}

      {/* Desktop sidebar. */}
      <aside className="glass-dark hidden w-64 shrink-0 flex-col justify-between gap-4 text-stone-300 md:sticky md:top-0 md:flex md:h-screen md:overflow-y-auto">
        <div>
          <div className="flex items-center gap-3 px-6 pt-6 pb-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-emerald-600 text-white shadow-lg">
              <ShoppingBag className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg leading-tight font-extrabold text-white">Sri Nidhi</h1>
              <p className="text-xs text-stone-300">Store Admin</p>
              <p className="mt-1 flex items-center gap-1.5 text-[10px] text-stone-300">
                <span className="h-2 w-2 rounded-full bg-green-400" /> Online
              </p>
            </div>
          </div>
          <nav aria-label="Admin sections desktop" className="space-y-1 px-3">
            {navButtons(setTab, true)}
          </nav>
        </div>

        <div className="space-y-3 p-3">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="text-sm font-bold text-white">Grow Your Store</p>
            <p className="text-[11px] text-stone-300">Track. Manage. Sell.</p>
            <button
              type="button"
              onClick={() => setTab('reports')}
              className="mt-3 flex cursor-pointer items-center gap-1.5 bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500"
            >
              See performance <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">{initials}</div>
            <div className="min-w-0 flex-1 text-xs">
              <p className="truncate font-bold text-white">{user.name || 'Shop Owner'}</p>
              <p className="truncate text-[10px] text-stone-400">{user.email || 'Admin'}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign Out"
              title="Sign Out"
              className="shrink-0 cursor-pointer p-2 text-stone-300 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-4 sm:p-6 md:h-screen md:overflow-y-auto lg:p-8">
        {tab === 'dashboard' && <OverviewTab />}
        {tab === 'orders' && <OrdersTab />}
        {tab === 'products' && <CatalogTab />}
        {tab === 'khata' && <KhataTab />}
        {tab === 'inventory' && <InventoryTab />}
        {tab === 'reports' && <ReportsTab />}
        {tab === 'billing' && billing}
        {tab === 'payments' && <PaymentsTab onChange={setToRefund} />}
        <BuildBadge className="pt-8" />
      </main>
    </div>
  );
}
