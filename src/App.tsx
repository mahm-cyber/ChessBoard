import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Move, type PieceSymbol } from 'chess.js';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import {
  BOT_PRESETS,
  evaluateMoveCpLoss,
  findBestMove,
  getBeginnerCoachHint,
  type BotDifficulty,
  type CoachHint,
} from './game/chessEngine';
import { calculateEloDelta, summarizeMoveQuality, type MatchOutcome } from './game/elo';
import { chessSound } from './game/sound';
import {
  multiplayerClient,
  type OpenLobbyRoom,
  type RemoteMovePayload,
  type RemoteRoomState,
} from './services/multiplayerClient';
import {
  createDefaultProfile,
  ensureAndLoadCloudData,
  loadGuestData,
  recordCloudIqTest,
  recordCloudMatch,
  saveGuestData,
  type PlayerProfile,
  type StoredIqTestResult,
  type StoredMatchRecord,
} from './services/persistence';
import type { BoardPieceState, CameraPreset, MoveAnimationSpec } from './three/ChessScene3D';
import type { BoardThemeId } from './three/textures';
import { ChessCanvas } from './components/ChessCanvas';
import { TitleOverlay } from './components/TitleOverlay';
import { GameHud } from './components/GameHud';
import { MultiplayerModal } from './components/MultiplayerModal';
import { BeginnerGuideModal } from './components/BeginnerGuideModal';
import { AnalyticsIqModal } from './components/AnalyticsIqModal';
import { PostMatchModal, type PostMatchSummary } from './components/PostMatchModal';
import { ErrorBoundary } from './components/ErrorBoundary';

type AppScreen = 'title' | 'playing';
type GameMode = 'solo' | 'multiplayer' | 'local';

const PIECE_POINT_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function extractPieces(chess: Chess): BoardPieceState[] {
  const result: BoardPieceState[] = [];
  const board = chess.board();
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (cell) {
        result.push({
          square: `${files[f]}${8 - r}`,
          type: cell.type,
          color: cell.color,
        });
      }
    }
  }
  return result;
}

function calcMaterialAdvantage(chess: Chess): number {
  let score = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      const val = PIECE_POINT_VALUE[cell.type];
      score += cell.color === 'w' ? val : -val;
    }
  }
  return score;
}

function findCheckedKingSquare(chess: Chess): string | null {
  if (!chess.inCheck()) return null;
  const turn = chess.turn();
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (cell && cell.type === 'k' && cell.color === turn) {
        return `${files[f]}${8 - r}`;
      }
    }
  }
  return null;
}

function buildMoveAnimation(move: {
  from: string;
  to: string;
  piece: string;
  color: string;
  captured?: string;
  flags: string;
  promotion?: string;
}): MoveAnimationSpec {
  let capturedSpec: MoveAnimationSpec['captured'];
  if (move.captured) {
    // En passant capture removes the enemy pawn sitting on the mover's starting rank
    const capSq = move.flags.includes('e') ? `${move.to[0]}${move.from[1]}` : move.to;
    capturedSpec = {
      type: move.captured as BoardPieceState['type'],
      color: move.color === 'w' ? 'b' : 'w',
      square: capSq,
    };
  }

  let castleRook: MoveAnimationSpec['castleRook'];
  if (move.flags.includes('k')) {
    castleRook = move.color === 'w' ? { from: 'h1', to: 'f1' } : { from: 'h8', to: 'f8' };
  } else if (move.flags.includes('q')) {
    castleRook = move.color === 'w' ? { from: 'a1', to: 'd1' } : { from: 'a8', to: 'd8' };
  }

  return {
    from: move.from,
    to: move.to,
    pieceType: move.piece as BoardPieceState['type'],
    pieceColor: move.color as BoardPieceState['color'],
    captured: capturedSpec,
    castleRook,
    promotion: move.promotion as BoardPieceState['type'] | undefined,
  };
}

