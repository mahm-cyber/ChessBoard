# Security Specification — Sovereign Chess 3D

## 1. Data Invariants
1. **Owner-Isolated Profiles (`/users/{userId}`)**: A player profile document can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId`. Listing `/users` is strictly denied. No PII fields (`email`, `phone`, `address`) are stored.
2. **Global Consistency Invariant (`/matches/{matchId}`, `/iqTests/{testId}`)**: Neither a match record nor an IQ test record may be created unless the user's parent profile `/users/$(request.auth.uid)` exists.
3. **Immutable Historical Ledger**: Once created, `/matches/{matchId}` and `/iqTests/{testId}` documents are strictly append-only (updates and deletes denied) to prevent retroactive rating or IQ score tampering.
4. **Action-Scoped Profile Updates**: Updates to `/users/{userId}` must pass `isValidUserProfile(incoming())`, keep `uid` and `createdAt` immutable, stamp `updatedAt == request.time`, and restrict changed fields via `affectedKeys().hasOnly(...)` to one of three explicit actions (match stats, IQ stats, or displayName).
5. **Strict Volumetric & Type Boundaries**: Every string is size-bounded verbatim to `firebase-blueprint.json` (`uid`/`userId` <= 128 matching `^[a-zA-Z0-9_\-]+$`, `displayName`/`opponentName`/`termination` <= 48), and every numeric metric is range-clamped.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Profile Read**: Anonymous client attempts `get /users/alice`.
2. **Cross-User Profile Read (PII/Profile Blanket Test)**: Verified user `bob` attempts `get /users/alice`.
3. **User Collection Scraping**: Verified user `bob` attempts `list /users`.
4. **Unverified Email Write (Email Spoofing Test)**: Authenticated user with `email_verified: false` attempts `create /users/bob`.
5. **Identity Spoofing on Match Create**: User `bob` attempts `create /matches/m_1` with `{ "userId": "alice", ... }`.
6. **Shadow Field Injection (Shadow Update Test)**: User `alice` updates `/users/alice` injecting `{ "isAdmin": true, "elo": 1250, "updatedAt": SERVER_TIMESTAMP }`.
7. **Immutable Field Tampering**: User `alice` attempts to overwrite `createdAt` or `uid` during update of `/users/alice`.
8. **Value Poisoning on Whitelisted Key**: User `alice` updates `/users/alice` setting `{ "elo": 999999, "updatedAt": SERVER_TIMESTAMP }` or `{ "elo": "hacked" }`.
9. **ID Poisoning Attack**: User `alice` attempts `create /matches/bad$id..with..1500chars` failing `isValidId()`.
10. **Client Timestamp Forgery**: User `alice` creates `/iqTests/iq_1` with a past client timestamp instead of `request.time`.
11. **Orphaned Record Creation**: User `ghost` (without `/users/ghost` document) attempts `create /matches/m_2`.
12. **Unauthorized List Scraping (Query Trust Test)**: User `bob` attempts unscoped `list /matches` or `list /iqTests` without `where('userId', '==', 'bob')`, or attempts to mutate an existing `/matches/m_1`.
