import { useMemo, useState } from 'react';
import {
  ShieldCheck,
  UserPlus,
  Trash2,
  Mail,
  Users,
  CheckCircle2,
  Lock,
  AlertCircle,
} from 'lucide-react';
import type { AdminEmailInvite, CampusIssue, UserProfile, UserRole } from '../types';
import { ADMIN_EMAIL, MAINTENANCE_STAFF } from '../data/campusData';
import { formatRelativeTime, isValidEmailAddress, normalizeEmail } from '../utils/issueLogic';
import { StaffAvatar } from './CategoryIcon';

interface AdminAccessViewProps {
  currentUserEmail: string;
  currentUserUid: string;
  previewMode: boolean;
  adminInvites: AdminEmailInvite[];
  registeredUsers: UserProfile[];
  issues: CampusIssue[];
  onAddAdminEmail: (email: string, role: 'admin' | 'staff', note: string) => Promise<void>;
  onRemoveAdminEmail: (invite: AdminEmailInvite) => Promise<void>;
  onUpdateUserRole: (user: UserProfile, role: UserRole) => Promise<void>;
}

export function AdminAccessView({
  currentUserEmail,
  currentUserUid,
  previewMode,
  adminInvites,
  registeredUsers,
  issues,
  onAddAdminEmail,
  onRemoveAdminEmail,
  onUpdateUserRole,
}: AdminAccessViewProps) {
  const [emailInput, setEmailInput] = useState('');
  const [roleInput, setRoleInput] = useState<'admin' | 'staff'>('admin');
  const [noteInput, setNoteInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const staffLoad = useMemo(() => {
    return MAINTENANCE_STAFF.map((member) => {
      const active = issues.filter(
        (i) => i.assignedToId === member.id && !['resolved', 'closed'].includes(i.status)
      ).length;
      return { member, active };
    });
  }, [issues]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleaned = normalizeEmail(emailInput);
    if (!isValidEmailAddress(cleaned)) {
      setFormError('Enter a valid email address (e.g. name@ucc.edu.gh, name@outlook.com, or name@gmail.com).');
      return;
    }
    if (cleaned === ADMIN_EMAIL.toLowerCase()) {
      setFormError('This address is already the primary owner administrator.');
      return;
    }
    if (adminInvites.some((inv) => inv.email.toLowerCase() === cleaned)) {
      setFormError('This email is already on the authorized access list.');
      return;
    }
    setSaving(true);
    try {
      await onAddAdminEmail(cleaned, roleInput, noteInput.trim().slice(0, 120));
      setEmailInput('');
      setNoteInput('');
      setRoleInput('admin');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save authorized email.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0F172A] via-[#1E3A8A] to-[#0D9488] p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              Team &amp; Email Access
            </h1>
            <p className="text-sm text-sky-100 mt-1 max-w-2xl">
              Manage who unlocks the Admin Console. Authorize institutional, Gmail, Outlook, Yahoo, or any verified email address across UCC.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 border border-white/20 text-xs font-semibold whitespace-nowrap">
            <ShieldCheck className="w-4 h-4 text-emerald-300" />
            {adminInvites.length + 1} Authorized
          </span>
        </div>
      </div>

      {/* Clear Admin Sign-in Guide */}
      <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start gap-3">
        <CheckCircle2 className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
        <div className="space-y-1 text-sm text-slate-700">
          <p className="font-bold text-slate-900">How Admin &amp; Multi-Domain Sign-In Works</p>
          <p>
            Sign in with <span className="font-semibold">Email &amp; Password</span> or <span className="font-semibold">Google</span> using an authorized address—no domain restriction is applied. Institutional accounts (<span className="font-mono text-xs">@ucc.edu.gh</span>, <span className="font-mono text-xs">@stu.ucc.edu.gh</span>), <span className="font-mono text-xs">@gmail.com</span>, <span className="font-mono text-xs">@outlook.com</span>, and <span className="font-mono text-xs">@yahoo.com</span> emails are all accepted once verified.
          </p>
          <p className="text-xs text-slate-600">
            Primary owner admin: <span className="font-mono font-semibold text-slate-900">{ADMIN_EMAIL}</span>
            {currentUserEmail && !previewMode && (
              <> · Signed in as <span className="font-mono text-slate-800">{currentUserEmail}</span></>
            )}
          </p>
        </div>
      </div>

      <div className="grid xl:grid-cols-12 gap-6">
        {/* Authorize Email Form & List */}
        <div className="xl:col-span-7 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2 mb-1">
              <UserPlus className="w-4 h-4 text-[#0D9488]" />
              Authorize an Admin or Staff Email
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              As soon as the person signs in with Google using this email, they receive their assigned role automatically.
            </p>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7">
                  <label htmlFor="invite-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    Email address (any domain)
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="invite-email"
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="e.g. estates.officer@ucc.edu.gh"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                      required
                    />
                  </div>
                </div>

                <div className="sm:col-span-5">
                  <label htmlFor="invite-role" className="block text-xs font-semibold text-slate-700 mb-1">
                    Access level
                  </label>
                  <select
                    id="invite-role"
                    value={roleInput}
                    onChange={(e) => setRoleInput(e.target.value as 'admin' | 'staff')}
                    className="w-full px-3 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                  >
                    <option value="admin">Admin (full console)</option>
                    <option value="staff">Staff (maintenance team)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  maxLength={120}
                  placeholder="Optional title / unit (e.g. Estates Lead)"
                  aria-label="Optional title or department"
                  className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Grant Access'}
                </button>
              </div>

              {formError && (
                <p role="alert" className="text-xs text-rose-700 flex items-center gap-1.5 pt-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {formError}
                </p>
              )}
            </form>
          </section>

          {/* Authorized Emails Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">
                Authorized Admin &amp; Staff Emails
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {adminInvites.length + 1} total
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {/* Locked Primary Owner Row */}
              <div className="px-5 py-3.5 flex items-center justify-between gap-3 bg-slate-50/70">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{ADMIN_EMAIL}</p>
                  <p className="text-xs text-slate-500">Primary owner administrator · Cannot be removed</p>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-[#0F172A] text-white shrink-0">
                  <Lock className="w-3 h-3" />
                  Owner Admin
                </span>
              </div>

              {adminInvites.length === 0 ? (
                <div className="px-5 py-8 text-center text-sm text-slate-500">
                  No additional emails added yet. Add a colleague&apos;s <span className="font-mono text-xs">@ucc.edu.gh</span>, <span className="font-mono text-xs">@gmail.com</span>, or <span className="font-mono text-xs">@outlook.com</span> address above.
                </div>
              ) : (
                adminInvites.map((inv) => (
                  <div key={inv.id} className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/60">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{inv.email}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {inv.note ? `${inv.note} · ` : ''}Added by {inv.addedByName} · {formatRelativeTime(inv.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-md text-xs font-bold capitalize ${
                          inv.role === 'admin'
                            ? 'bg-teal-50 text-teal-800 border border-teal-200'
                            : 'bg-blue-50 text-blue-800 border border-blue-200'
                        }`}
                      >
                        {inv.role}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove access for ${inv.email}`}
                        onClick={() => onRemoveAdminEmail(inv)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right column: Registered Accounts + Maintenance Crew */}
        <div className="xl:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#2563EB]" />
                Registered Accounts
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {registeredUsers.length}
              </span>
            </div>

            {previewMode ? (
              <div className="p-5 text-xs text-slate-600 leading-relaxed">
                Sign in with Google as an administrator to view and manage live registered campus accounts, promote students to staff/admin, and sync changes across devices.
              </div>
            ) : registeredUsers.length === 0 ? (
              <div className="p-5 text-xs text-slate-500">No registered users loaded yet.</div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[300px] overflow-y-auto">
                {registeredUsers.map((u) => {
                  const isOwner = u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
                  const isSelf = u.uid === currentUserUid;
                  return (
                    <div key={u.uid} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {u.displayName} {isSelf ? '(You)' : ''}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{u.email}</p>
                      </div>
                      {isOwner ? (
                        <span className="text-[11px] font-bold px-2 py-1 rounded bg-slate-100 text-slate-700 shrink-0">
                          Owner
                        </span>
                      ) : (
                        <select
                          aria-label={`Change role for ${u.email}`}
                          value={u.role}
                          onChange={(e) => onUpdateUserRole(u, e.target.value as UserRole)}
                          className="px-2 py-1 text-xs font-semibold bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 shrink-0"
                        >
                          <option value="student">Student</option>
                          <option value="staff">Staff</option>
                          <option value="admin">Admin</option>
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
            <h2 className="font-display text-base font-bold text-slate-900 mb-3">
              Active Maintenance Crew
            </h2>
            <div className="space-y-2.5">
              {staffLoad.map(({ member, active }) => (
                <div
                  key={member.id}
                  className="p-3 rounded-lg border border-slate-100 bg-slate-50/70 flex items-center gap-3"
                >
                  <StaffAvatar staff={member} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">{member.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{member.roleTitle}</p>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-md shrink-0">
                    {active} open
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
