export type IssueCategory =
  | 'projector_av'
  | 'electrical'
  | 'furniture'
  | 'plumbing'
  | 'wifi_network'
  | 'washroom'
  | 'hvac_lighting'
  | 'safety_other';

export type IssuePriority = 'low' | 'medium' | 'high' | 'urgent';

export type IssueStatus =
  | 'submitted'
  | 'reviewed'
  | 'notified'
  | 'in_progress'
  | 'resolved'
  | 'closed';

export type UserRole = 'student' | 'staff' | 'admin';

export type TimelineStage =
  | 'submitted'
  | 'reviewed'
  | 'notified'
  | 'in_progress'
  | 'resolved'
  | 'closed'
  | 'comment'
  | 'duplicate_linked';

export type NotificationType =
  | 'submitted'
  | 'status_update'
  | 'assigned'
  | 'resolved'
  | 'comment'
  | 'duplicate';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  studentId?: string;
  department?: string;
  photoURL?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TimelineEvent {
  id: string;
  issueId: string;
  stage: TimelineStage;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  message: string;
  createdAt: string;
}

export interface CampusIssue {
  id: string;
  ticketCode: string;
  title: string;
  description: string;
  category: IssueCategory;
  priority: IssuePriority;
  status: IssueStatus;
  visibility: 'campus';
  buildingId: string;
  buildingName: string;
  room: string;
  reporterUid: string;
  reporterName: string;
  photoDataUrl?: string;
  aiCategorySuggestion?: string;
  aiReasoning?: string;
  assignedToId?: string;
  assignedToName?: string;
  resolutionNotes?: string;
  duplicateOfId?: string;
  upvotesCount: number;
  upvoterIds: string[];
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  timeline?: TimelineEvent[];
}

export interface AppNotification {
  id: string;
  recipientUid: string;
  issueId: string;
  issueTitle: string;
  type: NotificationType;
  message: string;
  read: boolean;
  createdAt: string;
}

export type CampusArea =
  | 'Old Site (Southern Campus)'
  | 'New Site (Northern Campus)'
  | 'Akotokyir & North';

export type BuildingKind =
  | 'lecture'
  | 'hall'
  | 'academic'
  | 'admin'
  | 'health'
  | 'library'
  | 'transport'
  | 'sports'
  | 'landmark';

export interface CampusBuilding {
  id: string;
  name: string;
  code: string;
  zone: string;
  campusArea: CampusArea;
  kind: BuildingKind;
  showOnMap?: boolean;
  floors: number;
  description: string;
  lat: number;
  lng: number;
  xPercent: number;
  yPercent: number;
  commonRooms: string[];
}

export interface MaintenanceStaff {
  id: string;
  name: string;
  roleTitle: string;
  specialty: string;
  categories: IssueCategory[];
  email: string;
  phone: string;
  avatarUrl?: string;
  initials: string;
  availability: 'Available' | 'On Field' | 'Busy';
}

export interface DuplicateMatch {
  issue: CampusIssue;
  score: number;
  reasons: string[];
}

export interface AICategorizeResult {
  category: IssueCategory;
  priority: IssuePriority;
  suggestedTitle: string;
  recommendedTeam: string;
  reasoning: string;
  safetyNote: string;
}

export interface AIAssistantDraft {
  title: string;
  description: string;
  category: IssueCategory;
  priority: IssuePriority;
  buildingId: string;
  room: string;
}

export interface AIAssistantMessage {
  role: 'user' | 'assistant';
  content: string;
  draft?: AIAssistantDraft | null;
}

export interface AdminEmailInvite {
  id: string;
  email: string;
  role: 'admin' | 'staff';
  note?: string;
  addedByUid: string;
  addedByName: string;
  createdAt: string;
}

export type ActiveView =
  | 'overview'
  | 'report'
  | 'my-issues'
  | 'map'
  | 'admin-queue'
  | 'admin-analytics'
  | 'admin-access'
  | 'notifications';
