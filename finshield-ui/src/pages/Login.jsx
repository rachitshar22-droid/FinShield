import { useState, useEffect } from 'react';
import { Navigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api } from '../api';

export default function Login() {
  const { user, login } = useAuth();
  const location = useLocation();

  // Views: 'login' | 'verify' | 'signup' | 'otp'
  const [view, setView] = useState('login');

  // Login states (no email prefill)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Signup flow states
  const [inviteCode, setInviteCode] = useState('');
  const [verifiedData, setVerifiedData] = useState(null);
  const [fullName, setFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPass, setSignupPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showSignupPass, setShowSignupPass] = useState(false);
  const [otp, setOtp] = useState('');
  const [timer, setTimer] = useState(0);

  // Common states
  const [error, setError] = useState('');
  const [errorDetails, setErrorDetails] = useState([]);
  const [successMsg, setSuccessMsg] = useState(location.state?.successMsg || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (location.state?.successMsg) {
      window.history.replaceState({}, '');
    }
  }, [location.state]);

  useEffect(() => {
    if (timer <= 0) return;
    const id = setTimeout(() => setTimer((t) => t - 1), 1000);
    return () => clearTimeout(id);
  }, [timer]);

  if (user) return <Navigate to="/dashboard" replace />;

  const clearAlerts = () => {
    setError('');
    setErrorDetails([]);
    setSuccessMsg('');
  };

  const switchView = (nextView) => {
    clearAlerts();
    setView(nextView);
  };

  const resetSignupFlow = () => {
    setInviteCode('');
    setVerifiedData(null);
    setFullName('');
    setSignupEmail('');
    setSignupPass('');
    setConfirmPass('');
    setOtp('');
    setTimer(0);
  };

  // 1. LOGIN SUBMIT
  const handleLogin = async (e) => {
    e.preventDefault();
    setBusy(true);
    clearAlerts();
    const err = await login(email, password);
    setBusy(false);
    if (err) setError(err);
  };

  // 2. VERIFY COMPANY ID -> POST /auth/signup/check-code
  const handleVerifyId = async (e) => {
    e.preventDefault();
    clearAlerts();
    const code = inviteCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

    if (code.length !== 10) {
      setError('Company ID must be 10 characters.');
      return;
    }

    setBusy(true);
    const r = await api('/auth/signup/check-code', { code });
    setBusy(false);

    if (!r.ok) {
      setError(r.data.error || 'Invalid or expired ID');
      return;
    }

    setVerifiedData({ code, ...r.data });
    setFullName(r.data.name || '');
    setSignupEmail(r.data.email || '');
    setSignupPass('');
    setConfirmPass('');
    setOtp('');
    setView('signup');
  };

  // 3. SIGNUP DETAILS -> POST /auth/signup/start
  const handleSendOtp = async (e) => {
    e.preventDefault();
    clearAlerts();

    if (signupPass !== confirmPass) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    const r = await api('/auth/signup/start', {
      name: fullName.trim(),
      email: signupEmail.trim(),
      password: signupPass
    });
    setBusy(false);

    if (r.status === 401) {
      resetSignupFlow();
      setView('verify');
      setError(r.data.error || 'Session expired, enter your ID again');
      return;
    }

    if (!r.ok) {
      setError(r.data.error || 'Could not start signup');
      if (Array.isArray(r.data.details) && r.data.details.length > 0) {
        setErrorDetails(r.data.details);
      }
      return;
    }

    setSignupEmail(r.data.email || signupEmail.trim());
    setTimer(r.data.resendAfter ?? 30);
    setOtp('');
    setView('otp');
  };

  // 4. RESEND OTP -> POST /auth/signup/resend
  const handleResendOtp = async () => {
    if (busy || timer > 0) return;
    clearAlerts();
    setBusy(true);
    const r = await api('/auth/signup/resend');
    setBusy(false);

    if (r.ok) {
      setOtp('');
      setTimer(r.data.resendAfter ?? 30);
      setSuccessMsg('A new code has been sent to your email.');
      return;
    }

    if (r.status === 429 && r.data.retryAfter) {
      setTimer(r.data.retryAfter);
      setError(r.data.error || 'Please wait before requesting another code.');
      return;
    }

    if (r.status === 401) {
      const msg = r.data.error || 'Session expired';
      if (msg.toLowerCase().includes('id')) {
        resetSignupFlow();
        setView('verify');
      } else {
        setView('signup');
      }
      setError(msg);
      return;
    }

    setError(r.data.error || 'Could not resend code');
  };

  // 5. VERIFY OTP -> POST /auth/signup/verify
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    clearAlerts();

    if (otp.length !== 6) {
      setError('Enter the 6-digit code.');
      return;
    }

    setBusy(true);
    const r = await api('/auth/signup/verify', { otp });
    setBusy(false);

    if (r.ok) {
      resetSignupFlow();
      setEmail('');
      setPassword('');
      setSuccessMsg('Account created successfully. Please login.');
      setView('login');
      return;
    }

    if (r.status === 401) {
      if (typeof r.data.attemptsLeft === 'number') {
        setError(`${r.data.error || 'Wrong code'} (${r.data.attemptsLeft} attempts left)`);
        return;
      }
      const msg = r.data.error || 'Verification failed';
      if (msg.toLowerCase().includes('id')) {
        resetSignupFlow();
        setView('verify');
      }
      setError(msg);
      return;
    }

    setError(r.data.error || 'Verification failed');
  };

  const nameLocked = Boolean(verifiedData?.name);
  const emailLocked = Boolean(verifiedData?.email);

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
          <linearGradient id="waveBack" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#7768d8" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#5c4bc9" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#4635b5" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="waveFront" x1="0%" y1="0%" x2="100%" y2="20%">
            <stop offset="0%" stopColor="#3522ad" />
            <stop offset="55%" stopColor="#26158f" />
            <stop offset="100%" stopColor="#1b0e6e" />
          </linearGradient>
        </defs>
        <path
          d="M0,152 C320,212 680,196 1040,108 C1220,64 1350,46 1440,40 L1440,320 L0,320 Z"
          fill="url(#waveBack)"
        />
        <path
          d="M0,176 C320,238 690,218 1060,128 C1235,86 1355,68 1440,62 L1440,320 L0,320 Z"
          fill="url(#waveFront)"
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

          {/* ===== VIEW 1: LOGIN ===== */}
          {view === 'login' && (
            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <h1 className="text-[30px] font-bold leading-none">Welcome back!</h1>
                <p className="text-[14px] text-gray-500 mt-2">Sign in to your account to continue</p>
              </div>

              {successMsg && (
                <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-xl px-3.5 py-2.5 font-medium">
                  {successMsg}
                </p>
              )}

              <div>
                <label className="text-sm font-semibold block mb-2">Email</label>
                <input
                  className="w-full border border-gray-300 rounded-xl px-4 py-3 text-[14px] outline-none focus:border-2 focus:border-black bg-white"
                  type="email"
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <div className='flex items-center justify-between mb-2'>
                <label className="text-sm font-semibold ">Password</label>
                
                <Link to="/forgot-password" className="text-sm font-medium text-blue-800 hover:underline">
                  Forgot password?
                </Link>
                </div>
              
                <div className="relative">
                  <input
                    className="w-full border border-gray-300 rounded-xl px-4 py-3 pr-12 text-[14px] outline-none focus:border-2 focus:border-black bg-white"
                    type={showPass ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 text-lg cursor-pointer"
                  >
                    {showPass ? '👁️' : '👁️‍🗨️'}
                  </button>
                </div>
              </div>

              

              {error && <p className="text-sm text-red-600">{error}</p>}

              <button
                disabled={busy}
                className="w-full bg-black text-white rounded-xl py-3 font-semibold hover:bg-gray-900 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Please wait...' : 'Login'}
              </button>

              <p className="text-center text-sm text-gray-600">
                Don't have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchView('verify')}
                  className="text-blue-800 font-bold hover:underline cursor-pointer"
                >
                  Sign up
                </button>
              </p>
            </form>
          )}

          {/* ===== VIEW 2: VERIFY COMPANY ID ===== */}
          {view === 'verify' && (
            <form onSubmit={handleVerifyId} className="space-y-5">
              <div>
                <h1 className="text-[28px] font-bold leading-none">Verify Identity</h1>
                <p className="text-[14px] text-gray-500 mt-2">
                  Enter your company-issued ID to continue
                </p>
              </div>

              <div>
                <input
                  className="w-full border border-gray-300 rounded-xl px-4 py-3 text-[15px] font-mono tracking-[0.16em] uppercase outline-none focus:border-2 focus:border-black bg-white"
                  type="text"
                  maxLength={10}
                  placeholder="XXXXXXXXXX"
                  value={inviteCode}
                  onChange={(e) => {
                    setInviteCode(e.target.value.toUpperCase());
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
                {busy ? 'Verifying...' : 'Continue'}
              </button>

              <p className="text-center text-sm text-gray-600">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchView('login')}
                  className="text-blue-800 font-bold hover:underline cursor-pointer"
                >
                  Login
                </button>
              </p>
            </form>
          )}

          {/* ===== VIEW 3: SIGNUP FORM (AUTO-LOCKED ROLE) ===== */}
          {view === 'signup' && verifiedData && (
            <form onSubmit={handleSendOtp} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h1 className="text-[26px] font-bold leading-none">Create Account</h1>
                <button
                  type="button"
                  onClick={() => {
                    resetSignupFlow();
                    switchView('verify');
                  }}
                  className="text-xs font-semibold text-blue-800 hover:underline cursor-pointer"
                >
                  Change ID
                </button>
              </div>

              {/* Verified Company + Locked Role */}
              <div className="bg-[#f1effc] border border-[#d6d0f5] rounded-xl px-3.5 py-2.5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-gray-500 font-medium leading-none">Company</p>
                  <p className="text-[13.5px] font-bold text-[#1a0f5e] mt-1">
                    {verifiedData.companyName}
                  </p>
                </div>
                <span className="bg-[#2d1a9e] text-white px-2.5 py-1 rounded-lg text-[11px] font-bold tracking-wider select-none">
                  {verifiedData.role}
                </span>
              </div>

              <div>
                <label className="text-xs font-semibold block mb-1.5">Full Name</label>
                <input
                  className={`w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-[14px] outline-none ${
                    nameLocked
                      ? 'bg-gray-100 text-gray-600 cursor-not-allowed'
                      : 'focus:border-2 focus:border-black bg-white'
                  }`}
                  type="text"
                  placeholder="Ravi Kumar"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={nameLocked}
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold block mb-1.5">Work Email</label>
                <input
                  className={`w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-[14px] outline-none ${
                    emailLocked
                      ? 'bg-gray-100 text-gray-600 cursor-not-allowed'
                      : 'focus:border-2 focus:border-black bg-white'
                  }`}
                  type="email"
                  placeholder="your@email.com"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  disabled={emailLocked}
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold block mb-1.5">Password</label>
                <div className="relative">
                  <input
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 pr-11 text-[14px] outline-none focus:border-2 focus:border-black bg-white"
                    type={showSignupPass ? 'text' : 'password'}
                    placeholder="8+ chars, A-z, 0-9, symbol"
                    value={signupPass}
                    onChange={(e) => setSignupPass(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignupPass(!showSignupPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 text-base cursor-pointer"
                  >
                    {showSignupPass ? '👁️' : '👁️‍🗨️'}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold block mb-1.5">Confirm Password</label>
                <input
                  className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-2 focus:border-black bg-white"
                  type={showSignupPass ? 'text' : 'password'}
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
                {busy ? 'Sending OTP...' : 'Continue'}
              </button>

              <p className="text-center text-sm text-gray-600">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    resetSignupFlow();
                    switchView('login');
                  }}
                  className="text-blue-800 font-bold hover:underline cursor-pointer"
                >
                  Login
                </button>
              </p>
            </form>
          )}

          {/* ===== VIEW 4: EMAIL OTP ===== */}
          {view === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div>
                <h1 className="text-[28px] font-bold leading-none">Verify Email</h1>
                <p className="text-[14px] text-gray-500 mt-2">
                  Enter the 6-digit code sent to <span className="font-semibold text-black">{signupEmail}</span>
                </p>
              </div>

              {successMsg && (
                <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded-xl px-3 py-2 font-medium">
                  {successMsg}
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
                      setOtp('');
                      switchView('signup');
                    }}
                    className="text-gray-600 hover:underline cursor-pointer"
                  >
                    Edit details
                  </button>
                  {timer > 0 ? (
                    <span className="text-gray-500">Resend in {timer}s</span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResendOtp}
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
                {busy ? 'Creating Account...' : 'Verify & Sign up'}
              </button>
            </form>
          )}

        </div>
      </div>
    </div>
  );
}