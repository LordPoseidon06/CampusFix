import { useMemo, useState } from 'react';
import {
  Search,
  ThumbsUp,
  MapPin,
  Plus,
  UserCheck,
  Database,
  Download,
  ClockAlert,
} from 'lucide-react';
import type { CampusIssue, IssueCategory, IssuePriority, IssueStatus } from '../types';
import {
  CAMPUS_BUILDINGS,
  CATEGORY_META,
  PRIORITY_META,
  STATUS_META,
} from '../data/campusData';
import { CategoryIconTile } from './CategoryIcon';
import {
  buildIssuesCsv,
  formatRelativeTime,
  getIssueSlaStatus,
  getProgressPercent,
  sortIssues,
  type IssueSortKey,
} from '../utils/issueLogic';

interface IssueListViewProps {
  title: string;
  subtitle: string;
  issues: CampusIssue[];
  currentUserId: string;
  isAdminView?: boolean;
  initialBuildingFilter?: string;
  onClearBuildingFilter?: () => void;
  onSelectIssue: (issueId: string) => void;
  onToggleUpvote: (issueId: string) => void;
  onOpenReport: () => void;
  onLoadSampleData?: () => void;
  emptyActionLabel?: string;
}

const STATUS_TABS: Array<{ key: 'all' | IssueStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'submitted', label: 'Submitted' },
  { key: 'reviewed', label: 'Reviewed' },
  { key: 'notified', label: 'Notified' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'resolved', label: 'Resolved' },
];

