import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useCart } from '@/entities/cart';
import { DELIVERY } from '@/shared/config';
import { useNavigation } from '@/shared/lib/navigation';

/** Phone-only bar pinned to the bottom of the shop, so the basket is always one tap away. */
export function CartBar() {
  const { totals } = useCart();
  const { setCartOpen } = useNavigation();

  if (totals.count === 0) return null;

  const short = Math.max(0, DELIVERY.freeThreshold - totals.subtotal);

  return (
    <>
      {/* Keeps the end of the page from hiding behind the bar. */}
      <div aria-hidden="true" className="h-24 md:hidden" />
      <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="flex w-full cursor-pointer items-center gap-3 bg-emerald-700 px-4 py-3 text-left text-white shadow-2xl shadow-stone-950/30 active:scale-[0.99]"
        >
          <ShoppingBag className="h-5 w-5 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-black tabular-nums">
              {totals.count} {totals.count === 1 ? 'item' : 'items'} · ₹{totals.subtotal}
            </span>
            <span className="block truncate text-[11px] text-emerald-100">
              {short === 0 ? 'Free delivery unlocked' : `Add ₹${short} for free delivery`}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-sm font-bold">
            View cart <ArrowRight className="h-4 w-4" />
          </span>
        </button>
      </div>
    </>
  );
}
