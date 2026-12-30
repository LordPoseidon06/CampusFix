# CampusFix Firestore Security Specification

## 1. Data Invariants
1. User profiles (`/users/{userId}`) contain PII (`email`, `studentId`) and are strictly readable only by the owner or a verified admin.
2. Standard users cannot self-assign `role: "admin"` or escalate their role on profile creation or update.
3. Campus issues (`/issues/{issueId}`) never store reporter email or phone numbers; `reporterUid` must match `request.auth.uid` on create and is immutable.
4. Non-admin users can only create issues starting in `status: "submitted"` and can only upvote/track existing issues via `affectedKeys().hasOnly(['upvotesCount', 'upvoterIds', 'updatedAt'])`.
5. Timeline events (`/issues/{issueId}/timeline/{eventId}`) require parent issue existence (`exists(...)`), are append-only, and cannot be altered or deleted by non-admins.
6. Notifications (`/notifications/{notificationId}`) are strictly readable and updatable (mark as read only) by their `recipientUid`.
7. Admin identity requires either membership in `/admins/{uid}` OR verified email matching the bootstrapped admin account (`request.auth.token.email_verified == true`).
8. All timestamps (`createdAt`, `updatedAt`) on writes must equal `request.time`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/issues`
2. Spoofed `reporterUid` creating an issue on behalf of another student
3. Self-assigned `role: "admin"` on `/users/{uid}` registration
4. Unverified admin email (`email_verified: false`) attempting admin status update
5. Shadow field injection (`isVerified: true`) on `/issues/{issueId}` update
6. Student attempting to change issue `status` directly to `"resolved"`
7. Non-owner reading another student's `/users/{otherUid}` profile (PII leak)
8. Non-owner reading another student's `/notifications/{notifId}`
9. Malformed 200-char document ID with slashes/spaces on `/issues/{badId}`
10. Oversized 150KB `photoDataUrl` string on `/issues/{issueId}`
11. Unbounded `upvoterIds` array (>50 elements) on `/issues/{issueId}`
12. Mutating an immutable `createdAt` or `reporterUid` field on `/issues/{issueId}` update
