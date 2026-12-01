import { useCallback } from 'react';
import { useCart } from '@/entities/cart';
import { orderApi, type Order } from '@/entities/order';
import { useAuth } from '@/entities/user';
import { errorMessage } from '@/shared/lib/errors';
import { useToast } from '@/shared/ui/toast';
import { useCompleteOrder } from './useCompleteOrder';

export interface OrderRequest {
  deliveryAddress: string;
  deliveryMode: string;
  /** Pre-booked delivery date (YYYY-MM-DD, store time). */
  deliveryDate: string;
  /** Id of the delivery slot chosen from the schedule. */
  deliveryTimeSlot: string;
  paymentMethod: string;
  customerName: string;
  customerPhone: string;
}

const KHATA_METHODS = ['Kirana Khata (Store Credit)', 'Kirana Khata'];

/**
 * Place a cash or khata order. Orders are only confirmed once the server has saved
 * them, so an order the store never receives can't look confirmed to the customer.
 */
export function usePlaceOrder() {
  const { items, totals } = useCart();
  const { isLoggedIn, user, setLoginOpen } = useAuth();
  const completeOrder = useCompleteOrder();
  const { addToast } = useToast();

  return useCallback(
    async (request: OrderRequest): Promise<Order> => {
      if (!isLoggedIn) {
        addToast('Please sign in to place an order', 'info');
        setLoginOpen(true);
        throw new Error('Sign in required');
      }

      const isKhata = KHATA_METHODS.includes(request.paymentMethod);
      if (isKhata && user.khataBalance < totals.finalTotal) {
        addToast(`Insufficient Khata balance (₹${user.khataBalance}). Please choose UPI or COD.`, 'error');
        throw new Error('Insufficient Khata balance');
      }

      try {
        const order = await orderApi.create({
          ...request,
          items: items.map((item) => ({ productId: item.id, qty: item.qty, unit: item.unit })),
        });
        return await completeOrder(order);
      } catch (err) {
        addToast(errorMessage(err, 'Could not place the order. Please try again.'), 'error');
        throw err;
      }
    },
    [isLoggedIn, setLoginOpen, user, totals, items, completeOrder, addToast]
  );
}