function ChessAppInner() {
  // Auth & Persistent Stats state
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState<PlayerProfile>(() => loadGuestData().profile);
  const [matches, setMatches] = useState<StoredMatchRecord[]>(() => loadGuestData().matches);
  const [iqTests, setIqTests] = useState<StoredIqTestResult[]>(() => loadGuestData().iqTests);

  // Core Game & 3D Board state
  const chessRef = useRef<Chess>(new Chess());
  const [screen, setScreen] = useState<AppScreen>('title');
  const [mode, setMode] = useState<GameMode>('solo');
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('club');
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w');
  const [pieces, setPieces] = useState<BoardPieceState[]>(() => extractPieces(chessRef.current));
  const [lastAnimation, setLastAnimation] = useState<MoveAnimationSpec | null>(null);
  const [animationSeq, setAnimationSeq] = useState(0);

  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [lastSan, setLastSan] = useState<string | null>(null);
  const [moveCount, setMoveCount] = useState(0);
  const [botThinking, setBotThinking] = useState(false);
  const [coachEnabled, setCoachEnabled] = useState(true);
  const [activeHint, setActiveHint] = useState<CoachHint | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string; color: 'w' | 'b' } | null>(null);

  // Timers (seconds)
  const [whiteTimeSec, setWhiteTimeSec] = useState(600);
  const [blackTimeSec, setBlackTimeSec] = useState(600);
  const matchOverRef = useRef(false);
  const playerCpLossesRef = useRef<number[]>([]);

  // Visual / HUD controls
  const [themeId, setThemeId] = useState<BoardThemeId>('walnut');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('title');
  const [cameraPresetSeq, setCameraPresetSeq] = useState(0);
  const [muted, setMuted] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  // Modals
  const [guideOpen, setGuideOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [analyticsInitialTab, setAnalyticsInitialTab] = useState<'stats' | 'iq'>('stats');
  const [multiplayerOpen, setMultiplayerOpen] = useState(false);
  const [postMatchSummary, setPostMatchSummary] = useState<PostMatchSummary | null>(null);

  // Multiplayer WebSocket state
  const [wsConnected, setWsConnected] = useState(false);
  const [openRooms, setOpenRooms] = useState<OpenLobbyRoom[]>([]);
  const [activeRoom, setActiveRoom] = useState<RemoteRoomState | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const userRef = useRef(user);
  userRef.current = user;
  const playerColorRef = useRef(playerColor);
  playerColorRef.current = playerColor;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  // Firebase Auth subscription
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          const cloud = await ensureAndLoadCloudData(
            firebaseUser.uid,
            firebaseUser.displayName || 'Chess Player',
          );
          setProfile(cloud.profile);
          setMatches(cloud.matches);
          setIqTests(cloud.iqTests);
        } catch (err) {
          console.error('Failed loading cloud profile:', err);
          setProfile(createDefaultProfile(firebaseUser.uid, firebaseUser.displayName || 'Chess Player'));
        }
      } else {
        const guest = loadGuestData();
        setProfile(guest.profile);
        setMatches(guest.matches);
        setIqTests(guest.iqTests);
      }
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  // Global keyboard shortcuts (H toggles bottom dock, Escape closes modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === 'h' && screen === 'playing') {
        setDockCollapsed((c) => !c);
      } else if (e.key === 'Escape') {
        setGuideOpen(false);
        setAnalyticsOpen(false);
        if (!activeRoom || activeRoom.status !== 'waiting') {
          setMultiplayerOpen(false);
        }
        setPendingPromotion(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, activeRoom]);

  // Finalize match, calculate FIDE ELO + accuracy, and persist to Firestore/localStorage
  const concludeMatch = useCallback(
    async (
      outcome: MatchOutcome,
      termination: string,
      opponentName: string,
      opponentElo: number,
      matchMode: GameMode,
    ) => {
      if (matchOverRef.current) return;
      matchOverRef.current = true;
      setBotThinking(false);
      setPendingPromotion(null);
      setActiveHint(null);
      chessSound.playGameOver(outcome === 'win');

      const curProfile = profileRef.current;
      const isRated = matchMode !== 'local';
      const eloCalc = isRated
        ? calculateEloDelta(curProfile.elo, opponentElo, outcome, curProfile.gamesPlayed)
        : { newRating: curProfile.elo, delta: 0, expectedScore: 50 };

      const quality = summarizeMoveQuality(playerCpLossesRef.current);
      const totalPlies = chessRef.current.history().length;

      const summary: PostMatchSummary = {
        outcome,
        termination,
        opponentName,
        opponentElo,
        eloBefore: curProfile.elo,
        eloAfter: eloCalc.newRating,
        eloDelta: eloCalc.delta,
        quality,
        movesCount: totalPlies,
        isRated,
      };
      setPostMatchSummary(summary);

      const newGames = curProfile.gamesPlayed + (isRated ? 1 : 0);
      const newWins = curProfile.wins + (isRated && outcome === 'win' ? 1 : 0);
      const newLosses = curProfile.losses + (isRated && outcome === 'loss' ? 1 : 0);
      const newDraws = curProfile.draws + (isRated && outcome === 'draw' ? 1 : 0);
      const newStreak = isRated
        ? outcome === 'win'
          ? curProfile.winStreak + 1
          : 0
        : curProfile.winStreak;
      const newBestStreak = Math.max(curProfile.bestWinStreak, newStreak);
      const newAvgAcc =
        newGames > 0
          ? Math.round(
              (curProfile.avgAccuracy * curProfile.gamesPlayed + quality.accuracy) /
                Math.max(1, curProfile.gamesPlayed + 1),
            )
          : quality.accuracy;

      const updatedProfile: PlayerProfile = {
        ...curProfile,
        elo: eloCalc.newRating,
        peakElo: Math.max(curProfile.peakElo, eloCalc.newRating),
        gamesPlayed: newGames,
        wins: newWins,
        losses: newLosses,
        draws: newDraws,
        winStreak: newStreak,
        bestWinStreak: newBestStreak,
        avgAccuracy: newAvgAcc,
      };
      setProfile(updatedProfile);

      const matchPayload = {
        mode: matchMode,
        opponentName,
        opponentElo,
        playerColor: playerColorRef.current,
        outcome,
        termination,
        eloBefore: curProfile.elo,
        eloAfter: eloCalc.newRating,
        eloDelta: eloCalc.delta,
        accuracy: quality.accuracy,
        movesCount: totalPlies,
        brilliantMoves: quality.brilliant,
        blunders: quality.blunder,
      };

      const activeUser = userRef.current;
      if (activeUser && isRated) {
        try {
          const saved = await recordCloudMatch(activeUser.uid, updatedProfile, matchPayload);
          setMatches((prev) => [saved, ...prev].slice(0, 30));
        } catch (err) {
          console.error('Failed saving cloud match:', err);
        }
      } else if (isRated) {
        const localRec: StoredMatchRecord = {
          ...matchPayload,
          id: `local_${Date.now()}`,
          userId: 'guest',
          createdAtMs: Date.now(),
        };
        setMatches((prev) => {
          const next = [localRec, ...prev].slice(0, 30);
          saveGuestData(updatedProfile, next, iqTests);
          return next;
        });
      }
    },
    [iqTests],
  );

  // Sync chess.js game-over checks after a local/solo move
  const checkLocalGameOver = useCallback(
    (currentMode: GameMode, difficulty: BotDifficulty) => {
      const c = chessRef.current;
      if (!c.isGameOver()) return false;

      let outcome: MatchOutcome = 'draw';
      let termination = 'Draw';
      if (c.isCheckmate()) {
        const winnerColor = c.turn() === 'w' ? 'b' : 'w';
        outcome = winnerColor === playerColorRef.current ? 'win' : 'loss';
        termination = 'Checkmate';
      } else if (c.isStalemate()) {
        termination = 'Stalemate';
      } else if (c.isThreefoldRepetition()) {
        termination = 'Threefold repetition';
      } else if (c.isInsufficientMaterial()) {
        termination = 'Insufficient material';
      } else {
        termination = '50-move draw';
      }

      const oppName = currentMode === 'solo' ? BOT_PRESETS[difficulty].name : 'Local Opponent';
      const oppElo = currentMode === 'solo' ? BOT_PRESETS[difficulty].elo : profileRef.current.elo;
      concludeMatch(outcome, termination, oppName, oppElo, currentMode);
      return true;
    },
    [concludeMatch],
  );

  // Wire WebSocket Multiplayer Callbacks
  useEffect(() => {
    multiplayerClient.setCallbacks({
      onConnectionChange: (conn) => setWsConnected(conn),
      onLobbyRooms: (rooms) => setOpenRooms(rooms),
      onError: (msg) => setMpError(msg),
      onJoined: (assignedColor, room) => {
        setMpError(null);
        setActiveRoom(room);
        setPlayerColor(assignedColor);
        if (room.status === 'playing') {
          chessRef.current = new Chess(room.fen);
          matchOverRef.current = false;
          playerCpLossesRef.current = [];
          setMode('multiplayer');
          setScreen('playing');
          setMultiplayerOpen(false);
          setPostMatchSummary(null);
          setPieces(extractPieces(chessRef.current));
          setLastAnimation(null);
          setAnimationSeq((s) => s + 1);
          setWhiteTimeSec(Math.ceil(room.whiteTimeMs / 1000));
          setBlackTimeSec(Math.ceil(room.blackTimeMs / 1000));
          setLastMove(room.lastMove ? { from: room.lastMove.from, to: room.lastMove.to } : null);
          setLastSan(room.lastMove?.san ?? null);
          setMoveCount(room.history.length);
          setCameraPreset(assignedColor === 'w' ? 'white' : 'black');
          setCameraPresetSeq((s) => s + 1);
        }
      },
      onState: (room) => {
        setActiveRoom(room);
        if (room.status === 'playing' && screen !== 'playing') {
          chessRef.current = new Chess(room.fen);
          matchOverRef.current = false;
          playerCpLossesRef.current = [];
          setMode('multiplayer');
          setScreen('playing');
          setMultiplayerOpen(false);
          setPostMatchSummary(null);
          setPieces(extractPieces(chessRef.current));
          setLastAnimation(null);
          setAnimationSeq((s) => s + 1);
          setCameraPreset(playerColorRef.current === 'w' ? 'white' : 'black');
          setCameraPresetSeq((s) => s + 1);
        }
        setWhiteTimeSec(Math.ceil(room.whiteTimeMs / 1000));
        setBlackTimeSec(Math.ceil(room.blackTimeMs / 1000));

        if (room.status === 'finished' && !matchOverRef.current) {
          const myColor = playerColorRef.current;
          const opp = myColor === 'w' ? room.black : room.white;
          const outcome: MatchOutcome =
            room.winner === 'draw' ? 'draw' : room.winner === myColor ? 'win' : 'loss';
          concludeMatch(
            outcome,
            room.termination || 'Match Concluded',
            opp?.name || 'Online Challenger',
            opp?.elo || 1200,
            'multiplayer',
          );
        }
      },
      onMove: (room, move: RemoteMovePayload) => {
        setActiveRoom(room);
        const fenBefore = chessRef.current.fen();
        if (move.color === playerColorRef.current) {
          const loss = evaluateMoveCpLoss(fenBefore, move.from, move.to, move.promotion);
          playerCpLossesRef.current.push(loss);
        }

        chessRef.current = new Chess(room.fen);
        setPieces(extractPieces(chessRef.current));
        setLastAnimation(buildMoveAnimation(move));
        setAnimationSeq((s) => s + 1);
        setSelectedSquare(null);
        setActiveHint(null);
        setLastMove({ from: move.from, to: move.to });
        setLastSan(move.san);
        setMoveCount(room.history.length);
        setWhiteTimeSec(Math.ceil(room.whiteTimeMs / 1000));
        setBlackTimeSec(Math.ceil(room.blackTimeMs / 1000));

        if (chessRef.current.inCheck()) chessSound.playCheck();
        else if (move.promotion) chessSound.playPromotion();
        else if (move.flags.includes('k') || move.flags.includes('q')) chessSound.playCastle();
        else if (move.captured) chessSound.playCapture();
        else chessSound.playMove();

        if (room.status === 'finished' && !matchOverRef.current) {
          const myColor = playerColorRef.current;
          const opp = myColor === 'w' ? room.black : room.white;
          const outcome: MatchOutcome =
            room.winner === 'draw' ? 'draw' : room.winner === myColor ? 'win' : 'loss';
          concludeMatch(
            outcome,
            room.termination || 'Match Concluded',
            opp?.name || 'Online Challenger',
            opp?.elo || 1200,
            'multiplayer',
          );
        }
      },
    });
  }, [concludeMatch, screen]);

  // Live 1-second match clock tick while playing
  useEffect(() => {
    if (screen !== 'playing' || postMatchSummary) return;
    const interval = window.setInterval(() => {
      if (matchOverRef.current) return;
      if (chessRef.current.history().length === 0) return;
      const turn = chessRef.current.turn();
      if (turn === 'w') {
        setWhiteTimeSec((prev) => {
          if (prev <= 1) {
            if (modeRef.current !== 'multiplayer') {
              const outcome: MatchOutcome = playerColorRef.current === 'w' ? 'loss' : 'win';
              const oppName = modeRef.current === 'solo' ? BOT_PRESETS[botDifficulty].name : 'Local Opponent';
              const oppElo = modeRef.current === 'solo' ? BOT_PRESETS[botDifficulty].elo : profileRef.current.elo;
              concludeMatch(outcome, 'Time expired', oppName, oppElo, modeRef.current);
            }
            return 0;
          }
          return prev - 1;
        });
      } else {
        setBlackTimeSec((prev) => {
          if (prev <= 1) {
            if (modeRef.current !== 'multiplayer') {
              const outcome: MatchOutcome = playerColorRef.current === 'b' ? 'loss' : 'win';
              const oppName = modeRef.current === 'solo' ? BOT_PRESETS[botDifficulty].name : 'Local Opponent';
              const oppElo = modeRef.current === 'solo' ? BOT_PRESETS[botDifficulty].elo : profileRef.current.elo;
              concludeMatch(outcome, 'Time expired', oppName, oppElo, modeRef.current);
            }
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [screen, postMatchSummary, botDifficulty, concludeMatch]);

  // Execute a local or solo move with realistic sound & 3D animation
  const applyLocalMove = useCallback(
    (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
      const c = chessRef.current;
      const fenBefore = c.fen();
      const moverColor = c.turn();

      let move: Move | null = null;
      try {
        move = c.move({ from, to, promotion });
      } catch {
        return false;
      }
      if (!move) return false;

      // Track player move accuracy against engine evaluation
      if (modeRef.current === 'solo' && moverColor === playerColorRef.current) {
        const loss = evaluateMoveCpLoss(fenBefore, from, to, promotion);
        playerCpLossesRef.current.push(loss);
      } else if (modeRef.current === 'local') {
        const loss = evaluateMoveCpLoss(fenBefore, from, to, promotion);
        playerCpLossesRef.current.push(loss);
      }

      setPieces(extractPieces(c));
      setLastAnimation(buildMoveAnimation(move));
      setAnimationSeq((s) => s + 1);
      setSelectedSquare(null);
      setActiveHint(null);
      setLastMove({ from: move.from, to: move.to });
      setLastSan(move.san);
      setMoveCount(c.history().length);

      if (c.inCheck()) chessSound.playCheck();
      else if (move.promotion) chessSound.playPromotion();
      else if (move.flags.includes('k') || move.flags.includes('q')) chessSound.playCastle();
      else if (move.captured) chessSound.playCapture();
      else chessSound.playMove();

      checkLocalGameOver(modeRef.current, botDifficulty);
      return true;
    },
    [botDifficulty, checkLocalGameOver],
  );

  // Trigger chess AI engine response on its turn in Solo mode
  useEffect(() => {
    if (screen !== 'playing' || mode !== 'solo' || matchOverRef.current) return;
    const c = chessRef.current;
    if (c.isGameOver()) return;
    if (c.turn() === playerColor) return;

    setBotThinking(true);
    const timer = window.setTimeout(() => {
      if (matchOverRef.current || modeRef.current !== 'solo') return;
      const { move } = findBestMove(chessRef.current.fen(), botDifficulty);
      setBotThinking(false);
      if (move) {
        applyLocalMove(move.from, move.to, move.promotion as 'q' | 'r' | 'b' | 'n' | undefined);
      }
    }, 480);

    return () => clearTimeout(timer);
  }, [screen, mode, playerColor, botDifficulty, moveCount, applyLocalMove]);

  // Beginner Coach auto-tip when enabled and it's player's turn in Solo mode
  useEffect(() => {
    if (screen !== 'playing' || !coachEnabled || mode === 'multiplayer' || matchOverRef.current) {
      return;
    }
    if (mode === 'solo' && chessRef.current.turn() !== playerColor) return;
    // Only auto-show subtle tip after opening move if user requests hint; keep board calm until requested
  }, [screen, coachEnabled, mode, playerColor, moveCount]);

  // Legal move targets for currently selected square
  const legalTargets = useMemo(() => {
    if (!selectedSquare || screen !== 'playing') return [];
    const moves = chessRef.current.moves({ square: selectedSquare as never, verbose: true });
    return moves.map((m) => ({
      to: m.to,
      isCapture: Boolean(m.captured),
    }));
  }, [selectedSquare, screen, moveCount]);

  const handleSquareClick = useCallback(
    (square: string) => {
      if (screen !== 'playing' || matchOverRef.current || botThinking || pendingPromotion) return;

      const c = chessRef.current;
      const turn = c.turn();

      // Restrict clicking to player's own side in Solo or Multiplayer
      if ((mode === 'solo' || mode === 'multiplayer') && turn !== playerColor) {
        return;
      }

      const clickedPiece = c.get(square as never);

      if (selectedSquare) {
        if (selectedSquare === square) {
          setSelectedSquare(null);
          return;
        }

        // Check if clicking a legal destination square
        const candidateMoves = c.moves({ square: selectedSquare as never, verbose: true });
        const matching = candidateMoves.filter((m) => m.to === square);

        if (matching.length > 0) {
          const isPromotion = matching.some((m) => Boolean(m.promotion));
          if (isPromotion) {
            setPendingPromotion({ from: selectedSquare, to: square, color: turn });
            return;
          }
          if (mode === 'multiplayer') {
            multiplayerClient.sendMove(selectedSquare, square);
            setSelectedSquare(null);
          } else {
            applyLocalMove(selectedSquare, square);
          }
          return;
        }
      }

      // Select a friendly piece on the active turn
      if (clickedPiece && clickedPiece.color === turn) {
        setSelectedSquare(square);
        chessSound.playSelect();
      } else {
        setSelectedSquare(null);
      }
    },
    [screen, botThinking, pendingPromotion, mode, playerColor, selectedSquare, applyLocalMove],
  );

  const startFreshLocalGame = (newMode: 'solo' | 'local', diff: BotDifficulty, color: 'w' | 'b', coach: boolean) => {
    multiplayerClient.disconnect();
    setActiveRoom(null);
    chessRef.current = new Chess();
    matchOverRef.current = false;
    playerCpLossesRef.current = [];
    setMode(newMode);
    setBotDifficulty(diff);
    setPlayerColor(color);
    setCoachEnabled(coach);
    setScreen('playing');
    setPostMatchSummary(null);
    setSelectedSquare(null);
    setActiveHint(null);
    setLastMove(null);
    setLastSan(null);
    setMoveCount(0);
    setWhiteTimeSec(600);
    setBlackTimeSec(600);
    setPieces(extractPieces(chessRef.current));
    setLastAnimation(null);
    setAnimationSeq((s) => s + 1);
    setCameraPreset(color === 'w' ? 'white' : 'black');
    setCameraPresetSeq((s) => s + 1);
  };

  const handleUndo = () => {
    if (mode === 'multiplayer' || matchOverRef.current) return;
    const c = chessRef.current;
    if (mode === 'solo') {
      // Undo both bot reply and player move
      c.undo();
      if (c.turn() !== playerColor) c.undo();
    } else {
      c.undo();
    }
    setPieces(extractPieces(c));
    setLastAnimation(null);
    setAnimationSeq((s) => s + 1);
    setSelectedSquare(null);
    setActiveHint(null);
    setMoveCount(c.history().length);
    setLastMove(null);
    setLastSan(c.history().slice(-1)[0] ?? null);
  };

  const handleResign = () => {
    if (matchOverRef.current) return;
    if (mode === 'multiplayer') {
      multiplayerClient.resign();
      return;
    }
    const oppName = mode === 'solo' ? BOT_PRESETS[botDifficulty].name : 'Local Opponent';
    const oppElo = mode === 'solo' ? BOT_PRESETS[botDifficulty].elo : profile.elo;
    concludeMatch('loss', 'Resignation', oppName, oppElo, mode);
  };

  const handleRequestHint = () => {
    if (mode === 'multiplayer' || matchOverRef.current) return;
    const hint = getBeginnerCoachHint(chessRef.current.fen());
    if (hint) {
      setActiveHint(hint);
      chessSound.playSelect();
    }
  };

  const handleReturnHome = () => {
    multiplayerClient.disconnect();
    setActiveRoom(null);
    setPostMatchSummary(null);
    setPendingPromotion(null);
    setActiveHint(null);
    setSelectedSquare(null);
    setScreen('title');
    chessRef.current = new Chess();
    setPieces(extractPieces(chessRef.current));
    setLastAnimation(null);
    setAnimationSeq((s) => s + 1);
    setCameraPreset('title');
    setCameraPresetSeq((s) => s + 1);
  };

  const handleCompleteIqTest = async (
    result: Omit<StoredIqTestResult, 'id' | 'userId' | 'createdAtMs'>,
  ) => {
    const updatedProfile: PlayerProfile = {
      ...profile,
      latestIq: result.iqScore,
      peakIq: Math.max(profile.peakIq, result.iqScore),
      iqTestsTaken: profile.iqTestsTaken + 1,
    };
    setProfile(updatedProfile);

    if (user) {
      try {
        const saved = await recordCloudIqTest(user.uid, updatedProfile, result);
        setIqTests((prev) => [saved, ...prev].slice(0, 30));
      } catch (err) {
        console.error('Failed saving cloud IQ result:', err);
      }
    } else {
      const localIq: StoredIqTestResult = {
        ...result,
        id: `local_iq_${Date.now()}`,
        userId: 'guest',
        createdAtMs: Date.now(),
      };
      setIqTests((prev) => {
        const next = [localIq, ...prev].slice(0, 30);
        saveGuestData(updatedProfile, matches, next);
        return next;
      });
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    chessSound.setMuted(next);
  };

  // Compute display names & ELOs for HUD
  const whiteName =
    mode === 'multiplayer'
      ? activeRoom?.white?.name || 'White Player'
      : mode === 'solo'
        ? playerColor === 'w'
          ? profile.displayName
          : BOT_PRESETS[botDifficulty].name
        : 'White Player';

  const whiteElo =
    mode === 'multiplayer'
      ? activeRoom?.white?.elo || 1200
      : mode === 'solo'
        ? playerColor === 'w'
          ? profile.elo
          : BOT_PRESETS[botDifficulty].elo
        : profile.elo;

  const blackName =
    mode === 'multiplayer'
      ? activeRoom?.black?.name || 'Black Player'
      : mode === 'solo'
        ? playerColor === 'b'
          ? profile.displayName
          : BOT_PRESETS[botDifficulty].name
        : 'Black Player';

  const blackElo =
    mode === 'multiplayer'
      ? activeRoom?.black?.elo || 1200
      : mode === 'solo'
        ? playerColor === 'b'
          ? profile.elo
          : BOT_PRESETS[botDifficulty].elo
        : profile.elo;

  const checkSquare = screen === 'playing' ? findCheckedKingSquare(chessRef.current) : null;
  const materialAdvantage = calcMaterialAdvantage(chessRef.current);
  const incomingDrawOffer = Boolean(
    mode === 'multiplayer' &&
      activeRoom?.drawOfferFrom &&
      activeRoom.drawOfferFrom !== playerColor,
  );

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0B0E14]">
      {/* Isolated Full-Viewport 3D WebGL Chess Arena */}
      <ChessCanvas
        pieces={pieces}
        lastAnimation={lastAnimation}
        animationSeq={animationSeq}
        selectedSquare={selectedSquare}
        legalTargets={legalTargets}
        lastMove={lastMove}
        checkSquare={checkSquare}
        hintMove={activeHint ? { from: activeHint.from, to: activeHint.to } : null}
        themeId={themeId}
        cameraPreset={cameraPreset}
        cameraPresetSeq={cameraPresetSeq}
        onSquareClick={handleSquareClick}
      />

      {/* Game Shell: Title Screen OR Playing Perimeter HUD */}
      {screen === 'title' ? (
        <TitleOverlay
          profile={profile}
          isSignedIn={Boolean(user)}
          authLoading={authLoading}
          muted={muted}
          onToggleMute={toggleMute}
          onSignIn={() => signInWithGoogle()}
          onSignOut={() => signOutUser()}
          onStartSolo={(diff, color, coach) => startFreshLocalGame('solo', diff, color, coach)}
          onStartLocal={() => startFreshLocalGame('local', 'club', 'w', false)}
          onOpenMultiplayer={() => {
            setMpError(null);
            setMultiplayerOpen(true);
          }}
          onOpenGuide={() => setGuideOpen(true)}
          onOpenAnalytics={(tab = 'stats') => {
            setAnalyticsInitialTab(tab);
            setAnalyticsOpen(true);
          }}
        />
      ) : (
        <GameHud
          mode={mode}
          roomCode={activeRoom?.code ?? null}
          turn={chessRef.current.turn()}
          playerColor={playerColor}
          whiteName={whiteName}
          whiteElo={whiteElo}
          blackName={blackName}
          blackElo={blackElo}
          whiteTimeSec={whiteTimeSec}
          blackTimeSec={blackTimeSec}
          materialAdvantage={materialAdvantage}
          inCheck={chessRef.current.inCheck()}
          botThinking={botThinking}
          moveCount={moveCount}
          lastSan={lastSan}
          coachEnabled={coachEnabled}
          activeHint={activeHint}
          pendingPromotion={pendingPromotion}
          incomingDrawOffer={incomingDrawOffer}
          themeId={themeId}
          cameraPreset={cameraPreset}
          muted={muted}
          dockCollapsed={dockCollapsed}
          onToggleDock={() => setDockCollapsed((c) => !c)}
          onSelectPromotion={(piece) => {
            if (!pendingPromotion) return;
            const { from, to } = pendingPromotion;
            setPendingPromotion(null);
            if (mode === 'multiplayer') {
              multiplayerClient.sendMove(from, to, piece);
            } else {
              applyLocalMove(from, to, piece);
            }
          }}
          onCancelPromotion={() => setPendingPromotion(null)}
          onRequestHint={handleRequestHint}
          onToggleCoach={() => {
            setCoachEnabled((v) => {
              if (v) setActiveHint(null);
              return !v;
            });
          }}
          onUndo={handleUndo}
          onResign={handleResign}
          onOfferDraw={() => multiplayerClient.offerOrAcceptDraw()}
          onDeclineDraw={() => multiplayerClient.declineDraw()}
          onSelectCamera={(preset) => {
            setCameraPreset(preset);
            setCameraPresetSeq((s) => s + 1);
          }}
          onSelectTheme={setThemeId}
          onToggleMute={toggleMute}
          onOpenGuide={() => setGuideOpen(true)}
          onOpenAnalytics={() => {
            setAnalyticsInitialTab('stats');
            setAnalyticsOpen(true);
          }}
          onReturnHome={handleReturnHome}
        />
      )}

      {/* Modals */}
      <MultiplayerModal
        open={multiplayerOpen}
        connected={wsConnected}
        openRooms={openRooms}
        waitingRoom={activeRoom && activeRoom.status === 'waiting' ? activeRoom : null}
        errorMsg={mpError}
        onClose={() => setMultiplayerOpen(false)}
        onRefreshRooms={() => multiplayerClient.requestLobbyRooms()}
        onCreateRoom={(color, timeControlSec) => {
          setMpError(null);
          multiplayerClient.createRoom({
            name: profile.displayName,
            elo: profile.elo,
            color,
            timeControlSec,
          });
        }}
        onJoinRoom={(code) => {
          setMpError(null);
          multiplayerClient.joinRoom({
            code,
            name: profile.displayName,
            elo: profile.elo,
          });
        }}
        onCancelWaiting={() => {
          multiplayerClient.disconnect();
          setActiveRoom(null);
          setMultiplayerOpen(false);
        }}
      />

      <BeginnerGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />

      <AnalyticsIqModal
        open={analyticsOpen}
        initialTab={analyticsInitialTab}
        profile={profile}
        matches={matches}
        iqTests={iqTests}
        isSignedIn={Boolean(user)}
        onClose={() => setAnalyticsOpen(false)}
        onCompleteIqTest={handleCompleteIqTest}
      />

      <PostMatchModal
        summary={postMatchSummary}
        onPlayAgain={() => {
          if (mode === 'multiplayer') {
            setPostMatchSummary(null);
            setMultiplayerOpen(true);
          } else {
            startFreshLocalGame(mode === 'local' ? 'local' : 'solo', botDifficulty, playerColor, coachEnabled);
          }
        }}
        onOpenIqTest={() => {
          setPostMatchSummary(null);
          setAnalyticsInitialTab('iq');
          setAnalyticsOpen(true);
        }}
        onReturnMenu={handleReturnHome}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ChessAppInner />
    </ErrorBoundary>
  );
}
