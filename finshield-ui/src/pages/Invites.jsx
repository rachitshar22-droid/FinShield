import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';

const fmt = (c) => `${c.slice(0, 5)}-${c.slice(5)}`;
const empty = { name: '', email: '', role: 'MAKER', hours: 48 };

const badgeStyle = {
  UNUSED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  USED: 'bg-blue-50 text-blue-800 border-blue-200',
  REVOKED: 'bg-red-50 text-red-700 border-red-200',
  EXPIRED: 'bg-gray-100 text-gray-600 border-gray-200'
};

const dotStyle = {
  UNUSED: 'bg-emerald-500',
  USED: 'bg-blue-500',
  REVOKED: 'bg-red-500',
  EXPIRED: 'bg-gray-400'
};

export default function Invites() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState(empty);
  const [created, setCreated] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const r = await api('/invites/list');
    if (r.ok) setList(r.data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value });
    setError('');
  };

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setCreated(null);
    setCopied(false);

    const payload = {
      role: form.role,
      name: form.name.trim(),
      email: form.email.trim(),
      expiresInHours: Number(form.hours)
    };

    const r = await api('/invites/create', payload);
    setBusy(false);

    if (r.ok) {
      setCreated({
        code: r.data.code,
        hours: r.data.expiresInHours,
        name: payload.name,
        role: payload.role,
        email: payload.email
      });
      setForm(empty);
      load();
    } else {
      setError([r.data.error, ...(r.data.details || [])].filter(Boolean).join(': '));
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fmt(created.code));
      setCopied(true);
    } catch {
      setError('Could not copy automatically. Please copy the ID manually.');
    }
  };

  const revoke = async (id) => {
    if (!window.confirm('Revoke this invite ID? This action cannot be undone.')) return;
    setError('');
    const r = await api('/invites/revoke', { inviteId: id });
    if (!r.ok) setError(r.data.error || 'Failed to revoke invite.');
    load();
  };

  const getStatus = (i) =>
    i.status === 'UNUSED' && new Date(i.expires_at) < new Date() ? 'EXPIRED' : i.status;

  return (
    <div className="space-y-6">
      {/* Create Invite Card */}
      <form
        onSubmit={create}
        className="bg-white border border-gray-200 rounded-xl p-6 space-y-4"
      >
        <div>
          <h2 className="text-base font-bold text-gray-950">Employee Onboarding IDs</h2>
          
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Full Name
            </label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3.5 py-2 text-sm outline-none focus:border-gray-950 focus:ring-1 focus:ring-gray-950 bg-white"
              placeholder="e.g. Ravi Kumar"
              value={form.name}
              onChange={set('name')}
              minLength={2}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Work Email
            </label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3.5 py-2 text-sm outline-none focus:border-gray-950 focus:ring-1 focus:ring-gray-950 bg-white"
              type="email"
              placeholder="ravi@company.com"
              value={form.email}
              onChange={set('email')}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Role
            </label>
            <select
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-gray-950 bg-white"
              value={form.role}
              onChange={set('role')}
            >
              <option value="MAKER">MAKER</option>
              <option value="CHECKER">CHECKER</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Validity
            </label>
            <select
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-gray-950 bg-white"
              value={form.hours}
              onChange={set('hours')}
            >
              <option value={24}>24 hours</option>
              <option value={48}>48 hours</option>
              <option value={168}>7 days</option>
            </select>
          </div>
        </div>

        {error && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
            {error}
          </p>
        )}

        <div>
          <button
            disabled={busy}
            className="bg-gray-950 text-white text-sm font-semibold rounded-lg px-4 py-2 hover:bg-gray-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {busy ? 'Creating...' : 'Create Invite ID'}
          </button>
        </div>
      </form>

      {/* One-time Invite Display Banner */}
      {created && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-amber-950">
              Invite ID for {created.name} ({created.role}) — valid for {created.hours} hours
            </p>
            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
              Shown once
            </span>
          </div>

          <p className="text-2xl font-mono font-bold tracking-[0.2em] text-gray-950 select-all">
            {fmt(created.code)}
          </p>

          <p className="text-xs text-amber-900 leading-relaxed">
            This ID will <b>not be shown again</b>. Share it via WhatsApp or in person —{' '}
            <b>do not send it by email</b> (verification OTPs go to email, so both should travel separately).
            Signup is locked to <span className="font-semibold">{created.email}</span>.
          </p>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={copy}
              className="bg-gray-950 text-white text-xs font-semibold rounded-lg px-3.5 py-1.5 hover:bg-gray-800 transition-colors cursor-pointer"
            >
              {copied ? 'Copied' : 'Copy ID'}
            </button>
            <button
              type="button"
              onClick={() => setCreated(null)}
              className="border border-amber-300 bg-white text-amber-950 text-xs font-semibold rounded-lg px-3.5 py-1.5 hover:bg-amber-100/60 transition-colors cursor-pointer"
            >
              Done, Hide
            </button>
          </div>
        </div>
      )}

      {/* Invites Table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex items-center gap-2">
          <h3 className="text-sm font-bold text-gray-950">Issued Invites</h3>
          <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md tabular-nums">
            {list.length}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-200 text-left text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Expires</th>
                <th className="px-5 py-3">Used By</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {list.map((i) => {
                const s = getStatus(i);
                return (
                  <tr key={i.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-gray-950">
                      {i.full_name || '—'}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="px-2 py-0.5 rounded-md bg-gray-100 border border-gray-200 text-[11px] font-bold tracking-wider text-gray-700">
                        {i.role}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-gray-600">{i.email || '—'}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${
                          badgeStyle[s] || 'bg-gray-100 text-gray-700 border-gray-200'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            dotStyle[s] || 'bg-gray-400'
                          }`}
                        />
                        {s}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-gray-500 text-xs tabular-nums">
                      {new Date(i.expires_at).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </td>
                    <td className="px-5 py-3.5 text-gray-600">{i.used_by_name || '—'}</td>
                    <td className="px-5 py-3.5 text-right">
                      {s === 'UNUSED' ? (
                        <button
                          onClick={() => revoke(i.id)}
                          className="border border-red-200 bg-white text-red-700 text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          Revoke
                        </button>
                      ) : (
                        <span className="text-xs text-gray-300">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {list.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-gray-500">
                    No invite IDs created yet.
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