export function IssueListView({
  title,
  subtitle,
  issues,
  currentUserId,
  isAdminView = false,
  initialBuildingFilter,
  onClearBuildingFilter,
  onSelectIssue,
  onToggleUpvote,
  onOpenReport,
  onLoadSampleData,
  emptyActionLabel = 'Report New Issue',
}: IssueListViewProps) {
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState<'all' | IssueStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | IssueCategory>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | IssuePriority>('all');
  const [buildingFilter, setBuildingFilter] = useState<string>(initialBuildingFilter || 'all');
  const [sortBy, setSortBy] = useState<IssueSortKey>('newest');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const activeBuilding = initialBuildingFilter || buildingFilter;

  const overdueCount = useMemo(
    () => issues.filter((i) => getIssueSlaStatus(i).state === 'overdue').length,
    [issues]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = issues.filter((issue) => {
      if (statusTab !== 'all' && issue.status !== statusTab) return false;
      if (categoryFilter !== 'all' && issue.category !== categoryFilter) return false;
      if (priorityFilter !== 'all' && issue.priority !== priorityFilter) return false;
      if (activeBuilding !== 'all' && issue.buildingId !== activeBuilding) return false;
      if (overdueOnly && getIssueSlaStatus(issue).state !== 'overdue') return false;
      if (q) {
        const hay =
          `${issue.ticketCode} ${issue.title} ${issue.description} ${issue.buildingName} ${issue.room} ${issue.reporterName} ${issue.assignedToName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortIssues(matched, sortBy);
  }, [issues, search, statusTab, categoryFilter, priorityFilter, activeBuilding, overdueOnly, sortBy]);

  const handleExportCsv = () => {
    const csv = buildIssuesCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campusfix-reports-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: issues.length };
    for (const i of issues) {
      map[i.status] = (map[i.status] || 0) + 1;
    }
    return map;
  }, [issues]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            {title}
          </h1>
          <p className="text-sm text-slate-600 mt-1">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          {onLoadSampleData && issues.length === 0 && (
            <button
              type="button"
              onClick={onLoadSampleData}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Database className="w-4 h-4" />
              Load Sample Issues
            </button>
          )}
          {filtered.length > 0 && isAdminView && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
          )}
          {!isAdminView && (
            <button
              type="button"
              onClick={onOpenReport}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {emptyActionLabel}
            </button>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor={`search-${title}`} className="sr-only">
              Search issues
            </label>
            <input
              id={`search-${title}`}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ticket ID, title, room, building, or technician..."
              className="w-full pl-10 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
          </div>

          <select
            aria-label="Sort issues"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as IssueSortKey)}
            className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 shrink-0"
          >
            <option value="newest">Newest first</option>
            <option value="priority">Highest urgency</option>
            <option value="upvotes">Most followed</option>
            <option value="oldest_open">Oldest open</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | IssueCategory)}
            className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          >
            <option value="all">All categories</option>
            {Object.entries(CATEGORY_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.shortLabel}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | IssuePriority)}
            className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          >
            <option value="all">All priorities</option>
            {Object.entries(PRIORITY_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by building"
            value={activeBuilding}
            onChange={(e) => {
              setBuildingFilter(e.target.value);
              onClearBuildingFilter?.();
            }}
            className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 max-w-[260px]"
          >
            <option value="all">All buildings</option>
            {CAMPUS_BUILDINGS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOverdueOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              overdueOnly
                ? 'bg-rose-600 border-rose-600 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ClockAlert className="w-3.5 h-3.5" />
            Overdue ({overdueCount})
          </button>
        </div>

        {/* Status Segmented Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {STATUS_TABS.map((tab) => {
            const active = statusTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusTab(tab.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}{' '}
                <span className="font-mono tabular-nums opacity-75">
                  {counts[tab.key] || 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Results List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="font-display text-base font-bold text-slate-900">
            No matching issues found
          </p>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            {issues.length === 0
              ? 'Once an issue is submitted, you can track every update right here.'
              : 'Try adjusting your search query or clearing active filters.'}
          </p>
          {issues.length === 0 && !isAdminView && (
            <button
              type="button"
              onClick={onOpenReport}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              Submit First Issue
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
          {filtered.map((issue) => {
            const statusMeta = STATUS_META[issue.status];
            const priorityMeta = PRIORITY_META[issue.priority];
            const catMeta = CATEGORY_META[issue.category];
            const progress = getProgressPercent(issue.status);
            const hasUpvoted = issue.upvoterIds.includes(currentUserId);
            const sla = getIssueSlaStatus(issue);

            return (
              <div
                key={issue.id}
                className="p-4 sm:px-5 hover:bg-slate-50/80 transition-colors flex flex-col lg:flex-row lg:items-center gap-4"
              >
                <button
                  type="button"
                  onClick={() => onSelectIssue(issue.id)}
                  className="flex items-start gap-3.5 text-left min-w-0 flex-1 group focus:outline-none"
                >
                  <CategoryIconTile category={issue.category} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mb-0.5">
                      <span className="font-mono tabular-nums font-semibold text-slate-700">
                        {issue.ticketCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{catMeta.shortLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${priorityMeta.textColor}`}>
                        {priorityMeta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatRelativeTime(issue.createdAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold font-mono tabular-nums ${
                          sla.state === 'overdue' || sla.state === 'resolved_late'
                            ? 'text-rose-600'
                            : sla.state === 'due_soon'
                            ? 'text-amber-600'
                            : 'text-emerald-700'
                        }`}
                      >
                        {sla.label}
                      </span>
                    </div>
                    <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 group-hover:text-[#2563EB] transition-colors leading-snug truncate">
                      {issue.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        {issue.buildingName}, {issue.room}
                      </span>
                      {issue.assignedToName ? (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <UserCheck className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          {issue.assignedToName}
                        </span>
                      ) : (
                        isAdminView && <span className="text-amber-700 font-medium">Unassigned</span>
                      )}
                    </div>
                  </div>
                </button>

                {/* Status + Progress + Upvote */}
                <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0 pl-12 lg:pl-0">
                  <div className="w-36">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className={`font-semibold ${statusMeta.textColor}`}>
                        {statusMeta.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-400">{progress}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${progress}%`,
                          backgroundColor: statusMeta.accentHex,
                        }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleUpvote(issue.id)}
                    aria-label={`${hasUpvoted ? 'Unfollow' : 'Follow'} issue ${issue.ticketCode}`}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono tabular-nums font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      hasUpvoted
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <ThumbsUp className="w-3 h-3" />
                    {issue.upvotesCount}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectIssue(issue.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    {isAdminView ? 'Manage' : 'Track'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
