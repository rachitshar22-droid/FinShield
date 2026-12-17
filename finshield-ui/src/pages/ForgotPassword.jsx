import { useState, useEffect } from 'react';
import { Navigate, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api } from '../api';

export default function ForgotPassword() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Views: 'email' | 'otp' | 'reset'
  const [view, setView] = useState('email');

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [timer, setTimer] = useState(0);
  const [infoMsg, setInfoMsg] = useState('');
  const [error, setError] = useState('');
  const [errorDetails, setErrorDetails] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (timer <= 0) return;
    const id = setTimeout(() => setTimer((t) => t - 1), 1000);
    return () => clearTimeout(id);
  }, [timer]);

  if (user) return <Navigate to="/dashboard" replace />;

  const clearAlerts = () => {
    setError('');
    setErrorDetails([]);
    setInfoMsg('');
  };

  // 1. EMAIL SUBMIT -> POST /auth/forgot/start
  const handleStart = async (e) => {
    e.preventDefault();
    clearAlerts();
    setBusy(true);
    const r = await api('/auth/forgot/start', { email: email.trim() });
    setBusy(false);

    if (!r.ok) {
      setError(r.data.error || `Request failed (${r.status})`);
      return;
    }

    setOtp('');
    setTimer(r.data.resendAfter ?? 30);
    setView('otp');
  };

  // 2. RESEND OTP -> POST /auth/forgot/resend
  const handleResend = async () => {
    if (busy || timer > 0) return;
    clearAlerts();
    setBusy(true);
    const r = await api('/auth/forgot/resend');
    setBusy(false);

    if (!r.ok) {
      setError(r.data.error || `Request failed (${r.status})`);
      return;
    }

    setOtp('');
    setTimer(r.data.resendAfter ?? 30);
    setInfoMsg('If this email is registered, a new code has been sent.');
  };

  // 3. VERIFY 6-DIGIT CODE -> POST /auth/forgot/verify
  const handleVerify = async (e) => {
    e.preventDefault();
    clearAlerts();

    if (otp.length !== 6) {
      setError('Enter the 6-digit code.');
      return;
    }

    setBusy(true);
    const r = await api('/auth/forgot/verify', { otp });
    setBusy(false);

    if (!r.ok) {
      setError(r.data.error || 'Invalid or expired code');
      return;
    }

    setPassword('');
    setConfirmPass('');
    setView('reset');
  };

  // 4. SET NEW PASSWORD -> POST /auth/forgot/reset
  const handleReset = async (e) => {
    e.preventDefault();
    clearAlerts();

    if (password !== confirmPass) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    const r = await api('/auth/forgot/reset', { password });
    setBusy(false);

    if (r.status === 401) {
      setOtp('');
      setPassword('');
      setConfirmPass('');
      setTimer(0);
      setView('email');
      setError(r.data.error || 'Session expired, start again');
      return;
    }

    if (!r.ok) {
      setError(r.data.error || 'Could not update password');
      if (Array.isArray(r.data.details) && r.data.details.length > 0) {
        setErrorDetails(r.data.details);
      }
      return;
    }

    navigate('/login', {
      replace: true,
      state: {
        successMsg: 'Password updated successfully. Please login.'
      }
    });
  };

  return (
    <div className="min-h-screen flex relative overflow-hidden bg-linear-to-br from-[#e7e4fa] via-[#f2f1fc] to-[#e5e2f8]">

      {/* BACKGROUND CIRCLES */}
      <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
        <div className="absolute -top-[140px] -left-[70px] w-[540px] h-[540px] rounded-full bg-[#c6bff0]/55" />
        <div className="absolute top-[150px] -left-[130px] w-[290px] h-[290px] rounded-full bg-[#b7aee9]/45" />
        <div className="absolute top-[90px] -right-[100px] w-[350px] h-[350px] rounded-full bg-[#c4bcf0]/50" />
        <div className="absolute bottom-[85px] -right-[45px] w-[260px] h-[260px] rounded-full bg-[#7c6ed4]/25" />
      </div>

      {/* BOTTOM WAVE */}
      <svg
        className="absolute bottom-0 left-0 w-full h-[36vh] min-h-[220px] max-h-[340px] pointer-events-none select-none"
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="waveBackForgot" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#7768d8" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#5c4bc9" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#4635b5" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="waveFrontForgot" x1="0%" y1="0%" x2="100%" y2="20%">
            <stop offset="0%" stopColor="#3522ad" />
            <stop offset="55%" stopColor="#26158f" />
            <stop offset="100%" stopColor="#1b0e6e" />
          </linearGradient>
        </defs>
        <path
          d="M0,152 C320,212 680,196 1040,108 C1220,64 1350,46 1440,40 L1440,320 L0,320 Z"
          fill="url(#waveBackForgot)"
        />
        <path
          d="M0,176 C320,238 690,218 1060,128 C1235,86 1355,68 1440,62 L1440,320 L0,320 Z"
          fill="url(#waveFrontForgot)"
        />
      </svg>

      {/* LEFT - 60% - LOGO + HERO TEXT */}
      <div className="w-[60%] relative z-10 px-14 py-10 flex flex-col">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-[#2d1a9e] rounded-xl flex items-center justify-center">
            <span className="text-white font-black text-2xl">F</span>
          </div>
          <div>
            <p className="font-black text-xl leading-none text-[#1a0f5e]">FinShield</p>
            <p className="text-[11px] tracking-[0.2em] text-gray-600 font-semibold">PROTECTION LAYER</p>
          </div>
        </div>

        <div className="mt-20 max-w-lg space-y-4">
          <h2 className="text-[48px] font-extrabold tracking-tight leading-none text-[#1c1059]">
            Hello!
          </h2>
          <p className="text-[20px] font-semibold text-[#2d1a9e] leading-snug">
            Welcome to the FinShield Security Workspace
          </p>
          <p className="text-[15px] text-[#4c476b] leading-relaxed">
            Real-time transaction monitoring, maker-checker approvals, and instant fraud alerts — built to keep every account protected.
          </p>
        </div>
      </div>

      {/* RIGHT - 40% - CARD */}
      <div className="w-[40%] relative z-10 flex items-center justify-center pr-16 py-6">
        <div className="w-full max-w-[380px] bg-[#fdfdf3] rounded-2xl p-8 shadow-[0_20px_60px_rgba(0,0,0,0.18)] -ml-6">

          {/* ===== SCREEN 1: ENTER EMAIL ===== */}
          {view === 'email' && (
            <form onSubmit={handleStart} className="space-y-5">
              <div>
                <h1 className="text-[28px] font-bold leading-none">Forgot Password</h1>
                <p className="text-[14px] text-gray-500 mt-2">
                  Enter your account email to continue
                </p>
              </div>

              <div>
                <label className="text-sm font-semibold block mb-2">Email</label>
                <input
                  className="w-full border border-gray-300 rounded-xl px-4 py-3 text-[14px] outline-none focus:border-2 focus:border-black bg-white"
                  type="email"
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError('');
                  }}
                  required
                />
              </div>

              {error && <p className="text-sm text-red-600">{error}</p>}

              <button
                disabled={busy}
                className="w-full bg-black text-white rounded-xl py-3 font-semibold hover:bg-gray-900 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Please wait...' : 'Continue'}
              </button>

              <p className="text-center text-sm text-gray-600">
                Remember your password?{' '}
                <Link to="/login" className="text-blue-800 font-bold hover:underline">
                  Login
                </Link>
              </p>
            </form>
          )}

          {/* ===== SCREEN 2: 6-DIGIT CODE ===== */}
          {view === 'otp' && (
            <form onSubmit={handleVerify} className="space-y-5">
              <div>
                <h1 className="text-[28px] font-bold leading-none">Verify Code</h1>
                <p className="text-[14px] text-gray-500 mt-2">
                  If this email is registered, a 6-digit code has been sent to it.
                </p>
              </div>

              {infoMsg && (
                <p className="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 font-medium">
                  {infoMsg}
                </p>
              )}

              <div>
                <input
                  className="w-full border border-gray-300 rounded-xl px-4 py-3 text-center text-[20px] font-mono tracking-[0.4em] outline-none focus:border-2 focus:border-black bg-white"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="••••••"
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, ''));
                    setError('');
                  }}
                  required
                />
                <div className="flex items-center justify-between mt-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      clearAlerts();
                      setOtp('');
                      setTimer(0);
                      setView('email');
                    }}
                    className="text-gray-600 hover:underline cursor-pointer"
                  >
                    Change email
                  </button>
                  {timer > 0 ? (
                    <span className="text-gray-500">Resend in {timer}s</span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResend}
                      className="text-blue-800 font-semibold hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      Resend OTP
                    </button>
                  )}
                </div>
              </div>

              {error && <p className="text-sm text-red-600">{error}</p>}

              <button
                disabled={busy}
                className="w-full bg-black text-white rounded-xl py-3 font-semibold hover:bg-gray-900 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Verifying...' : 'Verify Code'}
              </button>
            </form>
          )}

          {/* ===== SCREEN 3: NEW PASSWORD ===== */}
          {view === 'reset' && (
            <form onSubmit={handleReset} className="space-y-4">
              <div>
                <h1 className="text-[28px] font-bold leading-none">New Password</h1>
                <p className="text-[14px] text-gray-500 mt-2">
                  Choose a strong password you haven&apos;t used before
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold block mb-1.5">New Password</label>
                <div className="relative">
                  <input
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 pr-11 text-[14px] outline-none focus:border-2 focus:border-black bg-white"
                    type={showPass ? 'text' : 'password'}
                    placeholder="8+ chars, A-z, 0-9, symbol"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 text-base cursor-pointer"
                  >
                    {showPass ? '👁️' : '👁️‍🗨️'}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold block mb-1.5">Confirm Password</label>
                <input
                  className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-2 focus:border-black bg-white"
                  type={showPass ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  required
                />
              </div>

              {error && (
                <div className="text-xs text-red-600 space-y-1">
                  <p>{error}</p>
                  {errorDetails.length > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5">
                      {errorDetails.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <button
                disabled={busy}
                className="w-full bg-black text-white rounded-xl py-3 font-semibold hover:bg-gray-900 disabled:opacity-50 mt-1 cursor-pointer"
              >
                {busy ? 'Updating...' : 'Reset Password'}
              </button>

              <p className="text-center text-sm text-gray-600">
                Back to{' '}
                <Link to="/login" className="text-blue-800 font-bold hover:underline">
                  Login
                </Link>
              </p>
            </form>
          )}

        </div>
      </div>
    </div>
  );
}