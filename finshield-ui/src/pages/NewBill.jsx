import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';

export default function NewBill() {
  const nav = useNavigate();
  const [form, setForm] = useState({ vendor: '', billNo: '', amount: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value });
    setError('');
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const r = await api('/bills/create', {
      vendor: form.vendor.trim(),
      billNo: form.billNo.trim(),
      amount: Number(form.amount)
    });
    setBusy(false);
    if (r.ok) nav('/dashboard');
    else setError([r.data.error, ...(r.data.details || [])].filter(Boolean).join(': '));
  };

  return (
    <div className="max-w-lg space-y-5">
      <div>
        
        
      </div>

      <form
        onSubmit={submit}
        className="bg-white border border-gray-200 rounded-xl p-6 space-y-4"
      >
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Vendor Name
          </label>
          <input
            className="w-full border border-gray-300 rounded-lg px-3.5 py-2.5 text-sm outline-none focus:border-gray-950 focus:ring-1 focus:ring-gray-950 bg-white"
            placeholder="e.g. Acme Cloud Services"
            value={form.vendor}
            onChange={set('vendor')}
            required
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Bill / Invoice Number
          </label>
          <input
            className="w-full border border-gray-300 rounded-lg px-3.5 py-2.5 text-sm font-mono outline-none focus:border-gray-950 focus:ring-1 focus:ring-gray-950 bg-white"
            placeholder="INV-2026-001"
            value={form.billNo}
            onChange={set('billNo')}
            required
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Amount (INR)
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-500">
              ₹
            </span>
            <input
              className="w-full border border-gray-300 rounded-lg pl-8 pr-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-gray-950 focus:ring-1 focus:ring-gray-950 bg-white"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              value={form.amount}
              onChange={set('amount')}
              required
            />
          </div>
        </div>

        {error && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
            {error}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-gray-100">
          <Link
            to="/dashboard"
            className="text-sm font-medium text-gray-600 hover:text-gray-950 px-3.5 py-2 rounded-lg"
          >
            Cancel
          </Link>
          <button
            disabled={busy}
            className="bg-gray-950 text-white text-sm font-semibold rounded-lg px-5 py-2 hover:bg-gray-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {busy ? 'Submitting...' : 'Submit Bill'}
          </button>
        </div>
      </form>
    </div>
  );
}