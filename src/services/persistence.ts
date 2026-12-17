import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { MatchOutcome } from '../game/elo';

export interface PlayerProfile {
  uid: string;
  displayName: string;
  elo: number;
  peakElo: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winStreak: number;
  bestWinStreak: number;
  avgAccuracy: number;
  latestIq: number;
  peakIq: number;
  iqTestsTaken: number;
}

export interface StoredMatchRecord {
  id: string;
  userId: string;
  mode: 'solo' | 'multiplayer' | 'local';
  opponentName: string;
  opponentElo: number;
  playerColor: 'w' | 'b';
  outcome: MatchOutcome;
  termination: string;
  eloBefore: number;
  eloAfter: number;
  eloDelta: number;
  accuracy: number;
  movesCount: number;
  brilliantMoves: number;
  blunders: number;
  createdAtMs: number;
}

export interface StoredIqTestResult {
  id: string;
  userId: string;
  iqScore: number;
  percentile: number;
  spatialScore: number;
  logicScore: number;
  memoryScore: number;
  speedScore: number;
  correctCount: number;
  totalQuestions: number;
  avgResponseSec: number;
  eloAtTest: number;
  createdAtMs: number;
}

const LOCAL_PROFILE_KEY = 'sc3d_guest_profile_v1';
const LOCAL_MATCHES_KEY = 'sc3d_guest_matches_v1';
const LOCAL_IQ_KEY = 'sc3d_guest_iq_v1';

export function createDefaultProfile(uid: string, displayName: string): PlayerProfile {
  return {
    uid,
    displayName: sanitizeStr(displayName, 48) || 'Chess Player',
    elo: 1200,
    peakElo: 1200,
    gamesPlayed: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    winStreak: 0,
    bestWinStreak: 0,
    avgAccuracy: 0,
    latestIq: 0,
    peakIq: 0,
    iqTestsTaken: 0,
  };
}

function sanitizeStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen) || 'Player';
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

// Guest localStorage helpers (used when player has not signed in with Google)
export function loadGuestData(): {
  profile: PlayerProfile;
  matches: StoredMatchRecord[];
  iqTests: StoredIqTestResult[];
} {
  try {
    const pRaw = localStorage.getItem(LOCAL_PROFILE_KEY);
    const mRaw = localStorage.getItem(LOCAL_MATCHES_KEY);
    const iRaw = localStorage.getItem(LOCAL_IQ_KEY);
    return {
      profile: pRaw ? (JSON.parse(pRaw) as PlayerProfile) : createDefaultProfile('guest', 'Guest Player'),
      matches: mRaw ? (JSON.parse(mRaw) as StoredMatchRecord[]) : [],
      iqTests: iRaw ? (JSON.parse(iRaw) as StoredIqTestResult[]) : [],
    };
  } catch {
    return {
      profile: createDefaultProfile('guest', 'Guest Player'),
      matches: [],
      iqTests: [],
    };
  }
}

