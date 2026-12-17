import { Chess, type Move, type PieceSymbol } from 'chess.js';

export type BotDifficulty = 'novice' | 'club' | 'candidate' | 'master';

export interface BotPreset {
  id: BotDifficulty;
  name: string;
  elo: number;
  depth: number;
  noise: number;
  description: string;
}

export const BOT_PRESETS: Record<BotDifficulty, BotPreset> = {
  novice: {
    id: 'novice',
    name: 'Apprentice Bot',
    elo: 850,
    depth: 1,
    noise: 95,
    description: 'Relaxed pace ideal for learning piece coordination.',
  },
  club: {
    id: 'club',
    name: 'Club Strategist',
    elo: 1250,
    depth: 2,
    noise: 35,
    description: 'Solid opening development and tactical awareness.',
  },
  candidate: {
    id: 'candidate',
    name: 'Candidate Master',
    elo: 1650,
    depth: 3,
    noise: 10,
    description: 'Sharp combinations and disciplined endgame play.',
  },
  master: {
    id: 'master',
    name: 'Sovereign Engine',
    elo: 2050,
    depth: 3,
    noise: 0,
    description: 'Maximum tactical precision with alpha-beta search.',
  },
};

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at index 0 -> rank 1 at index 7)
const PST_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 27, 27, 10, 5, 5,
  0, 0, 0, 24, 24, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const PST_KNIGHT = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 12, 16, 16, 12, 0, -30,
  -30, 5, 16, 22, 22, 16, 5, -30,
  -30, 0, 16, 22, 22, 16, 0, -30,
  -30, 5, 12, 16, 16, 12, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const PST_BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 8, 12, 12, 8, 0, -10,
  -10, 6, 6, 12, 12, 6, 6, -10,
  -10, 0, 12, 12, 12, 12, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 6, 0, 0, 0, 0, 6, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const PST_ROOK = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 2, 6, 6, 2, 0, 0,
];

const PST_QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const PST_KING = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 32, 10, 0, 0, 10, 32, 20,
];

const PST_MAP: Record<PieceSymbol, number[]> = {
  p: PST_PAWN,
  n: PST_KNIGHT,
  b: PST_BISHOP,
  r: PST_ROOK,
  q: PST_QUEEN,
  k: PST_KING,
};

/** Evaluates board in centipawns from White's perspective (+ favors White, - favors Black). */
export function evaluatePosition(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return 0;
  }

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const base = PIECE_VALUES[piece.type];
      const idx = piece.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
      const bonus = PST_MAP[piece.type][idx];
      if (piece.color === 'w') {
        score += base + bonus;
      } else {
        score -= base + bonus;
      }
    }
  }
  return score;
}

function scoreMoveOrdering(m: Move): number {
  let s = 0;
  if (m.captured) {
    s += 10 * PIECE_VALUES[m.captured] - PIECE_VALUES[m.piece];
  }
  if (m.promotion) s += PIECE_VALUES[m.promotion];
  if (m.san.includes('+')) s += 45;
  if (m.flags.includes('k') || m.flags.includes('q')) s += 60;
  return s;
}

function alphaBeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean,
): number {
  if (depth === 0 || chess.isGameOver()) {
    return evaluatePosition(chess);
  }

  const moves = chess.moves({ verbose: true });
  moves.sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));

  if (maximizingWhite) {
    let best = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = alphaBeta(chess, depth - 1, alpha, beta, false);
      chess.undo();
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = alphaBeta(chess, depth - 1, alpha, beta, true);
      chess.undo();
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function findBestMove(fen: string, difficulty: BotDifficulty): { move: Move | null; evalCp: number } {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return { move: null, evalCp: evaluatePosition(chess) };

  const preset = BOT_PRESETS[difficulty];
  const isWhite = chess.turn() === 'w';
  moves.sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));

  let bestMove = moves[0];
  let bestScore = isWhite ? -Infinity : Infinity;

  for (const move of moves) {
    chess.move(move);
    let score = alphaBeta(chess, Math.max(0, preset.depth - 1), -Infinity, Infinity, !isWhite);
    chess.undo();

    if (preset.noise > 0) {
      score += (Math.random() * 2 - 1) * preset.noise;
    }

    if (isWhite ? score > bestScore : score < bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  return { move: bestMove, evalCp: Math.round(bestScore) };
}

export interface CoachHint {
  from: string;
  to: string;
  san: string;
  reason: string;
}

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const CENTER_SQUARES = new Set(['d4', 'd5', 'e4', 'e5', 'c4', 'c5', 'f4', 'f5']);

export function getBeginnerCoachHint(fen: string): CoachHint | null {
  const { move } = findBestMove(fen, 'candidate');
  if (!move) return null;

  const pieceName = PIECE_NAMES[move.piece];
  let reason = `Improves your ${pieceName.toLowerCase()} placement toward ${move.to}.`;

  if (move.san.includes('#')) {
    reason = `Delivers checkmate immediately with ${move.san}!`;
  } else if (move.san.includes('+')) {
    reason = `Puts the opposing King in check while gaining tempo.`;
  } else if (move.flags.includes('k') || move.flags.includes('q')) {
    reason = `Castles your King to safety and activates your Rook toward the center.`;
  } else if (move.promotion) {
    reason = `Promotes your pawn on ${move.to} into a decisive ${PIECE_NAMES[move.promotion]}.`;
  } else if (move.captured) {
    reason = `Wins material by capturing the enemy ${PIECE_NAMES[move.captured].toLowerCase()} on ${move.to}.`;
  } else if (CENTER_SQUARES.has(move.to) && (move.piece === 'p' || move.piece === 'n' || move.piece === 'b')) {
    reason = `Claims vital central control on ${move.to} and opens lines for your army.`;
  } else if ((move.piece === 'n' || move.piece === 'b') && (move.from[1] === '1' || move.from[1] === '8')) {
    reason = `Develops your ${pieceName.toLowerCase()} from the back rank into active play.`;
  }

  return {
    from: move.from,
    to: move.to,
    san: move.san,
    reason,
  };
}

/** Computes approximate centipawn loss of a player's chosen move vs engine recommendation. */
export function evaluateMoveCpLoss(fenBefore: string, moveFrom: string, moveTo: string, promotion?: string): number {
  const beforeChess = new Chess(fenBefore);
  const moverIsWhite = beforeChess.turn() === 'w';
  const bestResult = findBestMove(fenBefore, 'club');

  const playedChess = new Chess(fenBefore);
  try {
    playedChess.move({ from: moveFrom, to: moveTo, promotion });
  } catch {
    return 0;
  }
  const afterEval = alphaBeta(playedChess, 1, -Infinity, Infinity, !moverIsWhite);

  if (moverIsWhite) {
    return Math.max(0, Math.round(bestResult.evalCp - afterEval));
  }
  return Math.max(0, Math.round(afterEval - bestResult.evalCp));
}
