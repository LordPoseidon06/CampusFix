import { useState } from 'react';
import { Bell, CheckCheck, ArrowRight } from 'lucide-react';
import type { AppNotification } from '../types';
import { formatRelativeTime } from '../utils/issueLogic';

interface NotificationsViewProps {
  notifications: AppNotification[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenIssue: (issueId: string) => void;
}

export function NotificationsView({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onOpenIssue,
}: NotificationsViewProps) {
  const [filterUnread, setFilterUnread] = useState(false);

  const visible = notifications.filter((n) => (filterUnread ? !n.read : true));
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Status Notifications
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Real-time updates when admins review reports, assign technicians, or resolve issues.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterUnread((p) => !p)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              filterUnread
                ? 'bg-[#0F172A] border-[#0F172A] text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {filterUnread ? 'Showing Unread' : `Unread (${unreadCount})`}
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark All Read
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Bell className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <p className="text-base font-bold text-slate-900">All caught up</p>
          <p className="text-sm text-slate-500 mt-1">
            {filterUnread
              ? 'You have no unread status alerts right now.'
              : 'Status notifications will appear here as your reports progress.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {visible.map((notif) => (
            <div
              key={notif.id}
              className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                notif.read ? 'bg-white' : 'bg-[#EFF6FF]/45'
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 mb-1">
                  <span className="font-semibold text-slate-800">
                    {notif.read ? 'Read' : 'New update'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{notif.type.replace('_', ' ')}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatRelativeTime(notif.createdAt)}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900 truncate">{notif.issueTitle}</p>
                <p className="text-sm text-slate-600 mt-0.5">{notif.message}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!notif.read && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(notif.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Mark read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onMarkRead(notif.id);
                    onOpenIssue(notif.issueId);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#2563EB] bg-white border border-slate-200 hover:border-[#2563EB] rounded-lg transition-colors whitespace-nowrap"
                >
                  Open Issue
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
