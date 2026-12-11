import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';

export default function NewBill() {
  const nav = useNavigate();
  const [form, setForm] = useState({ vendor: '', billNo: '', amount: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const r = await api('/bills/create', {
      vendor: form.vendor,
      billNo: form.billNo,
      amount: Number(form.amount)
    });
    setBusy(false);
    if (r.ok) nav('/dashboard');
    else setError([r.data.error, ...(r.data.details || [])].filter(Boolean).join(': '));
  };

  return (
    <form onSubmit={submit} className="bg-white border rounded-lg p-6 max-w-md space-y-4">
      <h1 className="text-lg font-bold">New Bill</h1>
      <input
        className="w-full border rounded px-3 py-2"
        placeholder="Vendor"
        value={form.vendor}
        onChange={set('vendor')}
        required
      />
      <input
        className="w-full border rounded px-3 py-2"
        placeholder="Bill number"
        value={form.billNo}
        onChange={set('billNo')}
        required
      />
      <input
        className="w-full border rounded px-3 py-2"
        type="number"
        step="0.01"
        min="0.01"
        placeholder="Amount (Rs)"
        value={form.amount}
        onChange={set('amount')}
        required
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className="bg-black text-white rounded px-4 py-2 disabled:opacity-50">
        {busy ? 'Saving...' : 'Submit bill'}
      </button>
    </form>
  );
}