import { useCallback, useEffect, useState } from 'react';
import { useCart } from '@/entities/cart';
import type { Order } from '@/entities/order';
import { openRazorpayCheckout, paymentApi, PaymentCancelled, type PaymentProof } from '@/entities/payment';
import { useAuth } from '@/entities/user';
import { STORE } from '@/shared/config';
import { errorMessage } from '@/shared/lib/errors';
import { useToast } from '@/shared/ui/toast';
import { useCompleteOrder } from './useCompleteOrder';
import type { OrderRequest } from './usePlaceOrder';

export type PaymentOutcome =
  | { status: 'ordered'; order: Order }
  /** No money was taken; the shopper can try again. */
  | { status: 'not-paid' }
  /** Money was taken but the order is not confirmed; they must not pay again. */
  | { status: 'unconfirmed' };

/** Pay with UPI or card through Razorpay. `checkNow` asks the server whether this is switched on. */
export function useOnlinePayment(checkNow: boolean) {
  const [isAvailable, setAvailable] = useState<boolean | null>(null);
  const { items } = useCart();
  const { isLoggedIn, setLoginOpen } = useAuth();
  const completeOrder = useCompleteOrder();
  const { addToast } = useToast();

  useEffect(() => {
    if (!checkNow) return;
    let active = true;
    paymentApi
      .config()
      .then((config) => active && setAvailable(Boolean(config.enabled)))
      .catch(() => active && setAvailable(false));
    return () => {
      active = false;
    };
  }, [checkNow]);

  const pay = useCallback(
    async (request: OrderRequest): Promise<PaymentOutcome> => {
      if (!isLoggedIn) {
        addToast('Please sign in to place an order', 'info');
        setLoginOpen(true);
        return { status: 'not-paid' };
      }

      let proof: PaymentProof;
      try {
        const start = await paymentApi.start({
          ...request,
          items: items.map((item) => ({ productId: item.id, qty: item.qty, unit: item.unit })),
        });
        proof = await openRazorpayCheckout(start, {
          name: request.customerName,
          phone: request.customerPhone,
        });
      } catch (err) {
        const cancelled = err instanceof PaymentCancelled;
        addToast(errorMessage(err, 'Could not start the payment'), cancelled ? 'info' : 'error');
        return { status: 'not-paid' };
      }

      try {
        const order = await completeOrder(await paymentApi.verify(proof));
        return { status: 'ordered', order };
      } catch (err) {
        addToast(
          `${errorMessage(err, 'Could not confirm the order')} Do not pay again. Check My Orders or call ${STORE.phoneDisplay} with payment ${proof.razorpay_payment_id}.`,
          'error'
        );
        return { status: 'unconfirmed' };
      }
    },
    [isLoggedIn, setLoginOpen, items, completeOrder, addToast]
  );

  return { isAvailable, pay };
}
