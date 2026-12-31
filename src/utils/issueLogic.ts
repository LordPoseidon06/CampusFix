import type {
  CampusIssue,
  DuplicateMatch,
  IssueCategory,
  IssuePriority,
  IssueStatus,
} from '../types';

export const ALLOWED_CATEGORIES: IssueCategory[] = [
  'projector_av',
  'electrical',
  'furniture',
  'plumbing',
  'wifi_network',
  'washroom',
  'hvac_lighting',
  'safety_other',
];

export const ALLOWED_PRIORITIES: IssuePriority[] = ['low', 'medium', 'high', 'urgent'];

export const ALLOWED_STATUSES: IssueStatus[] = [
  'submitted',
  'reviewed',
  'notified',
  'in_progress',
  'resolved',
  'closed',
];

export const BLUEPRINT_LIMITS = {
  titleMin: 3,
  titleMax: 120,
  descriptionMin: 10,
  descriptionMax: 1500,
  roomMin: 1,
  roomMax: 64,
  resolutionMax: 800,
  photoMaxBytesLength: 95000,
  upvoterIdsMax: 50,
} as const;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'has', 'are', 'was',
  'were', 'not', 'but', 'into', 'near', 'when', 'keep', 'keeps', 'room', 'hall',
  'floor', 'block', 'wing', 'building', 'campus', 'please', 'help', 'issue', 'problem',
  'broken', 'faulty', 'damaged', 'there', 'here', 'very', 'just', 'been', 'also',
]);

export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

