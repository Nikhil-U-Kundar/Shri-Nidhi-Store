import { useCallback, useEffect, useState } from 'react';
import { paymentApi, type FlaggedPayment } from '@/entities/payment';
import { errorMessage } from '@/shared/lib/errors';
import { useToast } from '@/shared/ui/toast';

interface PaymentsTabProps {
  /** Reports how many payments still need a refund, for the menu badge. */
  onChange: (toRefund: number) => void;
}

const money = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

/** Online payments that took money but never became an order. */
export function PaymentsTab({ onChange }: PaymentsTabProps) {
  const { addToast } = useToast();
  const [payments, setPayments] = useState<FlaggedPayment[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    try {
      const list = await paymentApi.flagged();
      setPayments(list);
      setError('');
      onChange(list.filter((p) => p.status === 'unfulfilled').length);
    } catch (err) {
      setError(errorMessage(err, 'Could not load payments'));
    }
  }, [onChange]);

  useEffect(() => {
    void load();
  }, [load]);

  const refund = async (payment: FlaggedPayment) => {
    if (!window.confirm(`Refund ${money(payment.amount)} to ${payment.customerName ?? 'this customer'}? This cannot be undone.`)) {
      return;
    }
    setBusyId(payment.gatewayOrderId);
    try {
      const { status } = await paymentApi.refund(payment.gatewayOrderId);
      addToast(`Refund of ${money(payment.amount)} ${status === 'pending' ? 'started' : 'sent'}`, 'success');
    } catch (err) {
      addToast(errorMessage(err, 'Could not refund this payment'), 'error');
    }
    await load();
    setBusyId('');
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-black text-stone-900">Payments &amp; Refunds</h3>
        <p className="text-xs text-stone-500">Money received online where no order could be placed.</p>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
      {!error && payments === null && <p className="text-xs text-stone-500">Loading payments…</p>}
      {!error && payments?.length === 0 && (
        <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-xs text-stone-500">
          No payments need attention.
        </p>
      )}

      <ul className="space-y-3">
        {payments?.map((p) => (
          <li key={p.gatewayOrderId} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-xs shadow-sm">
            <div className="min-w-0">
              <p className="font-bold text-stone-900">
                {money(p.amount)} · {p.customerName ?? 'Unknown customer'} {p.customerPhone}
              </p>
              <p className="text-red-700">{p.reason}</p>
              <p className="break-all text-[11px] text-stone-500">
                {new Date(p.at).toLocaleString('en-IN')} · {p.gatewayPaymentId}
              </p>
            </div>
            {p.status === 'refunded' ? (
              <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-black uppercase text-emerald-800">Refunded</span>
            ) : (
              <button
                type="button"
                disabled={busyId === p.gatewayOrderId}
                onClick={() => void refund(p)}
                className="cursor-pointer bg-stone-900 px-3 py-2 text-xs font-bold text-white hover:bg-stone-800 disabled:opacity-60"
              >
                {busyId === p.gatewayOrderId ? 'Refunding…' : `Refund ${money(p.amount)}`}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