export function saveGuestData(
  profile: PlayerProfile,
  matches: StoredMatchRecord[],
  iqTests: StoredIqTestResult[],
) {
  try {
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(profile));
    localStorage.setItem(LOCAL_MATCHES_KEY, JSON.stringify(matches.slice(0, 40)));
    localStorage.setItem(LOCAL_IQ_KEY, JSON.stringify(iqTests.slice(0, 40)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function ensureAndLoadCloudData(uid: string, fallbackName: string): Promise<{
  profile: PlayerProfile;
  matches: StoredMatchRecord[];
  iqTests: StoredIqTestResult[];
}> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let profile: PlayerProfile;
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const d = snap.data();
      profile = {
        uid,
        displayName: String(d.displayName || fallbackName || 'Player').slice(0, 48),
        elo: Number(d.elo ?? 1200),
        peakElo: Number(d.peakElo ?? 1200),
        gamesPlayed: Number(d.gamesPlayed ?? 0),
        wins: Number(d.wins ?? 0),
        losses: Number(d.losses ?? 0),
        draws: Number(d.draws ?? 0),
        winStreak: Number(d.winStreak ?? 0),
        bestWinStreak: Number(d.bestWinStreak ?? 0),
        avgAccuracy: Number(d.avgAccuracy ?? 0),
        latestIq: Number(d.latestIq ?? 0),
        peakIq: Number(d.peakIq ?? 0),
        iqTestsTaken: Number(d.iqTestsTaken ?? 0),
      };
    } else {
      profile = createDefaultProfile(uid, fallbackName);
      await setDoc(userRef, {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  let matches: StoredMatchRecord[] = [];
  try {
    const mq = query(
      collection(db, 'matches'),
      where('userId', '==', uid),
      limit(30),
    );
    const mSnap = await getDocs(mq);
    matches = mSnap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          userId: String(x.userId),
          mode: x.mode as 'solo' | 'multiplayer' | 'local',
          opponentName: String(x.opponentName),
          opponentElo: Number(x.opponentElo),
          playerColor: x.playerColor as 'w' | 'b',
          outcome: x.outcome as MatchOutcome,
          termination: String(x.termination),
          eloBefore: Number(x.eloBefore),
          eloAfter: Number(x.eloAfter),
          eloDelta: Number(x.eloDelta),
          accuracy: Number(x.accuracy),
          movesCount: Number(x.movesCount),
          brilliantMoves: Number(x.brilliantMoves),
          blunders: Number(x.blunders),
          createdAtMs: tsToMs(x.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'matches');
  }

  let iqTests: StoredIqTestResult[] = [];
  try {
    const iq = query(
      collection(db, 'iqTests'),
      where('userId', '==', uid),
      limit(30),
    );
    const iSnap = await getDocs(iq);
    iqTests = iSnap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          userId: String(x.userId),
          iqScore: Number(x.iqScore),
          percentile: Number(x.percentile),
          spatialScore: Number(x.spatialScore),
          logicScore: Number(x.logicScore),
          memoryScore: Number(x.memoryScore),
          speedScore: Number(x.speedScore),
          correctCount: Number(x.correctCount),
          totalQuestions: Number(x.totalQuestions),
          avgResponseSec: Number(x.avgResponseSec),
          eloAtTest: Number(x.eloAtTest),
          createdAtMs: tsToMs(x.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'iqTests');
  }

  return { profile, matches, iqTests };
}

export async function recordCloudMatch(
  uid: string,
  updatedProfile: PlayerProfile,
  matchInput: Omit<StoredMatchRecord, 'id' | 'userId' | 'createdAtMs'>,
): Promise<StoredMatchRecord> {
  const matchId = makeSafeId('m');
  const matchPath = `matches/${matchId}`;
  const cleanPayload = {
    userId: uid,
    mode: matchInput.mode,
    opponentName: sanitizeStr(matchInput.opponentName, 48),
    opponentElo: Math.max(400, Math.min(3200, Math.round(matchInput.opponentElo))),
    playerColor: matchInput.playerColor,
    outcome: matchInput.outcome,
    termination: sanitizeStr(matchInput.termination, 48),
    eloBefore: Math.max(400, Math.min(3200, Math.round(matchInput.eloBefore))),
    eloAfter: Math.max(400, Math.min(3200, Math.round(matchInput.eloAfter))),
    eloDelta: Math.max(-200, Math.min(200, Math.round(matchInput.eloDelta))),
    accuracy: Math.max(0, Math.min(100, Math.round(matchInput.accuracy))),
    movesCount: Math.max(0, Math.min(500, Math.round(matchInput.movesCount))),
    brilliantMoves: Math.max(0, Math.min(500, Math.round(matchInput.brilliantMoves))),
    blunders: Math.max(0, Math.min(500, Math.round(matchInput.blunders))),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'matches', matchId), cleanPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, matchPath);
  }

  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      elo: Math.max(400, Math.min(3200, Math.round(updatedProfile.elo))),
      peakElo: Math.max(400, Math.min(3200, Math.round(updatedProfile.peakElo))),
      gamesPlayed: Math.max(0, Math.round(updatedProfile.gamesPlayed)),
      wins: Math.max(0, Math.round(updatedProfile.wins)),
      losses: Math.max(0, Math.round(updatedProfile.losses)),
      draws: Math.max(0, Math.round(updatedProfile.draws)),
      winStreak: Math.max(0, Math.round(updatedProfile.winStreak)),
      bestWinStreak: Math.max(0, Math.round(updatedProfile.bestWinStreak)),
      avgAccuracy: Math.max(0, Math.min(100, Math.round(updatedProfile.avgAccuracy))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  return {
    ...matchInput,
    id: matchId,
    userId: uid,
    createdAtMs: Date.now(),
  };
}

export async function recordCloudIqTest(
  uid: string,
  updatedProfile: PlayerProfile,
  iqInput: Omit<StoredIqTestResult, 'id' | 'userId' | 'createdAtMs'>,
): Promise<StoredIqTestResult> {
  const testId = makeSafeId('iq');
  const testPath = `iqTests/${testId}`;
  const cleanPayload = {
    userId: uid,
    iqScore: Math.max(70, Math.min(160, Math.round(iqInput.iqScore))),
    percentile: Math.max(1, Math.min(99, Math.round(iqInput.percentile))),
    spatialScore: Math.max(0, Math.min(100, Math.round(iqInput.spatialScore))),
    logicScore: Math.max(0, Math.min(100, Math.round(iqInput.logicScore))),
    memoryScore: Math.max(0, Math.min(100, Math.round(iqInput.memoryScore))),
    speedScore: Math.max(0, Math.min(100, Math.round(iqInput.speedScore))),
    correctCount: Math.max(0, Math.min(20, Math.round(iqInput.correctCount))),
    totalQuestions: Math.max(1, Math.min(20, Math.round(iqInput.totalQuestions))),
    avgResponseSec: Math.max(0.5, Math.min(300, Math.round(iqInput.avgResponseSec * 10) / 10)),
    eloAtTest: Math.max(400, Math.min(3200, Math.round(iqInput.eloAtTest))),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'iqTests', testId), cleanPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, testPath);
  }

  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      latestIq: cleanPayload.iqScore,
      peakIq: Math.max(70, Math.min(160, Math.round(updatedProfile.peakIq))),
      iqTestsTaken: Math.max(1, Math.round(updatedProfile.iqTestsTaken)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  return {
    ...iqInput,
    id: testId,
    userId: uid,
    createdAtMs: Date.now(),
  };
}
