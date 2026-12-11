import { useState } from 'react';
import { api } from '../api';

export default function Admin() {
  const [amount, setAmount] = useState('');
  const [msg, setMsg] = useState('');
  const [audit, setAudit] = useState(null);

  const topup = async (e) => {
    e.preventDefault();
    const r = await api('/wallet/topup', { amount: Number(amount) });
    setMsg(r.ok ? 'Wallet topped up' : r.data.error || 'Failed');
    if (r.ok) setAmount('');
  };

  const verify = async () => {
    const r = await api('/audit/verify');
    setAudit(r.data);
  };

  return (
    <div className="space-y-6 max-w-md">
      <form onSubmit={topup} className="bg-white border rounded-lg p-6 space-y-3">
        <h2 className="font-bold">Wallet top-up</h2>
        <input
          className="w-full border rounded px-3 py-2"
          type="number"
          step="0.01"
          min="0.01"
          placeholder="Amount (Rs)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
        <button className="bg-black text-white rounded px-4 py-2">Add money</button>
        {msg && <p className="text-sm">{msg}</p>}
      </form>

      <div className="bg-white border rounded-lg p-6 space-y-3">
        <h2 className="font-bold">Audit trail</h2>
        <button onClick={verify} className="border rounded px-4 py-2">Verify chain</button>
        {audit && (
          <pre className={`text-sm p-3 rounded ${audit.valid ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
            {JSON.stringify(audit, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}