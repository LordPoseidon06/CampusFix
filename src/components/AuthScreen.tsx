import { useState } from 'react';
import { ArrowRight, CheckCircle2, MapPin, ShieldCheck, Wrench } from 'lucide-react';
import { CAMPUS_HERO_IMAGE } from '../data/campusData';

interface AuthScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onEnterPreview: (role: 'student' | 'admin') => void;
  authError: string | null;
  isSigningIn: boolean;
}

export function AuthScreen({
  onGoogleSignIn,
  onEnterPreview,
  authError,
  isSigningIn,
}: AuthScreenProps) {
  const [heroError, setHeroError] = useState(false);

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
          onClick={() => onEnterPreview('student')}
          className="px-4 py-2 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Open Workspace
        </button>
      </header>

      {/* Split Hero */}
      <main className="flex-1 flex flex-col justify-center max-w-7xl w-full mx-auto px-6 lg:px-10 py-8 lg:py-12">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance] mb-5">
              Report campus repairs once. Track every step until fixed.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
              One workspace for students, staff, and facilities teams to report broken projectors,
              faulty sockets, leaking hostel pipes, Wi-Fi outages, and washroom issues — with AI
              triage, duplicate detection, and a live campus map.
            </p>

            {authError && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700"
              >
                {authError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 mb-6">
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={isSigningIn}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 text-sm font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#ffffff"
                    d="M21.35 11.1H12v2.9h5.35c-.23 1.5-1.73 4.4-5.35 4.4-3.22 0-5.85-2.66-5.85-5.95S8.78 6.5 12 6.5c1.83 0 3.06.78 3.76 1.45l2.56-2.46C16.68 3.96 14.54 3 12 3 7.03 3 3 7.03 3 12s4.03 9 9 9c5.2 0 8.65-3.65 8.65-8.8 0-.59-.07-1.05-.15-1.1z"
                  />
                </svg>
                {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
              </button>

              <button
                type="button"
                onClick={() => onEnterPreview('student')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap"
              >
                Try Student Demo
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-500">
              <button
                type="button"
                onClick={() => onEnterPreview('admin')}
                className="font-medium text-[#2563EB] hover:underline whitespace-nowrap"
              >
                Preview Admin Dashboard
              </button>
              <span aria-hidden="true">·</span>
              <span>Cloud sync enabled with Google sign-in</span>
            </div>
            <p className="mt-3 text-xs text-slate-500 leading-relaxed max-w-lg">
              Accepts <span className="font-medium text-slate-700">@gmail.com</span>, <span className="font-medium text-slate-700">@ucc.edu.gh</span>, <span className="font-medium text-slate-700">@stu.ucc.edu.gh</span>, and any Google-linked <span className="font-medium text-slate-700">@outlook.com</span> or <span className="font-medium text-slate-700">@yahoo.com</span> email. Authorized admins automatically unlock the Admin Console after signing in.
            </p>
          </div>

          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 min-h-[300px] lg:min-h-[430px]">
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
                University of Cape Coast · Old Site, New Site & Akotokyir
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
              AI Triage & Assistant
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
            02. Admin verifies & assigns <span className="mx-2 text-slate-300">→</span>
            03. Technician repairs <span className="mx-2 text-slate-300">→</span>
            04. Resolution note sent
          </p>
          <p className="text-xs text-slate-500">CampusFix Facilities Portal</p>
        </section>
      </main>
    </div>
  );
}
