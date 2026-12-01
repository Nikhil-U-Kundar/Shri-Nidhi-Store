import { useCallback } from 'react';
import confetti from 'canvas-confetti';
import { useCart } from '@/entities/cart';
import { useCatalog } from '@/entities/product';
import { useOrders, type Order } from '@/entities/order';
import { useAuth } from '@/entities/user';
import { useToast } from '@/shared/ui/toast';

function celebrate(): void {
  try {
    confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
  } catch {
    /* animation is decorative */
  }
}

/** What happens once the server has saved an order, however it was paid for. */
export function useCompleteOrder() {
  const { clearCart } = useCart();
  const { refreshCatalog } = useCatalog();
  const { setOrders, setActiveTrackingOrderId } = useOrders();
  const { refreshProfile } = useAuth();
  const { addToast } = useToast();

  return useCallback(
    async (order: Order): Promise<Order> => {
      setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]);
      clearCart();
      setActiveTrackingOrderId(order.id);
      await refreshCatalog();
      await refreshProfile();
      celebrate();
      addToast(`Order #${order.id} confirmed!`, 'success');
      return order;
    },
    [setOrders, clearCart, setActiveTrackingOrderId, refreshCatalog, refreshProfile, addToast]
  );
}
