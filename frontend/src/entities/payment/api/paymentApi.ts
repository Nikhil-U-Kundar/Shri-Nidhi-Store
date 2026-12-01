import type { NewOrderRequest, Order } from '@/entities/order/@x/payment';
import { apiRequest } from '@/shared/api';

export interface PaymentConfig {
  enabled: boolean;
  keyId: string;
}

/** A Razorpay order opened by the server. `amount` is in paise. */
export interface PaymentStart {
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
}

/** What Razorpay Checkout hands back after a successful payment. */
export interface PaymentProof {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

/** A payment that never became an order. `amount` is in rupees. */
export interface FlaggedPayment {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  amount: number;
  reason: string;
  status: 'unfulfilled' | 'refunded';
  customerName: string | null;
  customerPhone: string | null;
  at: string;
}

export const paymentApi = {
  async flagged(): Promise<FlaggedPayment[]> {
    const data = await apiRequest<{ payments?: FlaggedPayment[] }>('/admin/payments/attention');
    return data.payments ?? [];
  },

  refund(gatewayOrderId: string): Promise<{ status: string }> {
    return apiRequest(`/admin/payments/${encodeURIComponent(gatewayOrderId)}/refund`, { method: 'POST' });
  },

  config(): Promise<PaymentConfig> {
    return apiRequest<PaymentConfig>('/payments/config');
  },

  start(order: NewOrderRequest): Promise<PaymentStart> {
    return apiRequest<PaymentStart>('/payments/start', { method: 'POST', body: JSON.stringify(order) });
  },

  async verify(proof: PaymentProof): Promise<Order> {
    const data = await apiRequest<{ order: Order }>('/payments/verify', {
      method: 'POST',
      body: JSON.stringify(proof),
    });
    return data.order;
  },
};
