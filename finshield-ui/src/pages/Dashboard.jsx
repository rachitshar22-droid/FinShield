import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import { rupees } from '../utils';

const MAX_RESUBMITS = 3;

const badgeStyle = {
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  PAID: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  APPROVED: 'bg-blue-50 text-blue-800 border-blue-200'
};

const dotStyle = {
  PENDING: 'bg-amber-500',
  PAID: 'bg-emerald-500',
  REJECTED: 'bg-red-500',
  APPROVED: 'bg-blue-500'
};

const REASONS = [
  'Amount mismatch',
  'Wrong vendor',
  'Duplicate bill',
  'Invoice unclear',
  'Not authorised'
];

export default function Dashboard() {
  const { user } = useAuth();
  const canViewWallet = ['CHECKER', 'ADMIN'].includes(user.role);
  const colSpan = canViewWallet ? 8 : 7;

  const [balance, setBalance] = useState(null);
  const [bills, setBills] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const [otpFor, setOtpFor] = useState(null);
  const [otp, setOtp] = useState('');

  const [rejectFor, setRejectFor] = useState(null);
  const [reason, setReason] = useState('');

  const [resub, setResub] = useState(null);
  const [history, setHistory] = useState({});
  const [openHist, setOpenHist] = useState(null);

  const load = useCallback(async () => {
    const requests = [api('/bills/list')];
    if (canViewWallet) requests.push(api('/wallet/balance'));

    const [b, w] = await Promise.all(requests);
    if (b.ok) setBills(b.data);
    if (w?.ok) setBalance(w.data.balancePaise);
  }, [canViewWallet]);

  useEffect(() => {
    load();
  }, [load]);

  const approve = async (billId, code) => {
    setBusy(true);
    setNotice(null);
    setResub(null);
    const r = await api('/bills/approve', code ? { billId, otp: code } : { billId });
    setBusy(false);

    if (r.status === 202) {
      setRejectFor(null);
      setOtpFor({ billId, reasons: r.data.reasons || [] });
      setOtp('');
      setNotice({ type: 'info', text: 'Verification OTP sent to your registered email.' });
    } else if (r.ok) {
      setRejectFor(null);
      setOtpFor(null);
      setOtp('');
      setNotice({ type: 'success', text: `Bill #${billId} approved and paid.` });
      load();
    } else {
      setNotice({ type: 'error', text: r.data.error || 'Approval failed.' });
    }
  };

  const reject = async () => {
    const targetId = rejectFor;
    setBusy(true);
    setNotice(null);
    const r = await api('/bills/reject', { billId: targetId, reason: reason.trim() });
    setBusy(false);

    if (r.ok) {
      setRejectFor(null);
      setReason('');
      setNotice({ type: 'success', text: `Bill #${targetId} rejected.` });
      load();
    } else {
      const errText = [r.data.error, ...(r.data.details || [])].filter(Boolean).join(': ');
      setNotice({ type: 'error', text: errText || 'Rejection failed.' });
    }
  };

  const startResubmit = (b) => {
    setOtpFor(null);
    setRejectFor(null);
    setNotice(null);
    setResub({
      id: b.id,
      reason: b.rejection_reason,
      by: b.rejected_by_name,
      vendor: b.vendor,
      billNo: b.bill_no,
      amount: String(b.amount_money / 100),
      note: ''
    });
  };

  const resubmit = async (e) => {
    e.preventDefault();
    const targetId = resub.id;
    setBusy(true);
    setNotice(null);
    const r = await api('/bills/resubmit', {
      billId: targetId,
      vendor: resub.vendor.trim(),
      billNo: resub.billNo.trim(),
      amount: Number(resub.amount),
      note: resub.note.trim()
    });
    setBusy(false);

    if (r.ok) {
      setResub(null);
      if (openHist === targetId) setOpenHist(null);
      setNotice({ type: 'success', text: `Bill #${targetId} resubmitted for review.` });
      load();
    } else {
      const errText = [r.data.error, ...(r.data.details || [])].filter(Boolean).join(': ');
      setNotice({ type: 'error', text: errText || 'Resubmission failed.' });
    }
  };

  const toggleHistory = async (id) => {
    if (openHist === id) return setOpenHist(null);
    const r = await api('/bills/history', { billId: id });
    if (r.ok) {
      setHistory((h) => ({ ...h, [id]: r.data }));
      setOpenHist(id);
    }
  };

  const canApprove = (b) =>
    canViewWallet && b.status === 'PENDING' && b.submitted_by !== user.id;

  const canResubmit = (b) =>
    b.status === 'REJECTED' &&
    b.submitted_by === user.id &&
    (b.resubmit_count || 0) < MAX_RESUBMITS;

  const pendingBills = bills.filter((b) => b.status === 'PENDING');
  const paidBills = bills.filter((b) => b.status === 'PAID');
  const rejectedBills = bills.filter((b) => b.status === 'REJECTED');

  const pendingTotal = pendingBills.reduce((s, b) => s + Number(b.amount_money || 0), 0);
  const paidTotal = paidBills.reduce((s, b) => s + Number(b.amount_money || 0), 0);
  const rejectedTotal = rejectedBills.reduce((s, b) => s + Number(b.amount_money || 0), 0);

  const visibleBills =
    filter === 'ALL' ? bills : bills.filter((b) => b.status === filter);

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {canViewWallet && (
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Wallet Balance
              </p>
              {user.role === 'ADMIN' && (
                <Link
                  to="/admin"
                  className="text-xs font-semibold text-[#2d1a9e] hover:underline"
                >
                  Top up
                </Link>
              )}
            </div>
            <p className="text-2xl font-bold tracking-tight tabular-nums text-gray-950 mt-2">
              {balance === null ? '—' : rupees(balance)}
            </p>
          </div>
        )}

        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
            Pending Approval
          </p>
          <p className="text-2xl font-bold tracking-tight tabular-nums text-gray-950 mt-2">
            {rupees(pendingTotal)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {pendingBills.length} {pendingBills.length === 1 ? 'bill' : 'bills'} awaiting review
          </p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
            {canViewWallet ? 'Total Disbursed' : 'Approved & Paid'}
          </p>
          <p className="text-2xl font-bold tracking-tight tabular-nums text-gray-950 mt-2">
            {rupees(paidTotal)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {paidBills.length} {paidBills.length === 1 ? 'bill' : 'bills'} paid
          </p>
        </div>

        {!canViewWallet && (
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Rejected
            </p>
            <p className="text-2xl font-bold tracking-tight tabular-nums text-gray-950 mt-2">
              {rupees(rejectedTotal)}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              {rejectedBills.length} {rejectedBills.length === 1 ? 'bill' : 'bills'} rejected
            </p>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : notice.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-[#f1effc] border-[#d6d0f5] text-[#1a0f5e]'
          }`}
        >
          <span>{notice.text}</span>
          <button
            onClick={() => setNotice(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* OTP Panel */}
      {otpFor && (
        <div className="bg-white border-2 border-[#2d1a9e]/30 rounded-xl p-5 space-y-4">
          <div>
            <p className="text-sm font-bold text-[#1a0f5e]">
              OTP Verification Required — Bill #{otpFor.billId}
            </p>
            {otpFor.reasons.length > 0 && (
              <ul className="text-xs text-gray-600 list-disc pl-5 mt-1.5 space-y-0.5">
                {otpFor.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              className="border border-gray-300 rounded-lg px-3.5 py-2 w-40 text-center font-mono text-sm tracking-[0.3em] outline-none focus:border-gray-950 bg-white"
              inputMode="numeric"
              maxLength={6}
              placeholder="••••••"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            />
            <button
              disabled={busy || otp.length !== 6}
              onClick={() => approve(otpFor.billId, otp)}
              className="bg-gray-950 text-white text-sm font-semibold rounded-lg px-4 py-2 hover:bg-gray-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {busy ? 'Verifying...' : 'Verify & Pay'}
            </button>
            <button
              disabled={busy}
              onClick={() => approve(otpFor.billId)}
              className="border border-gray-300 bg-white text-gray-700 text-sm font-medium rounded-lg px-3.5 py-2 hover:bg-gray-50 disabled:opacity-50 transition-colors cursor-pointer"
            >
              Resend OTP
            </button>
            <button
              onClick={() => {
                setOtpFor(null);
                setOtp('');
              }}
              className="text-sm font-medium text-gray-500 hover:text-gray-900 px-2.5 py-2 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Reject Panel */}
      {rejectFor && (
        <div className="bg-white border border-red-200 rounded-xl p-5 space-y-3.5">
          <div>
            <p className="text-sm font-bold text-gray-950">Reject Bill #{rejectFor}</p>
            <p className="text-xs text-gray-500 mt-0.5">
              Enter a clear reason. This will be visible to the submitter.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {REASONS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setReason(chip)}
                className={`text-xs font-medium px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                  reason === chip
                    ? 'bg-red-50 border-red-300 text-red-800'
                    : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                }`}
              >
                {chip}
              </button>
            ))}
          </div>

          <div>
            <textarea
              className="w-full border border-gray-300 rounded-lg px-3.5 py-2.5 text-sm outline-none focus:border-gray-950 bg-white resize-none"
              rows={3}
              maxLength={300}
              placeholder="Reason for rejection (min 5 characters)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <p className="text-xs text-gray-400 text-right mt-1 tabular-nums">
              {reason.length}/300
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              disabled={busy || reason.trim().length < 5}
              onClick={reject}
              className="bg-red-600 text-white text-sm font-semibold rounded-lg px-4 py-2 hover:bg-red-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {busy ? 'Rejecting...' : 'Confirm Reject'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRejectFor(null);
                setReason('');
              }}
              className="border border-gray-300 bg-white text-gray-700 text-sm font-medium rounded-lg px-3.5 py-2 hover:bg-gray-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Edit & Resubmit Panel */}
      {resub && (
        <form
          onSubmit={resubmit}
          className="bg-white border border-gray-300 rounded-xl p-5 space-y-4"
        >
          <div>
            <p className="text-sm font-bold text-gray-950">
              Edit & Resubmit Bill #{resub.id}
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              Update the bill details and explain what was corrected for the reviewer.
            </p>
          </div>

          <div className="bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 text-xs text-red-900">
            <span className="font-semibold">Rejected by {resub.by}:</span> {resub.reason}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Vendor Name
              </label>
              <input
                className="w-full border border-gray-300 rounded-lg px-3.5 py-2 text-sm outline-none focus:border-gray-950 bg-white"
                value={resub.vendor}
                onChange={(e) => setResub({ ...resub, vendor: e.target.value })}
                minLength={2}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Bill Number
              </label>
              <input
                className="w-full border border-gray-300 rounded-lg px-3.5 py-2 text-sm font-mono outline-none focus:border-gray-950 bg-white"
                value={resub.billNo}
                onChange={(e) => setResub({ ...resub, billNo: e.target.value })}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Amount (INR)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-500">
                  ₹
                </span>
                <input
                  className="w-full border border-gray-300 rounded-lg pl-7 pr-3 py-2 text-sm tabular-nums outline-none focus:border-gray-950 bg-white"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={resub.amount}
                  onChange={(e) => setResub({ ...resub, amount: e.target.value })}
                  required
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Correction Note
            </label>
            <textarea
              className="w-full border border-gray-300 rounded-lg px-3.5 py-2.5 text-sm outline-none focus:border-gray-950 bg-white resize-none"
              rows={3}
              maxLength={300}
              placeholder="Explain what was fixed (min 5 characters, visible to reviewer)"
              value={resub.note}
              onChange={(e) => setResub({ ...resub, note: e.target.value })}
              required
            />
            <p className="text-xs text-gray-400 text-right mt-1 tabular-nums">
              {resub.note.length}/300
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="submit"
              disabled={busy || resub.note.trim().length < 5}
              className="bg-gray-950 text-white text-sm font-semibold rounded-lg px-4 py-2 hover:bg-gray-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {busy ? 'Resubmitting...' : 'Resubmit Bill'}
            </button>
            <button
              type="button"
              onClick={() => setResub(null)}
              className="border border-gray-300 bg-white text-gray-700 text-sm font-medium rounded-lg px-3.5 py-2 hover:bg-gray-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Bills Table Card */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-gray-950">
              {canViewWallet ? 'Bills' : 'My Bills'}
            </h2>
            <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md tabular-nums">
              {visibleBills.length}
            </span>
          </div>

          <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg">
            {['ALL', 'PENDING', 'PAID', 'REJECTED'].map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  filter === tab
                    ? 'bg-white text-gray-950 shadow-xs'
                    : 'text-gray-600 hover:text-gray-950'
                }`}
              >
                {tab === 'ALL' ? 'All' : tab.charAt(0) + tab.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-200 text-left text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-5 py-3">ID</th>
                <th className="px-5 py-3">Vendor</th>
                <th className="px-5 py-3">Bill No</th>
                <th className="px-5 py-3 text-right">Amount</th>
                {canViewWallet && <th className="px-5 py-3">Submitted By</th>}
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visibleBills.map((b) => {
                const showApprove = canApprove(b);
                const showResubmit = canResubmit(b);
                const showHistory = (b.resubmit_count || 0) > 0;
                const hasAnyAction = showApprove || showResubmit || showHistory;

                return (
                  <Fragment key={b.id}>
                    <tr className="hover:bg-gray-50/70 transition-colors">
                      <td className="px-5 py-3.5 font-mono text-xs text-gray-500">#{b.id}</td>
                      <td className="px-5 py-3.5 font-medium text-gray-950">{b.vendor}</td>
                      <td className="px-5 py-3.5 font-mono text-xs text-gray-600">{b.bill_no}</td>
                      <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-gray-950">
                        {rupees(b.amount_money)}
                      </td>
                      {canViewWallet && (
                        <td className="px-5 py-3.5 text-gray-600">{b.submitted_by_name}</td>
                      )}
                      <td className="px-5 py-3.5 text-gray-500 tabular-nums">
                        {new Date(b.created_at).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${
                            badgeStyle[b.status] || 'bg-gray-100 text-gray-700 border-gray-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              dotStyle[b.status] || 'bg-gray-400'
                            }`}
                          />
                          {b.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {hasAnyAction ? (
                          <div className="inline-flex items-center justify-end gap-2">
                            {showApprove && (
                              <>
                                <button
                                  disabled={busy}
                                  onClick={() => approve(b.id)}
                                  className="bg-gray-950 text-white text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-gray-800 disabled:opacity-50 transition-colors cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  disabled={busy}
                                  onClick={() => {
                                    setRejectFor(b.id);
                                    setReason('');
                                    setOtpFor(null);
                                    setResub(null);
                                  }}
                                  className="border border-red-200 bg-white text-red-700 text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-red-50 disabled:opacity-50 transition-colors cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {showResubmit && (
                              <button
                                disabled={busy}
                                onClick={() => startResubmit(b)}
                                className="bg-gray-950 text-white text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-gray-800 disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                Edit & Resubmit
                              </button>
                            )}
                            {showHistory && (
                              <button
                                onClick={() => toggleHistory(b.id)}
                                className={`border text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                                  openHist === b.id
                                    ? 'bg-gray-100 border-gray-300 text-gray-950'
                                    : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                                }`}
                              >
                                {openHist === b.id ? 'Hide History' : 'History'}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-300">—</span>
                        )}
                      </td>
                    </tr>

                    {/* Rejection Reason Sub-Row */}
                    {b.status === 'REJECTED' && (
                      <tr className="bg-red-50/60">
                        <td colSpan={colSpan} className="px-5 py-3 border-t border-red-100">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-red-800">
                              Rejected by {b.rejected_by_name}
                              {b.rejected_at &&
                                ` on ${new Date(b.rejected_at).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric'
                                })}`}
                            </p>
                            {(b.resubmit_count || 0) >= MAX_RESUBMITS && (
                              <span className="text-xs font-semibold text-red-700">
                                Max resubmit limit reached — create a new bill
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-red-950 mt-0.5 whitespace-pre-wrap break-words">
                            Reason: {b.rejection_reason}
                          </p>
                        </td>
                      </tr>
                    )}

                    {/* Resubmitted Maker Note Sub-Row (for Pending after Resubmit) */}
                    {b.status === 'PENDING' && b.resubmit_count > 0 && (
                      <tr className="bg-amber-50/60">
                        <td colSpan={colSpan} className="px-5 py-3 border-t border-amber-100">
                          <p className="text-xs font-semibold text-amber-900">
                            Resubmitted — Attempt {b.resubmit_count + 1}
                          </p>
                          <p className="text-sm text-gray-900 mt-0.5 whitespace-pre-wrap break-words">
                            Note: {b.maker_note}
                          </p>
                        </td>
                      </tr>
                    )}

                    {/* Past Rejections History Sub-Row */}
                    {openHist === b.id && (
                      <tr className="bg-gray-50/80">
                        <td colSpan={colSpan} className="px-5 py-4 border-t border-gray-200">
                          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2.5">
                            Revision History
                          </p>
                          <div className="space-y-2.5">
                            {(history[b.id] || []).map((h) => (
                              <div
                                key={h.attempt_no}
                                className="bg-white border border-gray-200 rounded-lg px-4 py-3 text-xs space-y-1"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold text-gray-950">
                                    Attempt {h.attempt_no} — {h.vendor} ·{' '}
                                    <span className="font-mono">{h.bill_no}</span> ·{' '}
                                    <span className="tabular-nums">{rupees(h.amount_money)}</span>
                                  </span>
                                  <span className="text-gray-500 tabular-nums">
                                    {new Date(h.rejected_at).toLocaleDateString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric'
                                    })}
                                  </span>
                                </div>
                                <p className="text-red-700">
                                  <span className="font-semibold">
                                    Rejected by {h.rejected_by_name}:
                                  </span>{' '}
                                  {h.rejection_reason}
                                </p>
                                
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}

              {visibleBills.length === 0 && (
                <tr>
                  <td colSpan={colSpan} className="px-5 py-12 text-center">
                    <p className="text-sm font-medium text-gray-700">
                      {filter === 'ALL'
                        ? 'No bills submitted yet'
                        : `No ${filter.toLowerCase()} bills`}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {filter === 'ALL'
                        ? 'Submitted vendor bills will appear here for review and payout.'
                        : 'Switch to All to view other bills.'}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}