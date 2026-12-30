import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  X,
  AlertTriangle,
  Sparkles,
  Loader2,
  MapPin,
  ThumbsUp,
  CheckCircle2,
  Bot,
} from 'lucide-react';
import type {
  AIAssistantDraft,
  AICategorizeResult,
  CampusIssue,
  IssueCategory,
  IssuePriority,
} from '../types';
import { CAMPUS_BUILDINGS, CATEGORY_META, PRIORITY_META, STATUS_META } from '../data/campusData';
import { findDuplicateIssues, validateIssueInput } from '../utils/issueLogic';
import { compressImageToDataUrl } from '../lib/imageUtils';
import { AIAssistantPanel } from './AIAssistantPanel';

interface ReportIssueViewProps {
  existingIssues: CampusIssue[];
  currentUserId: string;
  prefilledBuildingId?: string;
  prefilledRoom?: string;
  onClearPrefill?: () => void;
  onSubmitIssue: (payload: {
    title: string;
    description: string;
    category: IssueCategory;
    priority: IssuePriority;
    buildingId: string;
    room: string;
    photoDataUrl?: string;
    aiCategorySuggestion?: string;
    aiReasoning?: string;
    duplicateOfId?: string;
  }) => Promise<void>;
  onFollowExisting: (issueId: string) => void;
  onOpenMapPicker: () => void;
}

