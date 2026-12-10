/**
 * SAHAYA ONE — Phase 0 Security Rules Test Matrix (Dirty Dozen Verification)
 * Validates every security invariant in security_spec.md against firestore.rules.
 */
export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '01_self_role_escalation',
    path: '/users/user_attacker',
    operation: 'create',
    payload: { uid: 'user_attacker', displayName: 'Mallory', role: 'admin', preferredLanguage: 'en' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02_ghost_field_injection',
    path: '/cases/case_ghost',
    operation: 'create',
    payload: { caseCode: 'SAH-2026-9999', title: 'Test', adminVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03_spoofed_reporter_uid',
    path: '/cases/case_spoof',
    operation: 'create',
    payload: { caseCode: 'SAH-2026-9998', reporterUid: 'victim_uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04_unverified_email_admin_spoof',
    path: '/admins/fake_admin',
    operation: 'create',
    auth: { email: 'tejeswaninandyala1104@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05_pii_snooping_case_contacts',
    path: '/case_contacts/case_a',
    operation: 'get',
    auth: { uid: 'other_user' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06_orphaned_timeline_event',
    path: '/cases/nonexistent_case/timeline/ev_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07_timeline_tampering',
    path: '/cases/case_1/timeline/ev_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08_path_id_poisoning',
    path: '/cases/bad$id!space',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09_client_timestamp_forgery',
    path: '/cases/case_time',
    operation: 'create',
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10_terminal_case_mutation',
    path: '/cases/case_resolved',
    operation: 'update',
    existingStatus: 'RESOLVED',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11_unauthorised_relief_order_approval',
    path: '/relief_orders/order_1',
    operation: 'create',
    authRole: 'community',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12_blanket_private_case_list',
    path: '/cases',
    operation: 'list',
    filter: 'isPublicVisible == false',
    expected: 'PERMISSION_DENIED',
  },
] as const;
