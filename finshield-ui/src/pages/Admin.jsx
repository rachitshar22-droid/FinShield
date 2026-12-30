import { useState } from 'react';
import { api } from '../api';
import AddMoney from './AddMoney';
import Invites from './Invites';

export default function Admin() {
  const [verifying, setVerifying] = useState(false);
  const [audit, setAudit] = useState(null);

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
      {/* Top Row: Razorpay Top-up + Audit */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
        <AddMoney />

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