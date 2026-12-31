import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  User,
  Wrench,
} from 'lucide-react';
import { CAMPUS_HERO_IMAGE } from '../data/campusData';

interface AuthScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (name: string, email: string, password: string) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  onEnterStudentDemo: () => void;
  authError: string | null;
  authNotice: string | null;
  isSigningIn: boolean;
}

type AuthMode = 'signin' | 'signup' | 'reset';

export function AuthScreen({
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onPasswordReset,
  onEnterStudentDemo,
  authError,
  authNotice,
  isSigningIn,
}: AuthScreenProps) {
  const [heroError, setHeroError] = useState(false);
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const displayedError = localError || authError;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const trimmedEmail = email.trim();

    if (!trimmedEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmedEmail)) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    if (mode === 'reset') {
      await onPasswordReset(trimmedEmail);
      return;
    }

    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup') {
      if (name.trim().length < 2) {
        setLocalError('Please enter your full name.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      await onEmailSignUp(name.trim(), trimmedEmail, password);
      return;
    }

    await onEmailSignIn(trimmedEmail, password);
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="w-full max-w-7xl mx-auto px-6 lg:px-10 h-20 flex items-center justify-between gap-8">
        <span className="font-display text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          CampusFix
        </span>
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
          <a href="#capabilities" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Features
          </a>
          <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            How It Works
          </a>
        </nav>
        <button
          type="button"
          onClick={onEnterStudentDemo}
          className="px-4 py-2 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Try Student Demo
        </button>
      </header>

      {/* Split Hero with Email/Password + Google Auth Card */}
      <main className="flex-1 flex flex-col justify-center max-w-7xl w-full mx-auto px-6 lg:px-10 py-6 lg:py-10">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Auth Card */}
          <div className="lg:col-span-6">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance] mb-3">
              Report campus repairs once. Track every step.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl mb-6">
              Sign in with your email and password or Google account. Supports{' '}
              <span className="font-medium text-slate-800">@ucc.edu.gh</span>,{' '}
              <span className="font-medium text-slate-800">@stu.ucc.edu.gh</span>,{' '}
              <span className="font-medium text-slate-800">@gmail.com</span>,{' '}
              <span className="font-medium text-slate-800">@outlook.com</span>, and more.
            </p>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm max-w-md">
              {/* Segmented tabs */}
              {mode !== 'reset' ? (
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-5">
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className={`py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors ${
                      mode === 'signin'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className={`py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors ${
                      mode === 'signup'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              ) : (
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900">Reset password</h2>
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    Back to Sign In
                  </button>
                </div>
              )}

              {displayedError && (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 leading-relaxed"
                >
                  {displayedError}
                </div>
              )}

              {authNotice && (
                <div
                  role="status"
                  className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 leading-relaxed"
                >
                  {authNotice}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'signup' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Ama Mensah"
                        autoComplete="name"
                        required
                        className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@ucc.edu.gh or name@gmail.com"
                      autoComplete="email"
                      required
                      className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700">
                        Password
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="text-xs font-medium text-[#2563EB] hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                        required
                        className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'signup' && (
                  <div>
                    <label htmlFor="auth-confirm" className="block text-xs font-semibold text-slate-700 mb-1">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-confirm"
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        autoComplete="new-password"
                        required
                        className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSigningIn}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors"
                >
                  {isSigningIn
                    ? 'Please wait...'
                    : mode === 'signin'
                    ? 'Sign In with Email'
                    : mode === 'signup'
                    ? 'Create Free Account'
                    : 'Send Reset Link'}
                  {!isSigningIn && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>

              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center" aria-hidden="true">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-2.5 text-slate-500 font-medium">or continue with</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={isSigningIn}
                className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 rounded-lg transition-colors"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#ffffff"
                    d="M21.35 11.1H12v2.9h5.35c-.23 1.5-1.73 4.4-5.35 4.4-3.22 0-5.85-2.66-5.85-5.95S8.78 6.5 12 6.5c1.83 0 3.06.78 3.76 1.45l2.56-2.46C16.68 3.96 14.54 3 12 3 7.03 3 3 7.03 3 12s4.03 9 9 9c5.2 0 8.65-3.65 8.65-8.8 0-.59-.07-1.05-.15-1.1z"
                  />
                </svg>
                Continue with Google
              </button>

              <p className="mt-3.5 text-[11px] text-slate-500 text-center leading-relaxed">
                Admin pages stay hidden and unlock automatically only for verified, authorized administrator accounts.
              </p>
            </div>
          </div>

          {/* Right: Campus Visual */}
          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 min-h-[320px] lg:min-h-[520px] self-stretch">
            {!heroError ? (
              <img
                src={CAMPUS_HERO_IMAGE}
                alt="Sunny modern university campus quadrangle with glass lecture halls and paved walkways"
                referrerPolicy="no-referrer"
                onError={() => setHeroError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#1E3A8A] to-[#0D9488] flex items-center justify-center p-10 text-white text-center">
                <div>
                  <MapPin className="w-10 h-10 mx-auto mb-3 opacity-80" />
                  <p className="font-display text-xl font-bold">Smart Campus Operations</p>
                </div>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
            <div className="absolute bottom-0 inset-x-0 p-6 sm:p-8 text-white">
              <p className="text-xs font-medium text-sky-200 mb-1.5">
                University of Cape Coast · Old Site, New Site &amp; Akotokyir
              </p>
              <p className="font-display text-lg sm:text-xl font-bold leading-snug max-w-md">
                From lecture hall projectors to hostel plumbing, every report moves straight to the right technician.
              </p>
            </div>
          </div>
        </div>

        {/* Clean 4-column feature strip below hero split */}
        <section
          id="capabilities"
          className="mt-12 pt-10 border-t border-slate-200 grid sm:grid-cols-2 lg:grid-cols-4 gap-8"
        >
          <div>
            <MapPin className="w-5 h-5 text-[#2563EB] mb-3" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900 mb-1">
              Interactive Campus Map
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Pinpoint rooms across UCC halls, lecture theatres, and labs to spot hotspots at a glance.
            </p>
          </div>
          <div>
            <Wrench className="w-5 h-5 text-[#0D9488] mb-3" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900 mb-1">
              AI Triage &amp; Assistant
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Auto-categorizes photos and descriptions while guiding students to submit complete reports.
            </p>
          </div>
          <div>
            <ShieldCheck className="w-5 h-5 text-[#D97706] mb-3" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900 mb-1">
              Duplicate Detection
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Flags open tickets in the same building so students can follow an existing report instead.
            </p>
          </div>
          <div>
            <CheckCircle2 className="w-5 h-5 text-[#059669] mb-3" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900 mb-1">
              Full Lifecycle Tracking
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Follow Submitted, Reviewed, Team Notified, In Progress, and Resolved updates with alerts.
            </p>
          </div>
        </section>

        <section
          id="workflow"
          className="mt-10 pt-8 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-sm text-slate-500"
        >
          <p className="font-medium text-slate-700">
            01. Report with photo <span className="mx-2 text-slate-300">→</span>
            02. Admin verifies &amp; assigns <span className="mx-2 text-slate-300">→</span>
            03. Technician repairs <span className="mx-2 text-slate-300">→</span>
            04. Resolution note sent
          </p>
          <p className="text-xs text-slate-500">CampusFix Facilities Portal</p>
        </section>
      </main>
    </div>
  );
}
