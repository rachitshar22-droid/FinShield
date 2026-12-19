import { useState } from 'react';
import { api } from '../api';
import Invites from './Invites';

export default function Admin() {
  const [amount, setAmount] = useState('');
  const [topupBusy, setTopupBusy] = useState(false);
  const [topupStatus, setTopupStatus] = useState(null);

  const [verifying, setVerifying] = useState(false);
  const [audit, setAudit] = useState(null);

  const topup = async (e) => {
    e.preventDefault();
    setTopupBusy(true);
    setTopupStatus(null);
    const r = await api('/wallet/topup', { amount: Number(amount) });
    setTopupBusy(false);

    if (r.ok) {
      setTopupStatus({
        ok: true,
        text: `₹${Number(amount).toLocaleString('en-IN')} added.`
      });
      setAmount('');
    } else {
      setTopupStatus({ ok: false, text: r.data.error || 'Top-up failed.' });
    }
  };

  const verify = async () => {
    setVerifying(true);
    const r = await api('/audit/verify');
    setVerifying(false);
    setAudit(r.data);
  };

  const extraAuditFields = audit
    ? Object.entries(audit).filter(([k]) => k !== 'valid' && k !== 'entries')
    : [];

  return (
    <div className="space-y-6">
      {/* Top Row: Wallet + Audit */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
        {/* Wallet Top-up */}
        <form
          onSubmit={topup}
          className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3.5">
            <h2 className="text-sm font-bold text-gray-950">Wallet Top-up</h2>

            <div className="flex items-center gap-2.5">
              <div className="relative flex-1">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-500">
                  ₹
                </span>
                <input
                  className="w-full border border-gray-300 rounded-lg pl-8 pr-3.5 py-2 text-sm tabular-nums outline-none focus:border-gray-950 focus:ring-1 focus:ring-gray-950 bg-white"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setTopupStatus(null);
                  }}
                  required
                />
              </div>

              <button
                disabled={topupBusy}
                className="bg-gray-950 text-white text-sm font-semibold rounded-lg px-4 py-2 hover:bg-gray-800 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
              >
                {topupBusy ? 'Adding...' : 'Add Funds'}
              </button>
            </div>
          </div>

          {topupStatus && (
            <p
              className={`text-xs rounded-lg border px-3 py-2 font-medium ${
                topupStatus.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {topupStatus.text}
            </p>
          )}
        </form>

        {/* Audit Verification */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-gray-950">Audit Verification</h2>
            <button
              onClick={verify}
              disabled={verifying}
              className="border border-gray-300 bg-white text-gray-900 text-xs font-semibold rounded-lg px-3.5 py-2 hover:bg-gray-50 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {verifying ? 'Checking...' : 'Verify Records'}
            </button>
          </div>

          {audit ? (
            <div
              className={`rounded-lg border px-3.5 py-3 space-y-2 ${
                audit.valid
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-bold">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      audit.valid ? 'bg-emerald-600' : 'bg-red-600'
                    }`}
                  />
                  {audit.valid ? 'Records Intact' : 'Discrepancy Detected'}
                </span>
                {typeof audit.entries === 'number' && (
                  <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-white/75 border border-current/15">
                    {audit.entries} {audit.entries === 1 ? 'entry' : 'entries'}
                  </span>
                )}
              </div>

              {extraAuditFields.length > 0 && (
                <div className="pt-2 border-t border-current/15 space-y-1 text-xs font-mono">
                  {extraAuditFields.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3">
                      <span className="opacity-75">{k}</span>
                      <span className="font-semibold text-right">
                        {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-gray-400">No check run in this session.</p>
          )}
        </div>
      </div>

      {/* Full Width: Employee Invites */}
      <Invites />
    </div>
  );
}