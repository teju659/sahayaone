# SAHAYA ONE — Security Specification (Phase 0)

## 1. Data Invariants

1. **Identity Integrity**: Every user-created `SahayaCase`, `CaseContactPrivate`, `Contribution`, or `VolunteerSignup` MUST bind `reporterUid` / `donorUid` / `userUid` to `request.auth.uid`.
2. **No Self-Assigned Privilege**: Users creating their own `/users/{userId}` document MUST only specify `role: "community"`. Only verified admins can grant `"coordinator"` or `"admin"` roles in `/admins/{userId}` or `/users/{userId}`.
3. **PII Isolation**: Contact phone numbers and exact street addresses live exclusively in `/case_contacts/{caseId}` and are readable only by the original reporter or verified staff/admins.
4. **Master Gate & Audit Immutability**: `/cases/{caseId}/timeline/{eventId}` requires the parent `/cases/{caseId}` document to exist and forbids client-side edits or deletions after creation.
5. **Terminal State Locking**: Once a `SahayaCase` reaches `'RESOLVED'` or `'CANCELLED'`, or a `ReliefOrder` reaches `'DELIVERED'` or `'CANCELLED'`, non-admin users cannot mutate it.
6. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps on protected writes must equal `request.time`, and `createdAt` is immutable on updates.
7. **Authorised Operations Only**: Creating/modifying `warehouses`, `campaigns`, `volunteers`, and approving/dispatching `relief_orders` requires verified staff/admin status.
8. **No Blanket Reads**: Every `allow list` rule evaluates `resource.data` (e.g. `isPublicVisible == true` or `reporterUid == request.auth.uid` or `isStaff()`).

## 2. The "Dirty Dozen" Payloads

1. **Self-Role Escalation**: Community user creates `/users/uid1` with `role: "admin"` -> **PERMISSION_DENIED**.
2. **Ghost Field Injection**: Reporter creates `/cases/case1` with an extra shadow field `adminVerified: true` -> **PERMISSION_DENIED**.
3. **Spoofed Reporter UID**: Signed-in user A creates `/cases/case1` with `reporterUid: "userB"` -> **PERMISSION_DENIED**.
4. **Unverified Email Admin Spoof**: User with unverified email matching admin email attempts staff write -> **PERMISSION_DENIED** (`email_verified == true` required).
5. **PII Snooping**: Signed-in user B attempts `get` on `/case_contacts/caseA` -> **PERMISSION_DENIED**.
6. **Orphaned Timeline Event**: User writes `/cases/nonexistent/timeline/ev1` -> **PERMISSION_DENIED** (Master Gate `exists()` fails).
7. **Timeline Tampering**: User attempts `update` or `delete` on `/cases/case1/timeline/ev1` -> **PERMISSION_DENIED**.
8. **Path ID Poisoning**: User creates `/cases/invalid$id!withSpaces` -> **PERMISSION_DENIED** (`isValidId` fails).
9. **Client Timestamp Forgery**: User creates `/cases/case1` with backdated `createdAt` instead of `request.time` -> **PERMISSION_DENIED**.
10. **Terminal Case Mutation**: Reporter attempts to edit a `RESOLVED` case -> **PERMISSION_DENIED**.
11. **Unauthorised Relief Order Approval**: Community user attempts to create or approve `/relief_orders/order1` -> **PERMISSION_DENIED**.
12. **Blanket Private Case List**: Non-staff user attempts to list private unverified cases without matching `reporterUid` or `isPublicVisible == true` -> **PERMISSION_DENIED**.
