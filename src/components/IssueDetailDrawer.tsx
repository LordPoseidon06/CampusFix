import { useEffect, useState } from 'react';
import {
  X,
  Check,
  MapPin,
  ThumbsUp,
  MessageSquare,
  Send,
  Trash2,
  UserCheck,
  Clock,
  FileText,
} from 'lucide-react';
import type {
  CampusIssue,
  IssuePriority,
  IssueStatus,
  TimelineEvent,
  UserRole,
} from '../types';
import {
  CATEGORY_META,
  MAINTENANCE_STAFF,
  PRIORITY_META,
  STATUS_META,
  TRACKING_STAGES,
} from '../data/campusData';
import { CategoryIconTile, StaffAvatar } from './CategoryIcon';
import { formatRelativeTime, getNextStatus, getProgressPercent } from '../utils/issueLogic';

interface IssueDetailDrawerProps {
  issue: CampusIssue | null;
  allIssues: CampusIssue[];
  currentUserId: string;
  currentRole: UserRole;
  isOpen: boolean;
  onClose: () => void;
  onToggleUpvote: (issueId: string) => void;
  onAddComment: (issueId: string, message: string) => void;
  onAdminUpdate: (
    issueId: string,
    updates: {
      status?: IssueStatus;
      priority?: IssuePriority;
      assignedToId?: string;
      resolutionNotes?: string;
      duplicateOfId?: string;
      noteMessage?: string;
    }
  ) => void;
  onDeleteIssue?: (issueId: string) => void;
  onSelectIssue: (issueId: string) => void;
}

