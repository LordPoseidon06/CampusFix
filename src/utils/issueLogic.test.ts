import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findDuplicateIssues,
  computeAnalytics,
  validateIssueInput,
  getNextStatus,
  getProgressPercent,
  guessCategoryHeuristic,
  getIssueSlaStatus,
  isValidEmailAddress,
  toEmailDocId,
  sortIssues,
  buildIssuesCsv,
} from './issueLogic';
import type { CampusIssue } from '../types';

const sampleIssues: CampusIssue[] = [
  {
    id: 'issue-1',
    ticketCode: 'CF-1001',
    title: 'Broken ceiling projector flickering HDMI signal',
    description: 'Projector in CALC 101 flashes blue screen and drops HDMI every few minutes.',
    category: 'projector_av',
    priority: 'high',
    status: 'in_progress',
    visibility: 'campus',
    buildingId: 'calc-theatre',
    buildingName: 'C. A. Ackah Lecture Theatre (CALC)',
    room: 'CALC 101',
    reporterUid: 'u1',
    reporterName: 'Ama',
    upvotesCount: 5,
    upvoterIds: ['u1'],
    createdAt: '2026-12-28T08:00:00.000Z',
    updatedAt: '2026-12-28T10:00:00.000Z',
  },
  {
    id: 'issue-2',
    ticketCode: 'CF-1002',
    title: 'Pipe leak under washroom sink',
    description: 'Constant drip creating puddle near entrance.',
    category: 'plumbing',
    priority: 'urgent',
    status: 'resolved',
    visibility: 'campus',
    buildingId: 'casford-hall',
    buildingName: 'Casely Hayford Hall (Casford)',
    room: 'Block 2A',
    reporterUid: 'u2',
    reporterName: 'Kofi',
    upvotesCount: 8,
    upvoterIds: ['u2'],
    createdAt: '2026-12-27T08:00:00.000Z',
    updatedAt: '2026-12-27T14:00:00.000Z',
    resolvedAt: '2026-12-27T14:00:00.000Z',
  },
];

test('findDuplicateIssues flags matching active issue in same building and room', () => {
  const matches = findDuplicateIssues(
    {
      title: 'Projector HDMI keeps flickering',
      description: 'The projector flashes blue and loses HDMI signal during lecture.',
      buildingId: 'calc-theatre',
      room: 'calc101',
      category: 'projector_av',
    },
    sampleIssues
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].issue.id, 'issue-1');
  assert.ok(matches[0].score >= 0.7);
});

test('findDuplicateIssues ignores resolved issues and different buildings', () => {
  const resolvedMatch = findDuplicateIssues(
    {
      title: 'Pipe leak under washroom sink',
      description: 'Water dripping under sink in washroom block 2A.',
      buildingId: 'casford-hall',
      room: 'Block 2A',
      category: 'plumbing',
    },
    sampleIssues
  );
  assert.equal(resolvedMatch.length, 0);

  const otherBuilding = findDuplicateIssues(
    {
      title: 'Projector HDMI flickering blue screen',
      description: 'Projector losing HDMI connection repeatedly.',
      buildingId: 'sam-jonah-library',
      room: 'CALC 101',
      category: 'projector_av',
    },
    sampleIssues
  );
  assert.equal(otherBuilding.length, 0);
});

test('computeAnalytics calculates counts, resolution rate, and avg resolution time', () => {
  const stats = computeAnalytics(sampleIssues);
  assert.equal(stats.total, 2);
  assert.equal(stats.openCount, 1);
  assert.equal(stats.inProgressCount, 1);
  assert.equal(stats.resolvedCount, 1);
  assert.equal(stats.resolutionRate, 50);
  assert.equal(stats.avgResolutionHours, 6);
  assert.equal(stats.buildingHotspots[0].buildingId, 'calc-theatre');
});

test('validateIssueInput rejects missing fields and oversized photos', () => {
  const bad = validateIssueInput({
    title: 'Hi',
    description: 'short',
    buildingId: '',
    room: '',
    category: 'invalid',
    priority: 'medium',
    photoDataUrl: 'x'.repeat(100000),
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.title);
  assert.ok(bad.errors.description);
  assert.ok(bad.errors.buildingId);
  assert.ok(bad.errors.room);
  assert.ok(bad.errors.category);
  assert.ok(bad.errors.photoDataUrl);

  const good = validateIssueInput({
    title: 'Faulty wall socket',
    description: 'The power socket near row 3 does not charge any laptop.',
    buildingId: 'science-quadrangle',
    room: 'Lab 202',
    category: 'electrical',
    priority: 'high',
  });
  assert.equal(good.valid, true);
});

test('lifecycle progression and category heuristic work as expected', () => {
  assert.equal(getNextStatus('submitted'), 'reviewed');
  assert.equal(getNextStatus('reviewed'), 'notified');
  assert.equal(getNextStatus('notified'), 'in_progress');
  assert.equal(getNextStatus('in_progress'), 'resolved');
  assert.equal(getNextStatus('resolved'), 'closed');
  assert.equal(getNextStatus('closed'), null);
  assert.equal(getProgressPercent('resolved'), 100);
  assert.equal(guessCategoryHeuristic('Wi-Fi signal drops in the library'), 'wifi_network');
  assert.equal(guessCategoryHeuristic('Leaking water pipe in hostel bathroom'), 'plumbing');
});

test('getIssueSlaStatus flags overdue open tickets and SLA outcomes for resolved ones', () => {
  const now = new Date('2026-12-30T08:00:00.000Z').getTime();
  const openHigh = getIssueSlaStatus(sampleIssues[0], now); // 48h elapsed vs 24h target
  assert.equal(openHigh.state, 'overdue');
  assert.equal(openHigh.targetHours, 24);

  const resolvedUrgent = getIssueSlaStatus(sampleIssues[1], now); // 6h elapsed vs 4h target
  assert.equal(resolvedUrgent.state, 'resolved_late');
  assert.equal(resolvedUrgent.label, 'Past SLA');
});

test('email helpers accept diverse domains and generate Firestore-safe IDs', () => {
  assert.equal(isValidEmailAddress('samueloffei2006@gmail.com'), true);
  assert.equal(isValidEmailAddress('Officer.Mensah@ucc.edu.gh'), true);
  assert.equal(isValidEmailAddress('student@stu.ucc.edu.gh'), true);
  assert.equal(isValidEmailAddress('facilities@outlook.com'), true);
  assert.equal(isValidEmailAddress('not-an-email'), false);
  assert.equal(toEmailDocId('Officer.Mensah@UCC.edu.gh'), 'officer_mensah_ucc_edu_gh');
});

test('sortIssues and buildIssuesCsv order tickets and neutralize CSV formula cells', () => {
  const sortedByUrgency = sortIssues(sampleIssues, 'priority');
  assert.equal(sortedByUrgency[0].priority, 'urgent');

  const csv = buildIssuesCsv([
    {
      ...sampleIssues[0],
      title: '=SUM(A1:A2) Projector',
    },
  ]);
  assert.ok(csv.includes('"Ticket Code"'));
  assert.ok(csv.includes('"\'=SUM(A1:A2) Projector"'));
});
