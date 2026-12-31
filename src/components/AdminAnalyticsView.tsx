import { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Download } from 'lucide-react';
import type { CampusIssue } from '../types';
import { CATEGORY_META, MAINTENANCE_STAFF, STATUS_META } from '../data/campusData';
import { buildIssuesCsv, computeAnalytics, getIssueSlaStatus } from '../utils/issueLogic';
import { StaffAvatar } from './CategoryIcon';

interface AdminAnalyticsViewProps {
  issues: CampusIssue[];
  onFilterBuilding: (buildingId: string) => void;
}

export function AdminAnalyticsView({ issues, onFilterBuilding }: AdminAnalyticsViewProps) {
  const analytics = useMemo(() => computeAnalytics(issues), [issues]);

  const categoryChartData = useMemo(() => {
    return Object.entries(CATEGORY_META)
      .map(([key, meta]) => ({
        name: meta.shortLabel,
        count: analytics.byCategory[key] || 0,
        color: meta.color,
      }))
      .filter((d) => d.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [analytics.byCategory]);

  const statusChartData = useMemo(() => {
    return Object.entries(STATUS_META)
      .map(([key, meta]) => ({
        name: meta.label,
        value: analytics.byStatus[key] || 0,
        color: meta.accentHex,
      }))
      .filter((d) => d.value > 0);
  }, [analytics.byStatus]);

  const buildingChartData = useMemo(() => {
    return analytics.buildingHotspots.slice(0, 6).map((b) => ({
      name: b.buildingName.split(' (')[0].replace(' Complex', ''),
      Open: b.open,
      Resolved: b.total - b.open,
      buildingId: b.buildingId,
    }));
  }, [analytics.buildingHotspots]);

  const staffWorkload = useMemo(() => {
    return MAINTENANCE_STAFF.map((member) => {
      const active = issues.filter(
        (i) => i.assignedToId === member.id && !['resolved', 'closed'].includes(i.status)
      ).length;
      const resolved = issues.filter(
        (i) => i.assignedToId === member.id && ['resolved', 'closed'].includes(i.status)
      ).length;
      return { member, active, resolved };
    });
  }, [issues]);

  const slaStats = useMemo(() => {
    const overdueOpen = issues.filter((i) => getIssueSlaStatus(i).state === 'overdue').length;
    const closed = issues.filter((i) => ['resolved', 'closed'].includes(i.status));
    const met = closed.filter((i) => getIssueSlaStatus(i).state === 'resolved_on_time').length;
    const onTimeRate = closed.length > 0 ? Math.round((met / closed.length) * 100) : 100;
    return { overdueOpen, onTimeRate, closedCount: closed.length };
  }, [issues]);

  const handleExportCsv = () => {
    const csv = buildIssuesCsv(issues);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campusfix-analytics-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Campus Analytics &amp; Insights
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Live breakdown of report volume, SLA compliance, resolution speed, building hotspots, and technician workload.
          </p>
        </div>
        {issues.length > 0 && (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">Total Reports</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-slate-900 mt-1.5">
            {analytics.total}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {analytics.openCount} currently open
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">Resolution Rate</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-emerald-700 mt-1.5">
            {analytics.resolutionRate}%
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {analytics.resolvedCount} tickets resolved
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">Avg. Resolution Time</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-[#2563EB] mt-1.5">
            {analytics.avgResolutionHours || '—'}
            {analytics.avgResolutionHours ? 'h' : ''}
          </p>
          <p className="text-xs text-slate-500 mt-1">From submission to fix</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">SLA On-Time Rate</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-[#0D9488] mt-1.5">
            {slaStats.closedCount > 0 ? `${slaStats.onTimeRate}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {slaStats.overdueOpen} open overdue right now
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="font-display text-base font-bold text-slate-900 mb-4">
            Reports by Category
          </h2>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData} margin={{ top: 8, right: 12, left: -16, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={48}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" isAnimationActive={false} radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {categoryChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <h2 className="font-display text-base font-bold text-slate-900 mb-4">
            Status Pipeline Breakdown
          </h2>
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusChartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {statusChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-2 text-xs">
            {statusChartData.map((entry) => (
              <div key={entry.name} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-slate-600 truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: entry.color }}
                    aria-hidden="true"
                  />
                  {entry.name}
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {entry.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Building Hotspots + Maintenance Personnel */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="font-display text-base font-bold text-slate-900 mb-4">
            Open vs. Resolved by Campus Building
          </h2>
          <div className="h-[240px] w-full mb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={buildingChartData} margin={{ top: 8, right: 12, left: -16, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={48}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Open" isAnimationActive={false} stackId="a" fill="#2563EB" radius={[0, 0, 0, 0]} maxBarSize={42} />
                <Bar dataKey="Resolved" isAnimationActive={false} stackId="a" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
                  <th className="py-2 pr-3">Building</th>
                  <th className="py-2 px-3 text-right">Open</th>
                  <th className="py-2 px-3 text-right">Urgent</th>
                  <th className="py-2 pl-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.buildingHotspots.slice(0, 5).map((row) => (
                  <tr key={row.buildingId} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => onFilterBuilding(row.buildingId)}
                        className="font-semibold text-slate-900 hover:text-[#2563EB] text-left"
                      >
                        {row.buildingName}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.open}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600 font-semibold">
                      {row.urgent}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-slate-900 font-semibold">
                      {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="font-display text-base font-bold text-slate-900 mb-4">
            Maintenance Personnel Load
          </h2>
          <div className="space-y-3">
            {staffWorkload.map(({ member, active, resolved }) => (
              <div
                key={member.id}
                className="p-3.5 rounded-lg border border-slate-200 flex items-center gap-3"
              >
                <StaffAvatar staff={member} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 truncate">{member.name}</p>
                  <p className="text-xs text-slate-500 truncate">{member.roleTitle}</p>
                  <p className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
                    {active} active · {resolved} resolved
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
