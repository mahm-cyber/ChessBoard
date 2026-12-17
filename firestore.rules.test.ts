/**
 * Phase 0 Security TDD Suite verifying all "Dirty Dozen" adversarial payloads
 * against Sovereign Chess 3D's Firestore Security Rules.
 *
 * Run against the Firebase Emulator Suite with @firebase/rules-unit-testing:
 *   npx firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated profile read',
    operation: 'get',
    path: 'users/alice',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user profile read (PII/Profile Blanket Test)',
    operation: 'get',
    path: 'users/alice',
    auth: { uid: 'bob', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'User collection list scraping',
    operation: 'list',
    path: 'users',
    auth: { uid: 'bob', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified email write (Email Spoofing Test)',
    operation: 'create',
    path: 'users/bob',
    auth: { uid: 'bob', email_verified: false },
    payload: { uid: 'bob', displayName: 'Bob', elo: 1200 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity spoofing on match create',
    operation: 'create',
    path: 'matches/m_spoof_1',
    auth: { uid: 'bob', email_verified: true },
    payload: { userId: 'alice', mode: 'solo', opponentName: 'Bot', opponentElo: 1200 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow field injection on profile update',
    operation: 'update',
    path: 'users/alice',
    auth: { uid: 'alice', email_verified: true },
    payload: { isAdmin: true, elo: 1250 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable createdAt tampering on profile update',
    operation: 'update',
    path: 'users/alice',
    auth: { uid: 'alice', email_verified: true },
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Value poisoning on whitelisted elo key',
    operation: 'update',
    path: 'users/alice',
    auth: { uid: 'alice', email_verified: true },
    payload: { elo: 999999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Document ID poisoning with invalid characters',
    operation: 'create',
    path: 'matches/invalid$id!poisoning',
    auth: { uid: 'alice', email_verified: true },
    payload: { userId: 'alice' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client timestamp forgery on IQ test creation',
    operation: 'create',
    path: 'iqTests/iq_forged_1',
    auth: { uid: 'alice', email_verified: true },
    payload: { userId: 'alice', iqScore: 140, createdAt: 1700000000000 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Orphaned match creation without existing user profile',
    operation: 'create',
    path: 'matches/m_orphan_1',
    auth: { uid: 'ghost_no_profile', email_verified: true },
    payload: { userId: 'ghost_no_profile', mode: 'solo' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Retroactive mutation of immutable match ledger',
    operation: 'update',
    path: 'matches/m_1',
    auth: { uid: 'alice', email_verified: true },
    payload: { outcome: 'win', eloDelta: 100 },
    expected: 'PERMISSION_DENIED',
  },
];
