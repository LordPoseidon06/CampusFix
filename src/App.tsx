import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  orderBy,
  Timestamp,
} from 'firebase/firestore';
import {
  LayoutDashboard,
  PlusCircle,
  ClipboardList,
  Map as MapIcon,
  ShieldCheck,
  BarChart3,
  Bell,
  HelpCircle,
  LogOut,
  Menu,
  X,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Wrench,
  Users,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import type {
  ActiveView,
  AdminEmailInvite,
  AppNotification,
  CampusIssue,
  IssueCategory,
  IssuePriority,
  IssueStatus,
  TimelineEvent,
  UserProfile,
  UserRole,
} from './types';
import {
  ADMIN_EMAIL,
  CAMPUS_BUILDINGS,
  CATEGORY_META,
  MAINTENANCE_STAFF,
  PRIORITY_META,
  STATUS_META,
  createSeedIssues,
  createSeedNotifications,
} from './data/campusData';
import {
  auth,
  db,
  getFriendlyAuthError,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  computeAnalytics,
  formatRelativeTime,
  generateSafeId,
  generateTicketCode,
  normalizeEmail,
  toEmailDocId,
} from './utils/issueLogic';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { ReportIssueView } from './components/ReportIssueView';
import { IssueListView } from './components/IssueListView';
import { IssueDetailDrawer } from './components/IssueDetailDrawer';
import { CampusMapView } from './components/CampusMapView';
import { AdminAnalyticsView } from './components/AdminAnalyticsView';
import { AdminAccessView } from './components/AdminAccessView';
import { NotificationsView } from './components/NotificationsView';
import { WalkthroughModal } from './components/WalkthroughModal';
import { CategoryIconTile } from './components/CategoryIcon';

const STORAGE_ISSUES_KEY = 'campusfix_preview_issues_v3';
const STORAGE_NOTIFS_KEY = 'campusfix_preview_notifs_v3';
const STORAGE_ADMIN_EMAILS_KEY = 'campusfix_preview_admin_emails_v1';
const STORAGE_TOUR_KEY = 'campusfix_tour_completed_v1';

function loadPreviewAdminEmails(): AdminEmailInvite[] {
  try {
    const raw = localStorage.getItem(STORAGE_ADMIN_EMAILS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [
    {
      id: toEmailDocId('estates.director@ucc.edu.gh'),
      email: 'estates.director@ucc.edu.gh',
      role: 'admin',
      note: 'Directorate of Physical Development & Estate Management',
      addedByUid: 'demo-admin',
      addedByName: 'Samuel Offei',
      createdAt: new Date().toISOString(),
    },
  ];
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    return new Date((val as { seconds: number }).seconds * 1000).toISOString();
  }
  return new Date().toISOString();
}

function loadPreviewIssues(): CampusIssue[] {
  try {
    const raw = localStorage.getItem(STORAGE_ISSUES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return createSeedIssues('demo-student-1', 'Ama Mensah');
}

function loadPreviewNotifications(): AppNotification[] {
  try {
    const raw = localStorage.getItem(STORAGE_NOTIFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return createSeedNotifications('demo-student-1');
}

function AppContent() {
  const autoStart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [previewMode, setPreviewMode] = useState<boolean>(autoStart);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isRefreshingAuth, setIsRefreshingAuth] = useState(false);

  const [issues, setIssues] = useState<CampusIssue[]>(() => (autoStart ? loadPreviewIssues() : []));
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    autoStart ? loadPreviewNotifications() : []
  );
  const [adminInvites, setAdminInvites] = useState<AdminEmailInvite[]>(() =>
    autoStart ? loadPreviewAdminEmails() : []
  );
  const [registeredUsers, setRegisteredUsers] = useState<UserProfile[]>([]);

  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [prefilledBuildingId, setPrefilledBuildingId] = useState<string | undefined>(undefined);
  const [prefilledRoom, setPrefilledRoom] = useState<string | undefined>(undefined);
  const [adminBuildingFilter, setAdminBuildingFilter] = useState<string | undefined>(undefined);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showWalkthrough, setShowWalkthrough] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  // Test Firestore connection on boot
  useEffect(() => {
    testConnection().catch(() => {});
  }, []);

  // Scroll to top cleanly whenever switching workspace views
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeView]);

  // Sync user profile document cleanly once a user is authenticated & verified
  const syncUserProfile = useCallback(async (user: FirebaseUser) => {
    const email = normalizeEmail(user.email || 'user@campus.edu').slice(0, 120);
    const displayName = (user.displayName || email.split('@')[0] || 'Campus User').slice(0, 80);

    // Unverified Email/Password users cannot write to Firestore under isVerified() rules yet.
    // Give them a clean local student session and show the Verify Email banner instead of crashing.
    if (!user.emailVerified) {
      setUserProfile({
        uid: user.uid,
        displayName,
        email,
        role: 'student',
        photoURL: user.photoURL || undefined,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    const userRef = doc(db, 'users', user.uid);
    try {
      const snap = await getDoc(userRef);
      const isBootstrappedAdmin = email === ADMIN_EMAIL.toLowerCase();

      let invitedRole: 'admin' | 'staff' | null = null;
      if (!isBootstrappedAdmin && user.email) {
        try {
          const inviteSnap = await getDoc(doc(db, 'admin_emails', toEmailDocId(user.email)));
          if (inviteSnap.exists()) {
            const invData = inviteSnap.data();
            if (
              invData.email === email &&
              (invData.role === 'admin' || invData.role === 'staff')
            ) {
              invitedRole = invData.role;
            }
          }
        } catch {
          // Non-invited user cannot read a missing invite doc — expected
        }
      }

      const resolvedElevatedRole: UserRole | null = isBootstrappedAdmin ? 'admin' : invitedRole;

      if (snap.exists()) {
        const data = snap.data();
        const effectiveRole: UserRole =
          resolvedElevatedRole === 'admin' || data.role === 'admin'
            ? 'admin'
            : resolvedElevatedRole === 'staff'
            ? 'staff'
            : data.role;
        setUserProfile({
          uid: data.uid,
          displayName: data.displayName,
          email: data.email,
          role: effectiveRole,
          studentId: data.studentId,
          department: data.department,
          photoURL: data.photoURL,
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        });
      } else {
        const role: UserRole = resolvedElevatedRole === 'admin' ? 'admin' : 'student';
        await setDoc(userRef, {
          uid: user.uid,
          displayName,
          email,
          role,
          ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 400) } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setUserProfile({
          uid: user.uid,
          displayName,
          email,
          role: resolvedElevatedRole || role,
          photoURL: user.photoURL || undefined,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      console.error('Failed to sync user profile:', err);
      setAuthError('Could not load your profile permissions right now. Please try refreshing.');
      setUserProfile({
        uid: user.uid,
        displayName,
        email,
        role: 'student',
        photoURL: user.photoURL || undefined,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setPreviewMode(false);
        await syncUserProfile(user);
      } else {
        setUserProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [syncUserProfile]);

  // Persist preview data locally when in preview mode
  useEffect(() => {
    if (!previewMode) return;
    try {
      localStorage.setItem(STORAGE_ISSUES_KEY, JSON.stringify(issues));
    } catch {
      // ignore quota errors
    }
  }, [previewMode, issues]);

  useEffect(() => {
    if (!previewMode) return;
    try {
      localStorage.setItem(STORAGE_NOTIFS_KEY, JSON.stringify(notifications));
    } catch {
      // ignore
    }
  }, [previewMode, notifications]);

  useEffect(() => {
    if (!previewMode) return;
    try {
      localStorage.setItem(STORAGE_ADMIN_EMAILS_KEY, JSON.stringify(adminInvites));
    } catch {
      // ignore
    }
  }, [previewMode, adminInvites]);

  // Firestore real-time subscriptions when signed in with Google
  const activeUid = firebaseUser?.uid;
  useEffect(() => {
    if (!authReady || !activeUid || previewMode) return;

    const issuesQuery = query(
      collection(db, 'issues'),
      where('visibility', '==', 'campus'),
      limit(60)
    );
    const unsubIssues = onSnapshot(
      issuesQuery,
      (snap) => {
        const list: CampusIssue[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: data.id,
            ticketCode: data.ticketCode,
            title: data.title,
            description: data.description,
            category: data.category,
            priority: data.priority,
            status: data.status,
            visibility: 'campus',
            buildingId: data.buildingId,
            buildingName: data.buildingName,
            room: data.room,
            reporterUid: data.reporterUid,
            reporterName: data.reporterName,
            photoDataUrl: data.photoDataUrl,
            aiCategorySuggestion: data.aiCategorySuggestion,
            aiReasoning: data.aiReasoning,
            assignedToId: data.assignedToId,
            assignedToName: data.assignedToName,
            resolutionNotes: data.resolutionNotes,
            duplicateOfId: data.duplicateOfId,
            upvotesCount: data.upvotesCount ?? 0,
            upvoterIds: Array.isArray(data.upvoterIds) ? data.upvoterIds : [],
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
            resolvedAt: data.resolvedAt ? timestampToIso(data.resolvedAt) : undefined,
          };
        });
        setIssues(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'issues')
    );

    const notifQuery = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', activeUid),
      limit(50)
    );
    const unsubNotifs = onSnapshot(
      notifQuery,
      (snap) => {
        const list: AppNotification[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: data.id,
              recipientUid: data.recipientUid,
              issueId: data.issueId,
              issueTitle: data.issueTitle,
              type: data.type,
              message: data.message,
              read: Boolean(data.read),
              createdAt: timestampToIso(data.createdAt),
            };
          })
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    return () => {
      unsubIssues();
      unsubNotifs();
    };
  }, [authReady, activeUid, previewMode]);

  // Load timeline events when an issue drawer opens (Firestore mode)
  const [drawerTimeline, setDrawerTimeline] = useState<TimelineEvent[] | null>(null);
  useEffect(() => {
    if (!selectedIssueId || previewMode || !activeUid) {
      setDrawerTimeline(null);
      return;
    }
    const path = `issues/${selectedIssueId}/timeline`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setDrawerTimeline(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: data.id,
              issueId: data.issueId,
              stage: data.stage,
              actorUid: data.actorUid,
              actorName: data.actorName,
              actorRole: data.actorRole,
              message: data.message,
              createdAt: timestampToIso(data.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return unsub;
  }, [selectedIssueId, previewMode, activeUid]);

  const currentUserId = previewMode ? 'demo-student-1' : firebaseUser?.uid || '';
  const currentUserName = previewMode
    ? 'Ama Mensah'
    : userProfile?.displayName || firebaseUser?.displayName || 'Campus User';
  const isUnverifiedEmailUser = Boolean(firebaseUser && !previewMode && !firebaseUser.emailVerified);
  // STRICT: Admin access ONLY for verified, authorized real accounts (never in demo/preview mode)
  const isAdmin = Boolean(
    firebaseUser?.emailVerified && !previewMode && userProfile?.role === 'admin'
  );
  const currentRole: UserRole = previewMode
    ? 'student'
    : isAdmin
    ? 'admin'
    : userProfile?.role || 'student';

  // Immediately redirect unauthorized users away from any admin route
  useEffect(() => {
    if (authReady && !isAdmin && activeView.startsWith('admin-')) {
      setActiveView('overview');
    }
  }, [authReady, isAdmin, activeView]);

  // Admin-only real-time subscriptions for multi-domain email allowlist & user management
  useEffect(() => {
    if (!authReady || !activeUid || previewMode || !isAdmin) {
      if (!previewMode) {
        setAdminInvites([]);
        setRegisteredUsers([]);
      }
      return;
    }

    const unsubInvites = onSnapshot(
      query(collection(db, 'admin_emails'), limit(100)),
      (snap) => {
        setAdminInvites(
          snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: data.id,
                email: data.email,
                role: data.role,
                note: data.note,
                addedByUid: data.addedByUid,
                addedByName: data.addedByName,
                createdAt: timestampToIso(data.createdAt),
              } as AdminEmailInvite;
            })
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admin_emails')
    );

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(100)),
      (snap) => {
        setRegisteredUsers(
          snap.docs
            .map((d) => {
              const data = d.data();
              return {
                uid: data.uid,
                displayName: data.displayName,
                email: data.email,
                role: data.role,
                studentId: data.studentId,
                department: data.department,
                photoURL: data.photoURL,
                createdAt: timestampToIso(data.createdAt),
                updatedAt: timestampToIso(data.updatedAt),
              } as UserProfile;
            })
            .sort((a, b) => a.displayName.localeCompare(b.displayName))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    return () => {
      unsubInvites();
      unsubUsers();
    };
  }, [authReady, activeUid, previewMode, isAdmin]);

  const selectedIssue = useMemo(() => {
    if (!selectedIssueId) return null;
    const found = issues.find((i) => i.id === selectedIssueId) || null;
    if (!found) return null;
    if (!previewMode && drawerTimeline) {
      return { ...found, timeline: drawerTimeline };
    }
    return found;
  }, [selectedIssueId, issues, drawerTimeline, previewMode]);

  const myIssues = useMemo(
    () => issues.filter((i) => i.reporterUid === currentUserId),
    [issues, currentUserId]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const analytics = useMemo(() => computeAnalytics(issues), [issues]);
  const myAnalytics = useMemo(() => computeAnalytics(myIssues), [myIssues]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setActiveView('overview');
    } catch (err) {
      setAuthError(getFriendlyAuthError(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setIsSigningIn(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      setActiveView('overview');
    } catch (err) {
      setAuthError(getFriendlyAuthError(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleEmailSignUp = async (name: string, email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setIsSigningIn(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name.slice(0, 80) });
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Account created even if verification email delivery is temporarily throttled
      }
      setActiveView('overview');
      showToast('Account created! Check your email inbox to verify your address.');
    } catch (err) {
      setAuthError(getFriendlyAuthError(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handlePasswordReset = async (email: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setIsSigningIn(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice(`Password reset link sent to ${email}. Check your inbox and spam folder.`);
    } catch (err) {
      setAuthError(getFriendlyAuthError(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleResendVerification = async () => {
    if (!firebaseUser) return;
    setIsRefreshingAuth(true);
    try {
      await sendEmailVerification(firebaseUser);
      showToast(`Verification email resent to ${firebaseUser.email}.`);
    } catch (err) {
      showToast(getFriendlyAuthError(err));
    } finally {
      setIsRefreshingAuth(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!firebaseUser) return;
    setIsRefreshingAuth(true);
    try {
      await firebaseUser.reload();
      await firebaseUser.getIdToken(true);
      const refreshed = auth.currentUser;
      if (refreshed) {
        setFirebaseUser(refreshed);
        await syncUserProfile(refreshed);
        if (refreshed.emailVerified) {
          showToast('Email verified! Full access unlocked.');
        } else {
          showToast('Not verified yet. Open the link in your inbox, then tap Refresh.');
        }
      }
    } catch (err) {
      showToast(getFriendlyAuthError(err));
    } finally {
      setIsRefreshingAuth(false);
    }
  };

  const handleEnterStudentDemo = () => {
    setAuthError(null);
    setAuthNotice(null);
    setPreviewMode(true);
    setIssues(loadPreviewIssues());
    setNotifications(loadPreviewNotifications());
    setActiveView('overview');
    if (!autoStart && !localStorage.getItem(STORAGE_TOUR_KEY)) {
      setShowWalkthrough(true);
    }
  };

  const handleAddAdminEmail = async (email: string, role: 'admin' | 'staff', note: string) => {
    const cleanEmail = normalizeEmail(email);
    const emailKey = toEmailDocId(cleanEmail);
    if (previewMode) {
      const next: AdminEmailInvite = {
        id: emailKey,
        email: cleanEmail,
        role,
        ...(note ? { note } : {}),
        addedByUid: currentUserId,
        addedByName: currentUserName,
        createdAt: new Date().toISOString(),
      };
      setAdminInvites((prev) => [next, ...prev]);
      showToast(`Authorized ${cleanEmail} as ${role} (preview).`);
      return;
    }
    try {
      await setDoc(doc(db, 'admin_emails', emailKey), {
        id: emailKey,
        email: cleanEmail,
        role,
        ...(note ? { note: note.slice(0, 120) } : {}),
        addedByUid: currentUserId,
        addedByName: currentUserName.slice(0, 80),
        createdAt: serverTimestamp(),
      });
      showToast(`Authorized ${cleanEmail} as ${role}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admin_emails/${emailKey}`);
    }
  };

  const handleRemoveAdminEmail = async (invite: AdminEmailInvite) => {
    if (previewMode) {
      setAdminInvites((prev) => prev.filter((item) => item.id !== invite.id));
      showToast(`Removed ${invite.email}.`);
      return;
    }
    try {
      await deleteDoc(doc(db, 'admin_emails', invite.id));
      showToast(`Removed ${invite.email}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admin_emails/${invite.id}`);
    }
  };

  const handleUpdateUserRole = async (user: UserProfile, role: UserRole) => {
    if (previewMode) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        role,
        updatedAt: serverTimestamp(),
      });
      showToast(`Updated ${user.displayName} to ${role}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleSignOut = async () => {
    if (previewMode) {
      setPreviewMode(false);
      setActiveView('overview');
      return;
    }
    await signOut(auth);
  };

  const handleSubmitIssue = async (payload: {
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
  }) => {
    const building =
      CAMPUS_BUILDINGS.find((b) => b.id === payload.buildingId) || CAMPUS_BUILDINGS[0];
    const nowIso = new Date().toISOString();
    const issueId = generateSafeId('issue');
    const eventId = generateSafeId('ev');
    const notifId = generateSafeId('notif');
    const ticketCode = generateTicketCode(issues.length);

    if (isUnverifiedEmailUser) {
      showToast('Please verify your email address first using the banner at the top.');
      return;
    }

    if (previewMode) {
      const newIssue: CampusIssue = {
        id: issueId,
        ticketCode,
        title: payload.title,
        description: payload.description,
        category: payload.category,
        priority: payload.priority,
        status: 'submitted',
        visibility: 'campus',
        buildingId: building.id,
        buildingName: building.name,
        room: payload.room,
        reporterUid: currentUserId,
        reporterName: currentUserName,
        ...(payload.photoDataUrl ? { photoDataUrl: payload.photoDataUrl } : {}),
        ...(payload.aiCategorySuggestion ? { aiCategorySuggestion: payload.aiCategorySuggestion } : {}),
        ...(payload.aiReasoning ? { aiReasoning: payload.aiReasoning } : {}),
        upvotesCount: 1,
        upvoterIds: [currentUserId],
        createdAt: nowIso,
        updatedAt: nowIso,
        timeline: [
          {
            id: eventId,
            issueId,
            stage: 'submitted',
            actorUid: currentUserId,
            actorName: currentUserName,
            actorRole: currentRole,
            message: `Report submitted for ${building.name}, ${payload.room}.`,
            createdAt: nowIso,
          },
        ],
      };
      setIssues((prev) => [newIssue, ...prev]);
      setNotifications((prev) => [
        {
          id: notifId,
          recipientUid: currentUserId,
          issueId,
          issueTitle: payload.title,
          type: 'submitted',
          message: `Ticket ${ticketCode} logged and awaiting admin review.`,
          read: false,
          createdAt: nowIso,
        },
        ...prev,
      ]);
      showToast(`Report ${ticketCode} submitted successfully.`);
      setActiveView('my-issues');
      setSelectedIssueId(issueId);
      return;
    }

    // Real Firestore atomic batch write
    try {
      const batch = writeBatch(db);
      const issueDoc: Record<string, unknown> = {
        id: issueId,
        ticketCode,
        title: payload.title,
        description: payload.description,
        category: payload.category,
        priority: payload.priority,
        status: 'submitted',
        visibility: 'campus',
        buildingId: building.id,
        buildingName: building.name,
        room: payload.room,
        reporterUid: currentUserId,
        reporterName: currentUserName,
        upvotesCount: 1,
        upvoterIds: [currentUserId],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (payload.photoDataUrl) issueDoc.photoDataUrl = payload.photoDataUrl;
      if (payload.aiCategorySuggestion) issueDoc.aiCategorySuggestion = payload.aiCategorySuggestion;
      if (payload.aiReasoning) issueDoc.aiReasoning = payload.aiReasoning.slice(0, 300);

      batch.set(doc(db, 'issues', issueId), issueDoc);
      batch.set(doc(db, 'issues', issueId, 'timeline', eventId), {
        id: eventId,
        issueId,
        stage: 'submitted',
        actorUid: currentUserId,
        actorName: currentUserName,
        actorRole: currentRole,
        message: `Report submitted for ${building.name}, ${payload.room}.`,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientUid: currentUserId,
        issueId,
        issueTitle: payload.title.slice(0, 120),
        type: 'submitted',
        message: `Ticket ${ticketCode} logged and awaiting admin review.`,
        read: false,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`Report ${ticketCode} saved to CampusFix.`);
      setActiveView('my-issues');
      setSelectedIssueId(issueId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `issues/${issueId}`);
    }
  };

  const handleToggleUpvote = async (issueId: string) => {
    if (isUnverifiedEmailUser) {
      showToast('Please verify your email address first using the banner at the top.');
      return;
    }
    const target = issues.find((i) => i.id === issueId);
    if (!target) return;
    const already = target.upvoterIds.includes(currentUserId);
    const nextIds = already
      ? target.upvoterIds.filter((id) => id !== currentUserId)
      : [...target.upvoterIds, currentUserId].slice(0, 50);
    const nextCount = already ? Math.max(0, target.upvotesCount - 1) : target.upvotesCount + 1;

    if (previewMode) {
      setIssues((prev) =>
        prev.map((i) =>
          i.id === issueId
            ? { ...i, upvotesCount: nextCount, upvoterIds: nextIds, updatedAt: new Date().toISOString() }
            : i
        )
      );
      showToast(already ? 'Unfollowed report.' : `Following ${target.ticketCode} for updates.`);
      return;
    }

    try {
      await updateDoc(doc(db, 'issues', issueId), {
        upvotesCount: nextCount,
        upvoterIds: nextIds,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `issues/${issueId}`);
    }
  };

  const handleFollowExistingFromDuplicate = (issueId: string) => {
    const target = issues.find((i) => i.id === issueId);
    if (target && !target.upvoterIds.includes(currentUserId)) {
      handleToggleUpvote(issueId);
    }
    setSelectedIssueId(issueId);
  };

  const handleAddComment = async (issueId: string, message: string) => {
    if (isUnverifiedEmailUser) {
      showToast('Please verify your email address first using the banner at the top.');
      return;
    }
    const eventId = generateSafeId('ev');
    const nowIso = new Date().toISOString();
    if (previewMode) {
      const ev: TimelineEvent = {
        id: eventId,
        issueId,
        stage: 'comment',
        actorUid: currentUserId,
        actorName: currentUserName,
        actorRole: currentRole,
        message,
        createdAt: nowIso,
      };
      setIssues((prev) =>
        prev.map((i) =>
          i.id === issueId
            ? { ...i, updatedAt: nowIso, timeline: [...(i.timeline || []), ev] }
            : i
        )
      );
      showToast('Update posted to timeline.');
      return;
    }

    try {
      await setDoc(doc(db, 'issues', issueId, 'timeline', eventId), {
        id: eventId,
        issueId,
        stage: 'comment',
        actorUid: currentUserId,
        actorName: currentUserName,
        actorRole: currentRole,
        message: message.slice(0, 500),
        createdAt: serverTimestamp(),
      });
      showToast('Update posted to timeline.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `issues/${issueId}/timeline/${eventId}`);
    }
  };

  const handleAdminUpdate = async (
    issueId: string,
    updates: {
      status?: IssueStatus;
      priority?: IssuePriority;
      assignedToId?: string;
      resolutionNotes?: string;
      duplicateOfId?: string;
    }
  ) => {
    const target = issues.find((i) => i.id === issueId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const staff = MAINTENANCE_STAFF.find((s) => s.id === updates.assignedToId);
    const nextStatus = updates.status || target.status;
    const statusChanged = nextStatus !== target.status;
    const assigneeChanged = (updates.assignedToId || '') !== (target.assignedToId || '');

    const summaryParts: string[] = [];
    if (statusChanged) summaryParts.push(`Status changed to ${STATUS_META[nextStatus].label}.`);
    if (assigneeChanged && staff) summaryParts.push(`Assigned to ${staff.name} (${staff.roleTitle}).`);
    if (updates.resolutionNotes && updates.resolutionNotes !== target.resolutionNotes) {
      summaryParts.push(`Resolution note: ${updates.resolutionNotes}`);
    }
    const eventMessage =
      summaryParts.join(' ') || `Updated ticket triage details (${PRIORITY_META[updates.priority || target.priority].label} priority).`;

    const eventId = generateSafeId('ev');
    const notifId = generateSafeId('notif');
    const notifType = nextStatus === 'resolved' ? 'resolved' : assigneeChanged ? 'assigned' : 'status_update';

    if (previewMode) {
      const ev: TimelineEvent = {
        id: eventId,
        issueId,
        stage: statusChanged ? nextStatus : 'comment',
        actorUid: currentUserId,
        actorName: currentUserName,
        actorRole: 'admin',
        message: eventMessage,
        createdAt: nowIso,
      };
      setIssues((prev) =>
        prev.map((i) =>
          i.id === issueId
            ? {
                ...i,
                status: nextStatus,
                priority: updates.priority || i.priority,
                assignedToId: staff ? staff.id : updates.assignedToId === undefined ? i.assignedToId : undefined,
                assignedToName: staff ? staff.name : updates.assignedToId === undefined ? i.assignedToName : undefined,
                resolutionNotes: updates.resolutionNotes ?? i.resolutionNotes,
                duplicateOfId: updates.duplicateOfId ?? i.duplicateOfId,
                updatedAt: nowIso,
                resolvedAt: nextStatus === 'resolved' ? nowIso : i.resolvedAt,
                timeline: [...(i.timeline || []), ev],
              }
            : i
        )
      );
      setNotifications((prev) => [
        {
          id: notifId,
          recipientUid: target.reporterUid,
          issueId,
          issueTitle: target.title,
          type: notifType,
          message: eventMessage.slice(0, 290),
          read: false,
          createdAt: nowIso,
        },
        ...prev,
      ]);
      showToast(`Updated ${target.ticketCode} & notified student.`);
      return;
    }

    try {
      const batch = writeBatch(db);
      const patch: Record<string, unknown> = {
        status: nextStatus,
        priority: updates.priority || target.priority,
        updatedAt: serverTimestamp(),
      };
      if (staff) {
        patch.assignedToId = staff.id;
        patch.assignedToName = staff.name;
      }
      if (updates.resolutionNotes !== undefined) {
        patch.resolutionNotes = updates.resolutionNotes.slice(0, 800);
      }
      if (updates.duplicateOfId) {
        patch.duplicateOfId = updates.duplicateOfId;
      }
      if (nextStatus === 'resolved') {
        patch.resolvedAt = serverTimestamp();
      }
      batch.update(doc(db, 'issues', issueId), patch);
      batch.set(doc(db, 'issues', issueId, 'timeline', eventId), {
        id: eventId,
        issueId,
        stage: statusChanged ? nextStatus : 'comment',
        actorUid: currentUserId,
        actorName: currentUserName,
        actorRole: 'admin',
        message: eventMessage.slice(0, 500),
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientUid: target.reporterUid,
        issueId,
        issueTitle: target.title.slice(0, 120),
        type: notifType,
        message: eventMessage.slice(0, 290),
        read: false,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`Updated ${target.ticketCode} & notified student.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `issues/${issueId}`);
    }
  };

  const handleDeleteIssue = async (issueId: string) => {
    if (previewMode) {
      setIssues((prev) => prev.filter((i) => i.id !== issueId));
      showToast('Issue deleted.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'issues', issueId));
      showToast('Issue deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `issues/${issueId}`);
    }
  };

  const handleMarkNotifRead = async (id: string) => {
    if (previewMode) {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      return;
    }
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  const handleMarkAllNotifsRead = async () => {
    if (previewMode) {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      return;
    }
    try {
      const batch = writeBatch(db);
      for (const n of notifications.filter((item) => !item.read)) {
        batch.update(doc(db, 'notifications', n.id), { read: true });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    }
  };

  const handleLoadSampleDataToFirestore = async () => {
    if (previewMode || !firebaseUser) return;
    const seeds = createSeedIssues(firebaseUser.uid, currentUserName).slice(0, 6);
    try {
      const existing = await getDocs(query(collection(db, 'issues'), limit(1)));
      if (!existing.empty) {
        showToast('Campus issues are already loaded.');
        return;
      }
      const batch = writeBatch(db);
      for (const s of seeds) {
        const docData: Record<string, unknown> = {
          id: s.id,
          ticketCode: s.ticketCode,
          title: s.title,
          description: s.description,
          category: s.category,
          priority: s.priority,
          status: s.status,
          visibility: 'campus',
          buildingId: s.buildingId,
          buildingName: s.buildingName,
          room: s.room,
          reporterUid: firebaseUser.uid,
          reporterName: s.reporterName,
          upvotesCount: s.upvotesCount,
          upvoterIds: [firebaseUser.uid],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (s.photoDataUrl) docData.photoDataUrl = s.photoDataUrl;
        if (s.aiReasoning) docData.aiReasoning = s.aiReasoning;
        if (s.assignedToId) docData.assignedToId = s.assignedToId;
        if (s.assignedToName) docData.assignedToName = s.assignedToName;
        if (s.resolutionNotes) docData.resolutionNotes = s.resolutionNotes;
        batch.set(doc(db, 'issues', s.id), docData);
      }
      await batch.commit();
      showToast('Loaded sample campus issues into Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'issues');
    }
  };

  const closeTour = () => {
    setShowWalkthrough(false);
    try {
      localStorage.setItem(STORAGE_TOUR_KEY, '1');
    } catch {
      // ignore
    }
  };

  if (!authReady && !previewMode) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center">
        <p className="text-sm font-semibold text-slate-500">Loading CampusFix...</p>
      </div>
    );
  }

  if (!firebaseUser && !previewMode) {
    return (
      <AuthScreen
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onPasswordReset={handlePasswordReset}
        onEnterStudentDemo={handleEnterStudentDemo}
        authError={authError}
        authNotice={authNotice}
        isSigningIn={isSigningIn}
      />
    );
  }

  const navItems: Array<{
    key: ActiveView;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
    section: 'student' | 'admin';
  }> = [
    { key: 'overview', label: 'Student Dashboard', icon: LayoutDashboard, section: 'student' },
    { key: 'report', label: 'Report Issue', icon: PlusCircle, section: 'student' },
    { key: 'my-issues', label: 'My Reports', icon: ClipboardList, badge: myIssues.length, section: 'student' },
    { key: 'map', label: 'Campus Map', icon: MapIcon, section: 'student' },
    { key: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount || undefined, section: 'student' },
    { key: 'admin-queue', label: 'Admin Queue', icon: ShieldCheck, badge: analytics.awaitingReviewCount || undefined, section: 'admin' },
    { key: 'admin-analytics', label: 'Analytics', icon: BarChart3, section: 'admin' },
    { key: 'admin-access', label: 'Team & Access', icon: Users, badge: adminInvites.length + 1, section: 'admin' },
  ];

  const handleNavClick = (view: ActiveView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const renderSidebar = () => (
    <div className="h-full flex flex-col bg-[#0F172A] text-slate-100">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80">
        <span className="font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
          CampusFix
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Primary workspace navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-3 mb-2 text-[11px] font-semibold text-slate-400">Student Portal</p>
          <ul className="space-y-1">
            {navItems
              .filter((item) => item.section === 'student')
              .map((item) => {
                const Icon = item.icon;
                const active = activeView === item.key;
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() => handleNavClick(item.key)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#2563EB] text-white'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span
                          className={`text-[11px] font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded ${
                            active ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-200'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
          </ul>
        </div>

        {isAdmin && (
          <div>
            <p className="px-3 mb-2 text-[11px] font-semibold text-slate-400">Admin Console</p>
            <ul className="space-y-1">
              {navItems
                .filter((item) => item.section === 'admin')
                .map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.key;
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#0D9488] text-white'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span
                            className={`text-[11px] font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded ${
                              active ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-200'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
            </ul>
          </div>
        )}
      </nav>

      <div className="p-3 border-t border-slate-800/80 space-y-2">
        <button
          type="button"
          onClick={() => {
            setShowWalkthrough(true);
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
        >
          <HelpCircle className="w-4 h-4 shrink-0" />
          Take Walkthrough Tour
        </button>

        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">{currentUserName}</p>
            <p className="text-[11px] text-slate-400 truncate capitalize">
              {previewMode
                ? 'Student demo'
                : isUnverifiedEmailUser
                ? 'Verify email'
                : `${currentRole} · Cloud sync`}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label={previewMode ? 'Exit preview mode' : 'Sign out'}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebar()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/50"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div className="w-64 h-full" onClick={(e) => e.stopPropagation()}>
            {renderSidebar()}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Contextual Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <p className="text-sm font-semibold text-slate-900 truncate">
              {navItems.find((n) => n.key === activeView)?.label || 'CampusFix'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveView('notifications')}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono tabular-nums font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveView('report')}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-4 h-4 shrink-0" />
              <span>Report Issue</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {previewMode && (
            <div className="mb-5 px-4 py-2.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
              <span>
                Exploring Student Demo — changes save locally in your browser.
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
              >
                Sign in for cloud sync
              </button>
            </div>
          )}

          {isUnverifiedEmailUser && (
            <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-950">
              <div className="flex items-start gap-2.5 min-w-0">
                <MailCheck className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Verify your email to submit reports</p>
                  <p className="text-xs text-amber-800 mt-0.5">
                    We sent a verification link to <span className="font-mono font-semibold">{firebaseUser?.email}</span>. Click it, then tap Refresh.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isRefreshingAuth}
                  onClick={handleResendVerification}
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  Resend Email
                </button>
                <button
                  type="button"
                  disabled={isRefreshingAuth}
                  onClick={handleRefreshVerification}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingAuth ? 'animate-spin' : ''}`} />
                  Refresh Status
                </button>
              </div>
            </div>
          )}

          {toast && (
            <div
              role="status"
              className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-[#0F172A] text-white text-sm font-medium shadow-xl flex items-center gap-2 animate-modal-in"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              {toast}
            </div>
          )}

          {/* Student Overview Dashboard */}
          {activeView === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance]">
                    Welcome back, {currentUserName.split(' ')[0]}
                  </h1>
                  <p className="text-sm text-slate-600 mt-1">
                    Track your submitted campus repairs, follow nearby building alerts, or start a new AI-assisted report.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWalkthrough(true)}
                  className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                >
                  New here? Start guided tour →
                </button>
              </div>

              {/* Student KPI Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs font-semibold text-slate-500">My Open Reports</p>
                  <p className="font-mono tabular-nums text-3xl font-bold text-slate-900 mt-1.5">
                    {myAnalytics.openCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Active tickets</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs font-semibold text-slate-500">In Progress</p>
                  <p className="font-mono tabular-nums text-3xl font-bold text-[#2563EB] mt-1.5">
                    {myAnalytics.inProgressCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Crew dispatched</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs font-semibold text-slate-500">Resolved</p>
                  <p className="font-mono tabular-nums text-3xl font-bold text-emerald-700 mt-1.5">
                    {myAnalytics.resolvedCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {myAnalytics.avgResolutionHours ? `${myAnalytics.avgResolutionHours}h avg fix` : 'Ready to track'}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs font-semibold text-slate-500">Campus Urgent</p>
                  <p className="font-mono tabular-nums text-3xl font-bold text-rose-600 mt-1.5">
                    {analytics.urgentOpenCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Across {analytics.buildingHotspots.length} buildings</p>
                </div>
              </div>

              {/* Main 2-column dashboard body */}
              <div className="grid lg:grid-cols-12 gap-6 items-start">
                <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Recent Campus Reports
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveView('my-issues')}
                      className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                    >
                      View all →
                    </button>
                  </div>
                  {issues.length === 0 ? (
                    <div className="p-10 text-center">
                      <Wrench className="w-8 h-8 text-slate-300 mx-auto mb-3" />
                      <p className="text-sm font-bold text-slate-900">No issues reported yet</p>
                      <p className="text-xs text-slate-500 mt-1 mb-4">
                        Submit a lecture hall, hostel, Wi-Fi, or washroom report to begin tracking.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveView('report')}
                        className="px-4 py-2 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                      >
                        Report First Issue
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {issues.slice(0, 5).map((issue) => (
                        <button
                          key={issue.id}
                          type="button"
                          onClick={() => setSelectedIssueId(issue.id)}
                          className="w-full px-5 py-3.5 hover:bg-slate-50 text-left flex items-center gap-3.5 transition-colors"
                        >
                          <CategoryIconTile category={issue.category} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-slate-900 truncate">{issue.title}</p>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              <span className="font-mono tabular-nums">{issue.ticketCode}</span> ·{' '}
                              {issue.buildingName}, {issue.room} ·{' '}
                              <span className="font-mono tabular-nums">
                                {formatRelativeTime(issue.createdAt)}
                              </span>
                            </p>
                          </div>
                          <span
                            className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                              STATUS_META[issue.status].textColor
                            }`}
                          >
                            {STATUS_META[issue.status].label}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                <div className="lg:col-span-5 space-y-5">
                  <section className="bg-white border border-slate-200 rounded-xl p-5">
                    <h2 className="font-display text-base font-bold text-slate-900 mb-3">
                      Quick Actions
                    </h2>
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setActiveView('report')}
                        className="w-full p-3.5 rounded-lg border border-slate-200 hover:border-[#2563EB] hover:bg-[#EFF6FF]/40 text-left flex items-center justify-between gap-3 transition-colors"
                      >
                        <div>
                          <p className="text-sm font-bold text-slate-900">Submit Issue with AI Assistant</p>
                          <p className="text-xs text-slate-500">Auto-categorize photos & check duplicates</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#2563EB] shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveView('map')}
                        className="w-full p-3.5 rounded-lg border border-slate-200 hover:border-[#0D9488] hover:bg-[#F0FDFA]/60 text-left flex items-center justify-between gap-3 transition-colors"
                      >
                        <div>
                          <p className="text-sm font-bold text-slate-900">Open Campus Hotspot Map</p>
                          <p className="text-xs text-slate-500">Inspect active issues across UCC Old & New Site</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#0D9488] shrink-0" />
                      </button>

                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setActiveView('admin-queue')}
                          className="w-full p-3.5 rounded-lg border border-slate-200 hover:border-slate-400 hover:bg-slate-50 text-left flex items-center justify-between gap-3 transition-colors"
                        >
                          <div>
                            <p className="text-sm font-bold text-slate-900">Facilities Admin Console</p>
                            <p className="text-xs text-slate-500">Assign staff, update statuses &amp; view charts</p>
                          </div>
                          <ArrowRight className="w-4 h-4 text-slate-600 shrink-0" />
                        </button>
                      )}
                    </div>
                  </section>

                  <section className="bg-white border border-slate-200 rounded-xl p-5">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Latest Alerts
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveView('notifications')}
                        className="text-xs font-semibold text-[#2563EB] hover:underline"
                      >
                        See all
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-500">No updates yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {notifications.slice(0, 3).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              handleMarkNotifRead(n.id);
                              setSelectedIssueId(n.issueId);
                            }}
                            className="w-full text-left flex items-start gap-2.5 group"
                          >
                            <Clock className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 group-hover:text-[#2563EB] truncate">
                                {n.issueTitle}
                              </p>
                              <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{n.message}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              </div>
            </div>
          )}

          {activeView === 'report' && (
            <ReportIssueView
              existingIssues={issues}
              currentUserId={currentUserId}
              prefilledBuildingId={prefilledBuildingId}
              prefilledRoom={prefilledRoom}
              onClearPrefill={() => {
                setPrefilledBuildingId(undefined);
                setPrefilledRoom(undefined);
              }}
              onSubmitIssue={handleSubmitIssue}
              onFollowExisting={handleFollowExistingFromDuplicate}
              onOpenMapPicker={() => setActiveView('map')}
            />
          )}

          {activeView === 'my-issues' && (
            <IssueListView
              title="My Reported Issues"
              subtitle="Follow every ticket you submitted from intake through maintenance resolution."
              issues={myIssues}
              currentUserId={currentUserId}
              onSelectIssue={setSelectedIssueId}
              onToggleUpvote={handleToggleUpvote}
              onOpenReport={() => setActiveView('report')}
            />
          )}

          {activeView === 'map' && (
            <CampusMapView
              issues={issues}
              onSelectIssue={setSelectedIssueId}
              onReportAtBuilding={(bId, room) => {
                setPrefilledBuildingId(bId);
                setPrefilledRoom(room);
                setActiveView('report');
              }}
            />
          )}

          {activeView === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onMarkRead={handleMarkNotifRead}
              onMarkAllRead={handleMarkAllNotifsRead}
              onOpenIssue={setSelectedIssueId}
            />
          )}

          {activeView === 'admin-queue' && isAdmin && (
            <div className="space-y-6">
              {analytics.urgentOpenCount > 0 && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-sm text-rose-900">
                  <span className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    {analytics.urgentOpenCount} urgent campus issue{analytics.urgentOpenCount === 1 ? '' : 's'} require immediate dispatch.
                  </span>
                  <span className="text-xs font-mono tabular-nums text-rose-700 shrink-0">
                    4h SLA target
                  </span>
                </div>
              )}

              <IssueListView
                title="Admin Triage & Dispatch Queue"
                subtitle="Review all reported campus issues, assign technicians, update lifecycle statuses, and log resolution notes."
                issues={issues}
                currentUserId={currentUserId}
                isAdminView
                initialBuildingFilter={adminBuildingFilter}
                onClearBuildingFilter={() => setAdminBuildingFilter(undefined)}
                onSelectIssue={setSelectedIssueId}
                onToggleUpvote={handleToggleUpvote}
                onOpenReport={() => setActiveView('report')}
                onLoadSampleData={!previewMode ? handleLoadSampleDataToFirestore : undefined}
              />
            </div>
          )}

          {activeView === 'admin-analytics' && isAdmin && (
            <AdminAnalyticsView
              issues={issues}
              onFilterBuilding={(bId) => {
                setAdminBuildingFilter(bId);
                setActiveView('admin-queue');
              }}
            />
          )}

          {activeView === 'admin-access' && isAdmin && (
            <AdminAccessView
              currentUserEmail={firebaseUser?.email || ''}
              currentUserUid={currentUserId}
              previewMode={previewMode}
              adminInvites={adminInvites}
              registeredUsers={registeredUsers}
              issues={issues}
              onAddAdminEmail={handleAddAdminEmail}
              onRemoveAdminEmail={handleRemoveAdminEmail}
              onUpdateUserRole={handleUpdateUserRole}
            />
          )}
        </main>
      </div>

      {/* Issue Detail & Tracking Drawer */}
      <IssueDetailDrawer
        issue={selectedIssue}
        allIssues={issues}
        currentUserId={currentUserId}
        currentRole={isAdmin ? 'admin' : 'student'}
        isOpen={Boolean(selectedIssue)}
        onClose={() => setSelectedIssueId(null)}
        onToggleUpvote={handleToggleUpvote}
        onAddComment={handleAddComment}
        onAdminUpdate={handleAdminUpdate}
        onDeleteIssue={isAdmin ? handleDeleteIssue : undefined}
        onSelectIssue={(id) => setSelectedIssueId(id)}
      />

      {/* New User Walkthrough Tutorial */}
      <WalkthroughModal
        isOpen={showWalkthrough}
        isAdmin={isAdmin}
        onClose={closeTour}
        onNavigate={handleNavClick}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
