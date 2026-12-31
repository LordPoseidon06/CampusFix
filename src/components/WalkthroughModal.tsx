import { useState } from 'react';
import {
  X,
  ArrowLeft,
  ArrowRight,
  PlusCircle,
  Sparkles,
  MapPin,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import type { ActiveView } from '../types';

interface WalkthroughModalProps {
  isOpen: boolean;
  isAdmin?: boolean;
  onClose: () => void;
  onNavigate: (view: ActiveView) => void;
}

const STEPS: Array<{
  title: string;
  body: string;
  ctaLabel: string;
  targetView: ActiveView;
  icon: typeof PlusCircle;
  tint: string;
}> = [
  {
    title: '01. Submit a Campus Issue in Seconds',
    body: 'Pick the building and room, describe what is broken (projector, socket, pipe leak, Wi-Fi, desk, or washroom), and attach a photo. Images are compressed automatically for fast upload.',
    ctaLabel: 'Open Report Form',
    targetView: 'report',
    icon: PlusCircle,
    tint: '#2563EB',
  },
  {
    title: '02. Use AI Triage & Duplicate Detection',
    body: 'Not sure how to categorize a problem? Click Auto-Categorize with AI or chat with the AI Reporting Assistant. CampusFix also flags matching open issues so you can follow existing reports instead of duplicating them.',
    ctaLabel: 'Try AI Triage',
    targetView: 'report',
    icon: Sparkles,
    tint: '#4F46E5',
  },
  {
    title: '03. Explore the Interactive Campus Map',
    body: 'Switch to the Campus Map to see live hotspots across real UCC halls, lecture theatres, and landmarks, toggle the urgency heatmap, and click any location to report an issue right there.',
    ctaLabel: 'View Campus Map',
    targetView: 'map',
    icon: MapPin,
    tint: '#0D9488',
  },
  {
    title: '04. Track Every Lifecycle Stage',
    body: 'Open any ticket to monitor its live progress bar from Submitted → Admin Reviewed → Team Notified → In Progress → Resolved, read technician notes, and receive status update notifications.',
    ctaLabel: 'See My Reports',
    targetView: 'my-issues',
    icon: Clock,
    tint: '#D97706',
  },
  {
    title: '05. Manage Everything in Admin Mode',
    body: 'Switch to the Admin Dashboard to view all campus reports, assign maintenance personnel, update statuses with resolution notes, and explore live analytics charts.',
    ctaLabel: 'Open Admin Queue',
    targetView: 'admin-queue',
    icon: ShieldCheck,
    tint: '#059669',
  },
];

export function WalkthroughModal({ isOpen, isAdmin = false, onClose, onNavigate }: WalkthroughModalProps) {
  const [stepIndex, setStepIndex] = useState(0);

  if (!isOpen) return null;

  const visibleSteps = isAdmin ? STEPS : STEPS.filter((s) => s.targetView !== 'admin-queue');
  const safeIndex = Math.min(stepIndex, visibleSteps.length - 1);
  const step = visibleSteps[safeIndex];
  const Icon = step.icon;
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === visibleSteps.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="walkthrough-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-5 pb-4 flex items-center justify-between border-b border-slate-100">
          <div className="flex items-center gap-1.5">
            {visibleSteps.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                aria-label={`Go to tutorial step ${idx + 1}`}
                onClick={() => setStepIndex(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === safeIndex ? 'w-7 bg-[#2563EB]' : idx < safeIndex ? 'w-3 bg-[#93C5FD]' : 'w-3 bg-slate-200'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Skip tutorial"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 sm:p-7">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center text-white mb-5"
            style={{ backgroundColor: step.tint }}
            aria-hidden="true"
          >
            <Icon className="w-6 h-6" />
          </div>

          <p className="text-xs font-mono tabular-nums font-semibold text-slate-500 mb-1.5">
            Step {safeIndex + 1} of {visibleSteps.length}
          </p>
          <h2
            id="walkthrough-title"
            className="font-display text-xl font-extrabold text-slate-900 mb-2.5"
          >
            {step.title}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed mb-5">{step.body}</p>

          <button
            type="button"
            onClick={() => {
              onNavigate(step.targetView);
              onClose();
            }}
            className="text-xs font-semibold text-[#2563EB] hover:underline"
          >
            Jump directly to: {step.ctaLabel} →
          </button>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => (isFirst ? onClose() : setStepIndex((i) => i - 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
          >
            {isFirst ? (
              'Skip Tour'
            ) : (
              <>
                <ArrowLeft className="w-4 h-4" />
                Back
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => (isLast ? onClose() : setStepIndex((i) => i + 1))}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors"
          >
            {isLast ? 'Finish Tour' : 'Next'}
            {!isLast && <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