export function ReportIssueView({
  existingIssues,
  currentUserId,
  prefilledBuildingId,
  prefilledRoom,
  onClearPrefill,
  onSubmitIssue,
  onFollowExisting,
  onOpenMapPicker,
}: ReportIssueViewProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IssueCategory>('projector_av');
  const [priority, setPriority] = useState<IssuePriority>('medium');
  const [buildingId, setBuildingId] = useState(prefilledBuildingId || 'calc-theatre');
  const [room, setRoom] = useState(prefilledRoom || '');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // AI categorization state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AICategorizeResult | null>(null);

  // AI duplicate deep check
  const [aiDupLoading, setAiDupLoading] = useState(false);
  const [aiDupNote, setAiDupNote] = useState<string | null>(null);
  const [aiDupIds, setAiDupIds] = useState<Record<string, string>>({});
  const [ignoreDuplicates, setIgnoreDuplicates] = useState(false);

  // Mobile assistant toggle
  const [showAssistantMobile, setShowAssistantMobile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (prefilledBuildingId) {
      setBuildingId(prefilledBuildingId);
      setRoom(prefilledRoom || '');
      onClearPrefill?.();
    } else if (prefilledRoom) {
      setRoom(prefilledRoom);
      onClearPrefill?.();
    }
  }, [prefilledBuildingId, prefilledRoom, onClearPrefill]);

  const selectedBuilding = useMemo(
    () => CAMPUS_BUILDINGS.find((b) => b.id === buildingId) || CAMPUS_BUILDINGS[0],
    [buildingId]
  );

  // Instant deterministic duplicate detection as student types
  const localDuplicates = useMemo(() => {
    if (title.trim().length < 3 && description.trim().length < 8) return [];
    return findDuplicateIssues(
      { title, description, buildingId, room, category },
      existingIssues,
      0.42
    );
  }, [title, description, buildingId, room, category, existingIssues]);

  const mergedDuplicates = useMemo(() => {
    const map = new Map<string, { issue: CampusIssue; score: number; reasons: string[] }>();
    for (const d of localDuplicates) {
      map.set(d.issue.id, d);
    }
    for (const [id, reason] of Object.entries(aiDupIds)) {
      const issue = existingIssues.find((i) => i.id === id);
      if (issue && !map.has(id)) {
        map.set(id, { issue, score: 0.82, reasons: [`AI match: ${reason}`] });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.score - a.score);
  }, [localDuplicates, aiDupIds, existingIssues]);

  const handlePhotoUpload = async (file: File | null) => {
    if (!file) return;
    setPhotoError(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoDataUrl(compressed);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Failed to process photo.');
    }
  };

  const handleRunAICategorize = async () => {
    if (description.trim().length < 5 && title.trim().length < 4 && !photoDataUrl) {
      setAiError('Add a short description or photo first so AI can classify it.');
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/categorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description: description || title,
          buildingName: selectedBuilding.name,
          room,
          imageDataUrl: photoDataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data?.error || 'AI categorization failed.');
        return;
      }
      setAiResult(data as AICategorizeResult);
      setCategory(data.category);
      setPriority(data.priority);
      if (!title.trim() && data.suggestedTitle) {
        setTitle(data.suggestedTitle);
      }
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next.category;
        delete next.priority;
        return next;
      });
    } catch {
      setAiError('Could not reach AI triage service right now.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleRunAIDuplicateCheck = async () => {
    const active = existingIssues
      .filter((i) => !['resolved', 'closed'].includes(i.status))
      .slice(0, 20)
      .map((i) => ({
        id: i.id,
        ticketCode: i.ticketCode,
        title: i.title,
        description: i.description.slice(0, 400),
        buildingId: i.buildingId,
        room: i.room,
        category: i.category,
        status: i.status,
      }));

    if (active.length === 0) {
      setAiDupNote('No open campus reports found to compare against.');
      return;
    }

    setAiDupLoading(true);
    setAiDupNote(null);
    try {
      const res = await fetch('/api/ai/duplicates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidate: { title, description, buildingId, room, category },
          existingIssues: active,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiDupNote(data?.error || 'AI duplicate scan unavailable.');
        return;
      }
      const nextMap: Record<string, string> = {};
      for (const m of data.matches || []) {
        nextMap[m.issueId] = m.reason;
      }
      setAiDupIds(nextMap);
      setIgnoreDuplicates(false);
      setAiDupNote(
        (data.matches || []).length > 0
          ? `AI found ${data.matches.length} possible duplicate(s) below.`
          : 'No semantic duplicates detected among open campus issues.'
      );
    } catch {
      setAiDupNote('Network error during AI duplicate check.');
    } finally {
      setAiDupLoading(false);
    }
  };

  const handleApplyAssistantDraft = (draft: AIAssistantDraft) => {
    setTitle(draft.title);
    setDescription(draft.description);
    if (draft.category in CATEGORY_META) setCategory(draft.category);
    if (draft.priority in PRIORITY_META) setPriority(draft.priority);
    if (CAMPUS_BUILDINGS.some((b) => b.id === draft.buildingId)) {
      setBuildingId(draft.buildingId);
    }
    if (draft.room) setRoom(draft.room);
    setFormErrors({});
    setIgnoreDuplicates(false);
    setShowAssistantMobile(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateIssueInput({
      title,
      description,
      buildingId,
      room,
      category,
      priority,
      photoDataUrl,
    });
    setFormErrors(check.errors);
    if (!check.valid) return;

    setIsSubmitting(true);
    try {
      await onSubmitIssue({
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
        buildingId,
        room: room.trim(),
        photoDataUrl,
        aiCategorySuggestion: aiResult?.category,
        aiReasoning: aiResult?.reasoning,
      });
      setTitle('');
      setDescription('');
      setRoom('');
      setPhotoDataUrl(undefined);
      setAiResult(null);
      setAiDupIds({});
      setAiDupNote(null);
      setIgnoreDuplicates(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Report a Campus Issue
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Add location details and a photo. AI can auto-categorize your report and flag duplicates automatically.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAssistantMobile((prev) => !prev)}
          className="xl:hidden inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap"
        >
          <Bot className="w-4 h-4" />
          {showAssistantMobile ? 'Hide AI Assistant' : 'Ask AI Assistant'}
        </button>
      </div>

      <div className="grid xl:grid-cols-12 gap-6 items-start">
        {/* Main Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          {/* Duplicate Warning Banner */}
          {mergedDuplicates.length > 0 && !ignoreDuplicates && (
            <div
              role="region"
              aria-label="Possible duplicate reports detected"
              className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-amber-950">
                    Similar open report{mergedDuplicates.length > 1 ? 's' : ''} already found
                  </p>
                  <p className="text-xs text-amber-800 mt-0.5">
                    Save time by following an existing report so maintenance knows how many students are affected.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {mergedDuplicates.map(({ issue, score, reasons }) => {
                  const alreadyFollowing = issue.upvoterIds.includes(currentUserId);
                  return (
                    <div
                      key={issue.id}
                      className="p-3 bg-white border border-amber-200/80 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500">
                          <span className="font-mono tabular-nums font-semibold text-slate-700">
                            {issue.ticketCode}
                          </span>{' '}
                          · {STATUS_META[issue.status].label} ·{' '}
                          <span className="font-mono tabular-nums">{Math.round(score * 100)}%</span> match
                        </p>
                        <p className="text-sm font-bold text-slate-900 leading-snug">{issue.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{reasons.join(' · ')}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onFollowExisting(issue.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        {alreadyFollowing ? 'Open Existing' : 'Track Existing (+1)'}
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setIgnoreDuplicates(true)}
                className="text-xs font-semibold text-amber-900 underline"
              >
                My issue is separate — continue submitting
              </button>
            </div>
          )}

          {/* Location row */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="issue-building" className="text-sm font-semibold text-slate-800">
                  UCC Building / Hall
                </label>
                <button
                  type="button"
                  onClick={onOpenMapPicker}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                >
                  <MapPin className="w-3 h-3" />
                  Pick on Map
                </button>
              </div>
              <select
                id="issue-building"
                value={buildingId}
                onChange={(e) => {
                  setBuildingId(e.target.value);
                  setIgnoreDuplicates(false);
                  setFormErrors((prev) => ({ ...prev, buildingId: '' }));
                }}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
              >
                {(
                  [
                    'New Site (Northern Campus)',
                    'Old Site (Southern Campus)',
                    'Akotokyir & North',
                  ] as const
                ).map((area) => (
                  <optgroup key={area} label={area}>
                    {CAMPUS_BUILDINGS.filter((b) => b.campusArea === area).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {formErrors.buildingId && (
                <p className="mt-1 text-xs text-rose-600">{formErrors.buildingId}</p>
              )}
            </div>

            <div>
              <label htmlFor="issue-room" className="block text-sm font-semibold text-slate-800 mb-1.5">
                Room / Floor / Area
              </label>
              <input
                id="issue-room"
                type="text"
                maxLength={64}
                value={room}
                onChange={(e) => {
                  setRoom(e.target.value);
                  setIgnoreDuplicates(false);
                  setFormErrors((prev) => ({ ...prev, room: '' }));
                }}
                placeholder="e.g. CALC 101 or Casford Block 2A"
                className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] ${
                  formErrors.room ? 'border-rose-400' : 'border-slate-200'
                }`}
              />
              {formErrors.room && <p className="mt-1 text-xs text-rose-600">{formErrors.room}</p>}
            </div>
          </div>

          {/* Quick room buttons */}
          <div className="flex flex-wrap items-center gap-1.5 -mt-2">
            <span className="text-xs text-slate-500 mr-1">Common areas:</span>
            {selectedBuilding.commonRooms.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setRoom(r);
                  setFormErrors((prev) => ({ ...prev, room: '' }));
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                  room === r
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          {/* Title */}
          <div>
            <label htmlFor="issue-title" className="block text-sm font-semibold text-slate-800 mb-1.5">
              Issue Summary Title
            </label>
            <input
              id="issue-title"
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setIgnoreDuplicates(false);
                setFormErrors((prev) => ({ ...prev, title: '' }));
              }}
              placeholder="e.g. Flickering classroom projector losing HDMI signal"
              className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] ${
                formErrors.title ? 'border-rose-400' : 'border-slate-200'
              }`}
            />
            {formErrors.title && <p className="mt-1 text-xs text-rose-600">{formErrors.title}</p>}
          </div>

          {/* Description */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label htmlFor="issue-description" className="text-sm font-semibold text-slate-800">
                Detailed Description
              </label>
              <button
                type="button"
                onClick={handleRunAICategorize}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
              >
                {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Auto-Categorize with AI
              </button>
            </div>
            <textarea
              id="issue-description"
              rows={4}
              maxLength={1500}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setIgnoreDuplicates(false);
                setFormErrors((prev) => ({ ...prev, description: '' }));
              }}
              placeholder="Describe what happened, when it started, any visible damage, and if it creates a safety hazard..."
              className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] ${
                formErrors.description ? 'border-rose-400' : 'border-slate-200'
              }`}
            />
            {formErrors.description && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.description}</p>
            )}
          </div>

          {/* AI Result Callout */}
          {aiError && (
            <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {aiError}
            </div>
          )}
          {aiResult && (
            <div className="p-3.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs space-y-1">
              <p className="font-bold text-[#1E3A8A] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" />
                AI applied {CATEGORY_META[aiResult.category]?.shortLabel} ·{' '}
                {PRIORITY_META[aiResult.priority]?.label} priority · {aiResult.recommendedTeam}
              </p>
              <p className="text-slate-700">{aiResult.reasoning}</p>
              {aiResult.safetyNote && (
                <p className="text-amber-800 font-medium">Safety note: {aiResult.safetyNote}</p>
              )}
            </div>
          )}

          {/* Category + Priority */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="issue-category" className="block text-sm font-semibold text-slate-800 mb-1.5">
                Issue Category
              </label>
              <select
                id="issue-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
              >
                {Object.entries(CATEGORY_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="issue-priority" className="block text-sm font-semibold text-slate-800 mb-1.5">
                Urgency Level
              </label>
              <select
                id="issue-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as IssuePriority)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
              >
                {Object.entries(PRIORITY_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label} (target {meta.slaHours}h SLA)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Photo Upload */}
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Upload Photo Evidence (optional)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handlePhotoUpload(e.target.files?.[0] || null)}
            />

            {photoDataUrl ? (
              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                <img
                  src={photoDataUrl}
                  alt="Uploaded issue preview"
                  className="w-full max-h-56 object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPhotoDataUrl(undefined);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  aria-label="Remove uploaded photo"
                  className="absolute top-3 right-3 p-1.5 bg-slate-900/80 hover:bg-slate-900 text-white rounded-lg transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handlePhotoUpload(e.dataTransfer.files?.[0] || null);
                }}
                className="w-full py-7 px-4 border-2 border-dashed border-slate-200 hover:border-[#2563EB] hover:bg-[#EFF6FF]/40 rounded-xl flex flex-col items-center justify-center gap-1.5 text-center transition-colors"
              >
                <Upload className="w-5 h-5 text-slate-500" />
                <span className="text-sm font-semibold text-slate-800">
                  Click to upload or drag a photo here
                </span>
                <span className="text-xs text-slate-500">
                  JPG, PNG, or WebP · Automatically compressed for fast upload
                </span>
              </button>
            )}
            {(photoError || formErrors.photoDataUrl) && (
              <p className="mt-1 text-xs text-rose-600">{photoError || formErrors.photoDataUrl}</p>
            )}
          </div>

          {/* Submit bar */}
          <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleRunAIDuplicateCheck}
              disabled={aiDupLoading || (!title.trim() && !description.trim())}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              {aiDupLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Scan for Duplicates with AI
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {isSubmitting ? 'Submitting...' : 'Submit Issue Report'}
            </button>
          </div>
          {aiDupNote && <p className="text-xs text-slate-600">{aiDupNote}</p>}
        </form>

        {/* Side AI Reporting Assistant */}
        <div className={`xl:col-span-5 ${showAssistantMobile ? 'block' : 'hidden xl:block'}`}>
          <AIAssistantPanel onApplyDraft={handleApplyAssistantDraft} />
          <p className="mt-3 text-xs text-slate-500 leading-relaxed">
            Tip: Upload a clear photo showing the socket, leak, projector screen, or furniture tag — AI triage reads the image directly to recommend the right maintenance crew.
          </p>
        </div>
      </div>
    </div>
  );
}