export function normalizeRoom(room: string): string {
  return room.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Deterministic duplicate detector comparing a candidate report against active issues.
 * Combines building match, room match, category match, and token Jaccard similarity.
 */
export function findDuplicateIssues(
  candidate: {
    title: string;
    description: string;
    buildingId: string;
    room: string;
    category?: IssueCategory;
  },
  existingIssues: CampusIssue[],
  threshold = 0.42
): DuplicateMatch[] {
  const candidateTokens = new Set(tokenizeText(`${candidate.title} ${candidate.description}`));
  const normCandidateRoom = normalizeRoom(candidate.room || '');

  const matches: DuplicateMatch[] = [];

  for (const issue of existingIssues) {
    if (issue.status === 'resolved' || issue.status === 'closed') {
      continue;
    }

    let score = 0;
    const reasons: string[] = [];

    const sameBuilding = Boolean(candidate.buildingId && issue.buildingId === candidate.buildingId);
    if (sameBuilding) {
      score += 0.28;
      reasons.push(`Same building (${issue.buildingName})`);
    } else {
      // Cross-building issues are rarely true physical duplicates
      continue;
    }

    const normExistingRoom = normalizeRoom(issue.room);
    if (
      normCandidateRoom.length >= 2 &&
      normExistingRoom.length >= 2 &&
      (normCandidateRoom === normExistingRoom ||
        normCandidateRoom.includes(normExistingRoom) ||
        normExistingRoom.includes(normCandidateRoom))
    ) {
      score += 0.30;
      reasons.push(`Matching room/area (${issue.room})`);
    }

    if (candidate.category && issue.category === candidate.category) {
      score += 0.16;
      reasons.push('Same issue category');
    }

    const existingTokens = new Set(tokenizeText(`${issue.title} ${issue.description}`));
    if (candidateTokens.size > 0 && existingTokens.size > 0) {
      let overlap = 0;
      for (const token of candidateTokens) {
        if (existingTokens.has(token)) overlap += 1;
      }
      const union = new Set([...candidateTokens, ...existingTokens]).size;
      const jaccard = union > 0 ? overlap / union : 0;
      if (overlap >= 2) {
        const keywordScore = Math.min(0.42, jaccard * 0.9 + Math.min(overlap, 4) * 0.05);
        score += keywordScore;
        reasons.push(`${overlap} matching keywords`);
      } else if (overlap === 1 && normCandidateRoom === normExistingRoom) {
        score += 0.12;
        reasons.push('Shared issue keyword in same room');
      }
    }

    const clamped = Math.min(0.99, Number(score.toFixed(2)));
    if (clamped >= threshold) {
      matches.push({ issue, score: clamped, reasons });
    }
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, 3);
}

/**
 * Computes dashboard KPI metrics and category/building breakdowns cleanly.
 */
export function computeAnalytics(issues: CampusIssue[]) {
  const total = issues.length;
  const openCount = issues.filter((i) => !['resolved', 'closed'].includes(i.status)).length;
  const inProgressCount = issues.filter((i) => ['notified', 'in_progress'].includes(i.status)).length;
  const resolvedIssues = issues.filter((i) => ['resolved', 'closed'].includes(i.status));
  const resolvedCount = resolvedIssues.length;
  const urgentOpenCount = issues.filter(
    (i) => i.priority === 'urgent' && !['resolved', 'closed'].includes(i.status)
  ).length;
  const awaitingReviewCount = issues.filter((i) => i.status === 'submitted').length;

  let avgResolutionHours = 0;
  const durations = resolvedIssues
    .map((issue) => {
      const start = new Date(issue.createdAt).getTime();
      const end = new Date(issue.resolvedAt || issue.updatedAt).getTime();
      if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
      return (end - start) / (1000 * 60 * 60);
    })
    .filter((v): v is number => v !== null);

  if (durations.length > 0) {
    avgResolutionHours = Number(
      (durations.reduce((sum, v) => sum + v, 0) / durations.length).toFixed(1)
    );
  }

  const resolutionRate = total > 0 ? Math.round((resolvedCount / total) * 100) : 0;

  const byCategory: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  const byBuilding: Record<string, { buildingId: string; buildingName: string; total: number; open: number; urgent: number }> = {};

  for (const issue of issues) {
    byCategory[issue.category] = (byCategory[issue.category] || 0) + 1;
    byStatus[issue.status] = (byStatus[issue.status] || 0) + 1;
    const key = issue.buildingId;
    if (!byBuilding[key]) {
      byBuilding[key] = {
        buildingId: issue.buildingId,
        buildingName: issue.buildingName,
        total: 0,
        open: 0,
        urgent: 0,
      };
    }
    byBuilding[key].total += 1;
    if (!['resolved', 'closed'].includes(issue.status)) {
      byBuilding[key].open += 1;
      if (issue.priority === 'urgent') byBuilding[key].urgent += 1;
    }
  }

  const buildingHotspots = Object.values(byBuilding).sort(
    (a, b) => b.open - a.open || b.urgent - a.urgent || b.total - a.total
  );

  return {
    total,
    openCount,
    inProgressCount,
    resolvedCount,
    urgentOpenCount,
    awaitingReviewCount,
    avgResolutionHours,
    resolutionRate,
    byCategory,
    byStatus,
    buildingHotspots,
  };
}

export function validateIssueInput(input: {
  title: string;
  description: string;
  buildingId: string;
  room: string;
  category: string;
  priority: string;
  photoDataUrl?: string;
}): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const description = input.description.trim();
  const room = input.room.trim();

  if (title.length < BLUEPRINT_LIMITS.titleMin) {
    errors.title = `Please enter a title of at least ${BLUEPRINT_LIMITS.titleMin} characters.`;
  } else if (title.length > BLUEPRINT_LIMITS.titleMax) {
    errors.title = `Title must be ${BLUEPRINT_LIMITS.titleMax} characters or fewer.`;
  }

  if (description.length < BLUEPRINT_LIMITS.descriptionMin) {
    errors.description = `Describe the issue in at least ${BLUEPRINT_LIMITS.descriptionMin} characters so maintenance knows what to bring.`;
  } else if (description.length > BLUEPRINT_LIMITS.descriptionMax) {
    errors.description = `Description must be ${BLUEPRINT_LIMITS.descriptionMax} characters or fewer.`;
  }

  if (!input.buildingId.trim()) {
    errors.buildingId = 'Please select a campus building or zone.';
  }

  if (room.length < BLUEPRINT_LIMITS.roomMin) {
    errors.room = 'Enter the room number, floor, or nearby landmark.';
  } else if (room.length > BLUEPRINT_LIMITS.roomMax) {
    errors.room = `Room/area must be ${BLUEPRINT_LIMITS.roomMax} characters or fewer.`;
  }

  if (!ALLOWED_CATEGORIES.includes(input.category as IssueCategory)) {
    errors.category = 'Choose a valid issue category.';
  }

  if (!ALLOWED_PRIORITIES.includes(input.priority as IssuePriority)) {
    errors.priority = 'Choose a valid urgency level.';
  }

  if (input.photoDataUrl && input.photoDataUrl.length > BLUEPRINT_LIMITS.photoMaxBytesLength) {
    errors.photoDataUrl = 'Compressed image is still too large. Please pick a smaller photo.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function generateTicketCode(existingCount: number): string {
  const num = 1043 + existingCount;
  return `CF-${num}`;
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'id';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}-${Date.now().toString(36)}-${rand}`;
}

export function formatRelativeTime(isoString: string): string {
  const time = new Date(isoString).getTime();
  if (!Number.isFinite(time)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(isoString).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function getProgressPercent(status: IssueStatus): number {
  switch (status) {
    case 'submitted':
      return 15;
    case 'reviewed':
      return 38;
    case 'notified':
      return 62;
    case 'in_progress':
      return 82;
    case 'resolved':
    case 'closed':
      return 100;
    default:
      return 15;
  }
}

export function getNextStatus(status: IssueStatus): IssueStatus | null {
  switch (status) {
    case 'submitted':
      return 'reviewed';
    case 'reviewed':
      return 'notified';
    case 'notified':
      return 'in_progress';
    case 'in_progress':
      return 'resolved';
    case 'resolved':
      return 'closed';
    default:
      return null;
  }
}

export function guessCategoryHeuristic(text: string): IssueCategory {
  const t = text.toLowerCase();
  if (/projector|hdmi|screen|speaker|microphone|av |smartboard/.test(t)) return 'projector_av';
  if (/socket|outlet|spark|breaker|wire|plug|shock|power/.test(t)) return 'electrical';
  if (/pipe|leak|flood|tap|faucet|water|drain|sink|toilet flush/.test(t)) return 'plumbing';
  if (/wifi|wi-fi|internet|network|signal|ethernet|router|connect/.test(t)) return 'wifi_network';
  if (/washroom|restroom|soap|dirty|smell|clean|tissue|sanitation/.test(t)) return 'washroom';
  if (/desk|chair|table|hinge|bench|door|cabinet|furniture/.test(t)) return 'furniture';
  if (/ac |air cond|fan|cool|hot|light|bulb|lamp|vent/.test(t)) return 'hvac_lighting';
  return 'safety_other';
}

export const SLA_TARGET_HOURS: Record<IssuePriority, number> = {
  urgent: 4,
  high: 24,
  medium: 72,
  low: 120,
};

export interface IssueSlaStatus {
  state: 'resolved_on_time' | 'resolved_late' | 'overdue' | 'due_soon' | 'on_track';
  label: string;
  targetHours: number;
  elapsedHours: number;
  remainingHours: number;
}

export function getIssueSlaStatus(issue: CampusIssue, nowMs = Date.now()): IssueSlaStatus {
  const targetHours = SLA_TARGET_HOURS[issue.priority] || 72;
  const startMs = new Date(issue.createdAt).getTime();
  const safeStart = Number.isFinite(startMs) ? startMs : nowMs;
  const isClosed = issue.status === 'resolved' || issue.status === 'closed';

  if (isClosed) {
    const endMs = new Date(issue.resolvedAt || issue.updatedAt).getTime();
    const safeEnd = Number.isFinite(endMs) && endMs >= safeStart ? endMs : safeStart;
    const elapsedHours = Number(((safeEnd - safeStart) / (1000 * 60 * 60)).toFixed(1));
    const onTime = elapsedHours <= targetHours;
    return {
      state: onTime ? 'resolved_on_time' : 'resolved_late',
      label: onTime ? 'Met SLA' : 'Past SLA',
      targetHours,
      elapsedHours,
      remainingHours: Number((targetHours - elapsedHours).toFixed(1)),
    };
  }

  const elapsedHours = Number((Math.max(0, nowMs - safeStart) / (1000 * 60 * 60)).toFixed(1));
  const remainingHours = Number((targetHours - elapsedHours).toFixed(1));

  if (remainingHours < 0) {
    return {
      state: 'overdue',
      label: `Overdue ${Math.abs(Math.round(remainingHours))}h`,
      targetHours,
      elapsedHours,
      remainingHours,
    };
  }
  if (remainingHours <= targetHours * 0.25) {
    return {
      state: 'due_soon',
      label: `Due in ${Math.max(1, Math.round(remainingHours))}h`,
      targetHours,
      elapsedHours,
      remainingHours,
    };
  }
  return {
    state: 'on_track',
    label: `${Math.round(remainingHours)}h left`,
    targetHours,
    elapsedHours,
    remainingHours,
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function toEmailDocId(email: string): string {
  return normalizeEmail(email).replace(/[^a-z0-9]/g, '_');
}

export function isValidEmailAddress(email: string): boolean {
  const norm = normalizeEmail(email);
  return norm.length >= 5 && norm.length <= 120 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(norm);
}

const PRIORITY_WEIGHT: Record<IssuePriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export type IssueSortKey = 'newest' | 'priority' | 'upvotes' | 'oldest_open';

export function sortIssues(issues: CampusIssue[], sortBy: IssueSortKey): CampusIssue[] {
  const list = [...issues];
  if (sortBy === 'priority') {
    return list.sort(
      (a, b) =>
        PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority] ||
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  if (sortBy === 'upvotes') {
    return list.sort(
      (a, b) =>
        b.upvotesCount - a.upvotesCount ||
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  if (sortBy === 'oldest_open') {
    return list.sort((a, b) => {
      const aClosed = a.status === 'resolved' || a.status === 'closed' ? 1 : 0;
      const bClosed = b.status === 'resolved' || b.status === 'closed' ? 1 : 0;
      if (aClosed !== bClosed) return aClosed - bClosed;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
  }
  return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildIssuesCsv(issues: CampusIssue[]): string {
  const headers = [
    'Ticket Code',
    'Title',
    'Category',
    'Priority',
    'Status',
    'Building',
    'Room / Area',
    'Reporter',
    'Assigned Technician',
    'Followers',
    'Created At',
    'Resolved At',
    'Resolution Notes',
  ];
  const rows = issues.map((i) =>
    [
      i.ticketCode,
      i.title,
      i.category,
      i.priority,
      i.status,
      i.buildingName,
      i.room,
      i.reporterName,
      i.assignedToName || 'Unassigned',
      i.upvotesCount,
      i.createdAt,
      i.resolvedAt || '',
      i.resolutionNotes || '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}
