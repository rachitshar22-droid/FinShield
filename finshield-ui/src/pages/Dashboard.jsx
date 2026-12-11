import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import { rupees } from '../utils';

const badge = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  PAID: 'bg-green-100 text-green-800',
  REJECTED: 'bg-red-100 text-red-800',
  APPROVED: 'bg-blue-100 text-blue-800'
};

export default function Dashboard() {
  const { user } = useAuth();
  const [balance, setBalance] = useState(null);
  const [bills, setBills] = useState([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [otpFor, setOtpFor] = useState(null);
  const [otp, setOtp] = useState('');

  const load = useCallback(async () => {
    const [w, b] = await Promise.all([api('/wallet/balance'), api('/bills/list')]);
    if (w.ok) setBalance(w.data.balancePaise);
    if (b.ok) setBills(b.data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const approve = async (billId, code) => {
    setBusy(true);
    setMsg('');
    const r = await api('/bills/approve', code ? { billId, otp: code } : { billId });
    setBusy(false);

    if (r.status === 202) {
      setOtpFor({ billId, reasons: r.data.reasons || [] });
      setOtp('');
      setMsg('OTP email par bheja gaya');
    } else if (r.ok) {
      setOtpFor(null);
      setOtp('');
      setMsg('Bill paid');
      load();
    } else {
      setMsg(r.data.error || 'Failed');
    }
  };

  const canApprove = (b) =>
    ['CHECKER', 'ADMIN'].includes(user.role) &&
    b.status === 'PENDING' &&
    b.submitted_by !== user.id;

  return (
    <div className="space-y-4">
      <div className="bg-white border rounded-lg p-4">
        <p className="text-sm text-gray-500">Wallet balance</p>
        <p className="text-2xl font-bold">{balance === null ? '...' : rupees(balance)}</p>
      </div>

      {msg && <p className="text-sm bg-white border rounded p-3">{msg}</p>}

      {otpFor && (
        <div className="bg-white border rounded-lg p-4 space-y-3">
          <p className="font-medium">Bill #{otpFor.billId}: OTP chahiye</p>
          {otpFor.reasons.length > 0 && (
            <ul className="text-sm text-gray-600 list-disc pl-5">
              {otpFor.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <input
              className="border rounded px-3 py-2 w-40"
              inputMode="numeric"
              maxLength={6}
              placeholder="6 digit OTP"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            />
            <button
              disabled={busy || otp.length !== 6}
              onClick={() => approve(otpFor.billId, otp)}
              className="bg-black text-white rounded px-4 py-2 disabled:opacity-50"
            >
              Verify and pay
            </button>
            <button
              disabled={busy}
              onClick={() => approve(otpFor.billId)}
              className="border rounded px-4 py-2 disabled:opacity-50"
            >
              Resend OTP
            </button>
            <button
              onClick={() => {
                setOtpFor(null);
                setOtp('');
              }}
              className="border rounded px-4 py-2"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b">
            <tr>
              <th className="p-3">#</th>
              <th className="p-3">Vendor</th>
              <th className="p-3">Bill no</th>
              <th className="p-3">Amount</th>
              <th className="p-3">By</th>
              <th className="p-3">Date</th>
              <th className="p-3">Status</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {bills.map((b) => (
              <tr key={b.id} className="border-b last:border-0">
                <td className="p-3">{b.id}</td>
                <td className="p-3">{b.vendor}</td>
                <td className="p-3">{b.bill_no}</td>
                <td className="p-3">{rupees(b.amount_money)}</td>
                <td className="p-3">{b.submitted_by_name}</td>
                <td className="p-3">{new Date(b.created_at).toLocaleDateString('en-IN')}</td>
                <td className="p-3">
                  <span className={`px-2 py-0.5 rounded text-xs ${badge[b.status] || ''}`}>
                    {b.status}
                  </span>
                </td>
                <td className="p-3">
                  {canApprove(b) && (
                    <button
                      disabled={busy}
                      onClick={() => approve(b.id)}
                      className="border rounded px-3 py-1 disabled:opacity-50"
                    >
                      Approve
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {bills.length === 0 && (
              <tr>
                <td className="p-3 text-gray-500" colSpan={8}>
                  Koi bill nahi
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}