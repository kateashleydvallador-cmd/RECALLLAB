# RecallLab Security Specification (Phase 0)

## Data Invariants
1. Unauthenticated or unverified-email users (`request.auth.token.email_verified != true`) cannot read or write any user profile or private PII documents.
2. Each student may only access `/users/{userId}` and `/users/{userId}/private/account` where `userId == request.auth.uid`.
3. Collection listing (`allow list`) is denied on all user collections to prevent enumeration and scraping.
4. Client writes cannot self-escalate `role` to `researcher` or `admin` (`role == 'student'` on create, immutable on update).
5. Client writes cannot spoof another email (`data.email == request.auth.token.email`) or forge `createdAt`/`updatedAt` (`== request.time`).
6. Child document `/users/{userId}/private/account` requires a valid parent `/users/{userId}` document belonging to `request.auth.uid`.

## Adversarial Test Payloads ("Dirty Dozen")
1. Unauthenticated read on `/users/uid_1` -> PERMISSION_DENIED
2. Unverified email write (`email_verified: false`) on `/users/uid_1` -> PERMISSION_DENIED
3. Cross-user read (`auth.uid = uid_2` reading `/users/uid_1`) -> PERMISSION_DENIED
4. Collection list query on `/users` -> PERMISSION_DENIED
5. Shadow field injection (`{ uid, name, section, role: 'student', isAdmin: true, ... }`) -> PERMISSION_DENIED
6. Self-assigned privilege escalation (`role: 'researcher'` on create) -> PERMISSION_DENIED
7. Role mutation on update (`affectedKeys` includes `role`) -> PERMISSION_DENIED
8. Oversized name (`name.length = 500`) -> PERMISSION_DENIED
9. Invalid document ID (`userId = "bad/id..poison"`) -> PERMISSION_DENIED
10. Spoofed timestamp (`createdAt != request.time`) -> PERMISSION_DENIED
11. Email spoofing in `/users/uid_1/private/account` (`email != auth.token.email`) -> PERMISSION_DENIED
12. Orphaned private document write without parent `/users/uid_1` -> PERMISSION_DENIED