export function IssueDetailDrawer({
  issue,
  allIssues,
  currentUserId,
  currentRole,
  isOpen,
  onClose,
  onToggleUpvote,
  onAddComment,
  onAdminUpdate,
  onDeleteIssue,
  onSelectIssue,
}: IssueDetailDrawerProps) {
  const [comment, setComment] = useState('');
  const [resolutionDraft, setResolutionDraft] = useState('');
  const [adminStatus, setAdminStatus] = useState<IssueStatus>('submitted');
  const [adminPriority, setAdminPriority] = useState<IssuePriority>('medium');
  const [adminAssignee, setAdminAssignee] = useState('');
  const [duplicateTarget, setDuplicateTarget] = useState('');
  const [adminSavedBanner, setAdminSavedBanner] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (issue) {
      setAdminStatus(issue.status);
      setAdminPriority(issue.priority);
      setAdminAssignee(issue.assignedToId || '');
      setResolutionDraft(issue.resolutionNotes || '');
      setDuplicateTarget(issue.duplicateOfId || '');
      setComment('');
      setImgFailed(false);
      setAdminSavedBanner(false);
    }
  }, [issue?.id, issue?.status, issue?.assignedToId, issue?.resolutionNotes, issue?.priority]);

  if (!isOpen || !issue) return null;

  const isAdmin = currentRole === 'admin';
  const catMeta = CATEGORY_META[issue.category];
  const statusMeta = STATUS_META[issue.status];
  const priorityMeta = PRIORITY_META[issue.priority];
  const hasUpvoted = issue.upvoterIds.includes(currentUserId);
  const assignedStaff = MAINTENANCE_STAFF.find((s) => s.id === issue.assignedToId);
  const timeline: TimelineEvent[] = issue.timeline || [];
  const nextStatus = getNextStatus(issue.status);
  const progressPct = getProgressPercent(issue.status);
  const otherIssues = allIssues.filter((i) => i.id !== issue.id);

  const handleSaveAdminUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    onAdminUpdate(issue.id, {
      status: adminStatus,
      priority: adminPriority,
      assignedToId: adminAssignee || undefined,
      resolutionNotes: resolutionDraft.trim() || undefined,
      duplicateOfId: duplicateTarget || undefined,
    });
    setAdminSavedBanner(true);
    setTimeout(() => setAdminSavedBanner(false), 2600);
  };

  const handleAdvanceNext = () => {
    if (!nextStatus) return;
    setAdminStatus(nextStatus);
    onAdminUpdate(issue.id, {
      status: nextStatus,
      assignedToId: adminAssignee || undefined,
      resolutionNotes: resolutionDraft.trim() || undefined,
    });
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = comment.trim();
    if (!trimmed) return;
    onAddComment(issue.id, trimmed);
    setComment('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="issue-drawer-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white h-full overflow-y-auto border-l border-slate-200 shadow-2xl flex flex-col animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-slate-200 px-6 py-4 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <CategoryIconTile category={issue.category} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mb-1">
                <span className="font-mono tabular-nums font-semibold text-slate-700">
                  {issue.ticketCode}
                </span>
                <span aria-hidden="true">·</span>
                <span>{catMeta.shortLabel}</span>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold ${priorityMeta.textColor}`}>
                  {priorityMeta.label} priority
                </span>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold ${statusMeta.textColor}`}>
                  {statusMeta.label}
                </span>
              </div>
              <h2
                id="issue-drawer-title"
                className="font-display text-lg font-bold text-slate-900 leading-snug"
              >
                {issue.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close issue details"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 px-6 py-6 space-y-7">
          {/* Meta row & Follow/Upvote */}
          <div className="flex flex-wrap sm:flex-nowrap items-start sm:items-center justify-between gap-3 pb-5 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-slate-600 min-w-0">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                <MapPin className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
                {issue.buildingName}, {issue.room}
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-500 text-xs">
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {formatRelativeTime(issue.createdAt)}
              </span>
              <span className="text-slate-500 text-xs">By {issue.reporterName}</span>
            </div>

            <button
              type="button"
              onClick={() => onToggleUpvote(issue.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                hasUpvoted
                  ? 'bg-[#2563EB] border-[#2563EB] text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              {hasUpvoted ? 'Following' : 'Also affected'} ·{' '}
              <span className="font-mono tabular-nums">{issue.upvotesCount}</span>
            </button>
          </div>

          {/* 5-stage visual lifecycle tracker */}
          <section aria-label="Issue tracking progress">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900">Tracking Status</h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {progressPct}% complete
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {TRACKING_STAGES.map((stage, idx) => {
                const currentIdx = STATUS_META[issue.status].stepIndex;
                const reached = currentIdx >= idx;
                const isCurrent = currentIdx === idx;
                return (
                  <div key={stage} className="flex flex-col items-start">
                    <div className="flex items-center w-full mb-2">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 transition-colors ${
                          reached
                            ? stage === 'resolved'
                              ? 'bg-[#059669] text-white'
                              : 'bg-[#2563EB] text-white'
                            : 'bg-slate-100 text-slate-400 border border-slate-200'
                        }`}
                      >
                        {reached ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                      </div>
                      {idx < TRACKING_STAGES.length - 1 && (
                        <div
                          className={`h-0.5 flex-1 ml-1 rounded-full ${
                            currentIdx > idx ? 'bg-[#2563EB]' : 'bg-slate-200'
                          }`}
                        />
                      )}
                    </div>
                    <span
                      className={`text-[11px] leading-tight ${
                        isCurrent
                          ? 'font-bold text-slate-900'
                          : reached
                          ? 'font-medium text-slate-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {STATUS_META[stage].label}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-slate-500">{statusMeta.description}</p>
          </section>

          {/* Description + Photo */}
          <section className="space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-1.5">Description</h3>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                {issue.description}
              </p>
            </div>

            {issue.aiReasoning && (
              <div className="p-3.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-slate-700">
                <span className="font-semibold text-[#1D4ED8]">AI triage note: </span>
                {issue.aiReasoning}
              </div>
            )}

            {issue.duplicateOfId && (
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
                <span>Linked as a duplicate of another report.</span>
                <button
                  type="button"
                  onClick={() => onSelectIssue(issue.duplicateOfId!)}
                  className="font-semibold text-amber-900 underline whitespace-nowrap"
                >
                  Open primary issue
                </button>
              </div>
            )}

            {issue.photoDataUrl && !imgFailed && (
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-2">Attached Photo</h3>
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                  <img
                    src={issue.photoDataUrl}
                    alt={`Photo evidence for ${issue.title}`}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full max-h-72 object-cover"
                  />
                </div>
              </div>
            )}
          </section>

          {/* Assigned Personnel & Resolution Notes */}
          <section className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200">
            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-2">Assigned Technician</h3>
              {assignedStaff ? (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <StaffAvatar staff={assignedStaff} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{assignedStaff.name}</p>
                    <p className="text-xs text-slate-500 truncate">{assignedStaff.roleTitle}</p>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-500 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-slate-400" />
                  Awaiting assignment
                </div>
              )}
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-2">Resolution Notes</h3>
              {issue.resolutionNotes ? (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-950 leading-relaxed">
                  {issue.resolutionNotes}
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-500 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-400" />
                  Notes added when resolved
                </div>
              )}
            </div>
          </section>

          {/* Admin Operations Panel */}
          {isAdmin && (
            <section
              aria-label="Admin issue controls"
              className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Admin Triage & Assignment
                </h3>
                {nextStatus && (
                  <button
                    type="button"
                    onClick={handleAdvanceNext}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md transition-colors whitespace-nowrap"
                  >
                    Advance to {STATUS_META[nextStatus].label}
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveAdminUpdate} className="space-y-3.5">
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="admin-status" className="block text-xs font-medium text-slate-600 mb-1">
                      Status
                    </label>
                    <select
                      id="admin-status"
                      value={adminStatus}
                      onChange={(e) => setAdminStatus(e.target.value as IssueStatus)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                    >
                      {Object.entries(STATUS_META).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="admin-priority" className="block text-xs font-medium text-slate-600 mb-1">
                      Priority
                    </label>
                    <select
                      id="admin-priority"
                      value={adminPriority}
                      onChange={(e) => setAdminPriority(e.target.value as IssuePriority)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                    >
                      {Object.entries(PRIORITY_META).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="admin-assignee" className="block text-xs font-medium text-slate-600 mb-1">
                      Assign Technician
                    </label>
                    <select
                      id="admin-assignee"
                      value={adminAssignee}
                      onChange={(e) => setAdminAssignee(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                    >
                      <option value="">Unassigned</option>
                      {MAINTENANCE_STAFF.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-resolution" className="block text-xs font-medium text-slate-600 mb-1">
                    Resolution Notes (visible to reporting student)
                  </label>
                  <textarea
                    id="admin-resolution"
                    rows={3}
                    maxLength={800}
                    value={resolutionDraft}
                    onChange={(e) => setResolutionDraft(e.target.value)}
                    placeholder="Document parts replaced, work completed, or inspection findings..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label htmlFor="admin-dup" className="block text-xs font-medium text-slate-600 mb-1">
                    Link as Duplicate Of (optional)
                  </label>
                  <select
                    id="admin-dup"
                    value={duplicateTarget}
                    onChange={(e) => setDuplicateTarget(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                  >
                    <option value="">Not a duplicate</option>
                    {otherIssues.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.ticketCode} — {o.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3">
                    <button
                      type="submit"
                      className="px-4 py-2 text-sm font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap"
                    >
                      Save Update & Notify Student
                    </button>
                    {adminSavedBanner && (
                      <span className="text-xs font-semibold text-emerald-700">Saved</span>
                    )}
                  </div>

                  {onDeleteIssue && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteIssue(issue.id);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </form>
            </section>
          )}

          {/* Timeline & Comments */}
          <section className="pt-4 border-t border-slate-200">
            <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-slate-500" />
              Activity Log ({timeline.length})
            </h3>

            {timeline.length === 0 ? (
              <p className="text-sm text-slate-500 mb-4">No timeline entries yet.</p>
            ) : (
              <ol className="space-y-4 mb-5">
                {timeline.map((ev) => (
                  <li key={ev.id} className="flex items-start gap-3">
                    <div className="w-2 h-2 rounded-full bg-[#2563EB] mt-2 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-900">{ev.actorName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{ev.stage.replace('_', ' ')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatRelativeTime(ev.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 mt-0.5 leading-relaxed">{ev.message}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}

            <form onSubmit={handleSubmitComment} className="flex gap-2">
              <label htmlFor="issue-comment-input" className="sr-only">
                Post an update or follow-up comment
              </label>
              <input
                id="issue-comment-input"
                type="text"
                maxLength={500}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Add a follow-up update or question..."
                className="flex-1 px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
              />
              <button
                type="submit"
                disabled={!comment.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 rounded-lg transition-colors shrink-0"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
