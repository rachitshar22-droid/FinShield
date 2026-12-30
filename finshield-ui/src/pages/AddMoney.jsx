import { useState } from 'react';
import { api } from '../api';

const loadCheckout = () =>
  new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });

export default function AddMoney({ onDone }) {
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState(null); // { ok, text }
  const [busy, setBusy] = useState(false);

  const pay = async (e) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);

    const o = await api('/payments/create-order', { amount: Number(amount) });
    if (!o.ok) {
      setBusy(false);
      const errText = [o.data.error, ...(o.data.details || [])].filter(Boolean).join(': ');
      setStatus({ ok: false, text: errText || 'Could not start payment.' });
      return;
    }

    if (!(await loadCheckout())) {
      setBusy(false);
      setStatus({ ok: false, text: 'Checkout failed to load. Check your connection.' });
      return;
    }

    const rzp = new window.Razorpay({
      key: o.data.keyId,
      amount: o.data.amount,
      currency: o.data.currency,
      order_id: o.data.orderId,
      name: 'FinShield',
      description: 'Wallet Top-up (Test Mode)',
      handler: async (resp) => {
        const v = await api('/payments/verify', {
          razorpay_order_id: resp.razorpay_order_id,
          razorpay_payment_id: resp.razorpay_payment_id,
          razorpay_signature: resp.razorpay_signature
        });
        setBusy(false);

        if (v.ok) {
          setStatus({
            ok: true,
            text: `₹${Number(amount).toLocaleString('en-IN')} credited to wallet.`
          });
          setAmount('');
          onDone?.();
        } else {
          setStatus({
            ok: false,
            text: v.data.error || 'Verification pending. Check balance shortly.'
          });
        }
      },
      modal: {
        ondismiss: () => setBusy(false)
      }
    });

    rzp.on('payment.failed', (r) => {
      setBusy(false);
      setStatus({ ok: false, text: r.error?.description || 'Payment failed.' });
    });

    rzp.open();
  };

  return (
    <form
      onSubmit={pay}
      className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col justify-between gap-4"
    >
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-gray-950">Wallet Top-up</h2>
          <span className="px-2 py-0.5 rounded-md bg-gray-100 border border-gray-200 text-[11px] font-semibold text-gray-600">
            Test Mode
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-500">
              ₹
            </span>
            <input
              className="w-full border border-gray-300 rounded-lg pl-8 pr-3.5 py-2 text-sm tabular-nums outline-none focus:border-gray-950 focus:ring-1 focus:ring-gray-950 bg-white"
              type="number"
              step="0.01"
              min="1"
              placeholder="0.00"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setStatus(null);
              }}
              required
            />
          </div>

          <button
            disabled={busy}
            className="bg-gray-950 text-white text-sm font-semibold rounded-lg px-4 py-2 hover:bg-gray-800 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
          >
            {busy ? 'Processing...' : 'Add Funds'}
          </button>
        </div>
      </div>

      {status ? (
        <p
          className={`text-xs rounded-lg border px-3 py-2 font-medium ${
            status.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {status.text}
        </p>
      ) : (
        <p className="text-xs text-gray-400">
          Test UPI: <span className="font-mono text-gray-500">success@razorpay</span>
        </p>
      )}
    </form>
  );
}