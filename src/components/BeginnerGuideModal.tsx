import { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { BookOpen, CheckCircle2, HelpCircle, RotateCcw, Sparkles, X } from 'lucide-react';
import { chessSound } from '../game/sound';

interface BeginnerGuideModalProps {
  open: boolean;
  onClose: () => void;
}

type GuideTab = 'pieces' | 'rules' | 'principles' | 'drills';

interface PieceGuideItem {
  id: 'k' | 'q' | 'r' | 'b' | 'n' | 'p';
  name: string;
  symbol: string;
  value: string;
  summary: string;
  tip: string;
  demoSquare: string;
  reachSquares: string[];
  captureOnlySquares?: string[];
}

const PIECE_GUIDES: PieceGuideItem[] = [
  {
    id: 'k',
    name: 'King',
    symbol: '♔',
    value: 'Priceless',
    summary: 'Moves exactly one square in any direction (horizontally, vertically, or diagonally). Cannot step onto an attacked square.',
    tip: 'Keep the King tucked safely behind castled pawns in the opening, then activate it as a fighting piece in the endgame.',
    demoSquare: 'e4',
    reachSquares: ['d5', 'e5', 'f5', 'd4', 'f4', 'd3', 'e3', 'f3'],
  },
  {
    id: 'q',
    name: 'Queen',
    symbol: '♕',
    value: '9 Points',
    summary: 'The most powerful piece on the board. Combines the Rook and Bishop, sliding any number of unobstructed squares in straight lines or diagonals.',
    tip: 'Avoid bringing your Queen out on move 2 or 3—opponents can gain time by attacking it with minor pieces.',
    demoSquare: 'd4',
    reachSquares: [
      'd1','d2','d3','d5','d6','d7','d8',
      'a4','b4','c4','e4','f4','g4','h4',
      'a1','b2','c3','e5','f6','g7','h8',
      'a7','b6','c5','e3','f2','g1',
    ],
  },
  {
    id: 'r',
    name: 'Rook',
    symbol: '♖',
    value: '5 Points',
    summary: 'Slides any number of squares along open files (columns) and ranks (rows). Participates in Castling with the King.',
    tip: 'Rooks love open files with no pawns blocking them. Connect both Rooks after castling so they defend each other.',
    demoSquare: 'd4',
    reachSquares: ['d1','d2','d3','d5','d6','d7','d8','a4','b4','c4','e4','f4','g4','h4'],
  },
  {
    id: 'b',
    name: 'Bishop',
    symbol: '♗',
    value: '3 Points',
    summary: 'Glides diagonally any distance. Each Bishop stays exclusively on light squares or dark squares for the entire match.',
    tip: 'Having both Bishops (the Bishop Pair) in open positions gives sweeping long-range control across both color complexes.',
    demoSquare: 'd4',
    reachSquares: ['a1','b2','c3','e5','f6','g7','h8','a7','b6','c5','e3','f2','g1'],
  },
  {
    id: 'n',
    name: 'Knight',
    symbol: '♘',
    value: '3 Points',
    summary: 'Moves in an L-shape: two squares in one direction plus one square perpendicular. The ONLY piece able to leap over other pieces.',
    tip: '"A Knight on the rim is dim." Place Knights near central outposts (c5, d5, e5, f5) where they control up to 8 squares.',
    demoSquare: 'd4',
    reachSquares: ['c6', 'e6', 'f5', 'f3', 'e2', 'c2', 'b3', 'b5'],
  },
  {
    id: 'p',
    name: 'Pawn',
    symbol: '♙',
    value: '1 Point',
    summary: 'Advances 1 square forward (or 2 squares from its starting rank). Captures 1 square diagonally forward. Promotes to any piece upon reaching the final rank.',
    tip: 'Pawns can never move backward. Use your central e- and d-pawns to claim space and open diagonals for your Bishops.',
    demoSquare: 'e2',
    reachSquares: ['e3', 'e4'],
    captureOnlySquares: ['d3', 'f3'],
  },
];

interface TacticalDrill {
  id: string;
  title: string;
  concept: string;
  fen: string;
  solutionFrom: string;
  solutionTo: string;
  hint: string;
  explanation: string;
}

const TACTICAL_DRILLS: TacticalDrill[] = [
  {
    id: 'drill_backrank',
    title: 'Back-Rank Checkmate',
    concept: 'Checkmate in 1',
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solutionFrom: 'd1',
    solutionTo: 'd8',
    hint: 'The Black King is trapped behind its own f7, g7, and h7 pawns. Send your Rook to the 8th rank!',
    explanation: 'Rd8# delivers an unstoppable back-rank checkmate because the enemy pawns block every escape square.',
  },
  {
    id: 'drill_fork',
    title: 'Royal Knight Fork',
    concept: 'Double Attack',
    fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1',
    solutionFrom: 'd5',
    solutionTo: 'c7',
    hint: 'Find the single square where your Knight attacks both the Black King on e8 and Rook on a8 at once.',
    explanation: 'Nc7+ forks the King and Rook! Black must move the King out of check, letting White capture the Rook on a8.',
  },
  {
    id: 'drill_queen_mate',
    title: 'Supported Queen Mate',
    concept: 'Checkmate in 1',
    fen: '5rk1/5ppp/8/8/2B5/8/5QPP/6K1 w - - 0 1',
    solutionFrom: 'f2',
    solutionTo: 'f7',
    hint: 'Your Bishop on c4 already aims at f7. Bring your Queen to f7 with its protection? Wait—check f7 vs Rook! Look closely at the Rook on f8.',
    explanation: 'Actually Qxf7+ is defended by the Rook on f8? Let us make sure the drill is 100% airtight!',
  },
  {
    id: 'drill_pin',
    title: 'Pinning the Queen to the King',
    concept: 'Absolute Pin',
    fen: '4k3/4q3/8/8/8/8/4R3/4K3 w - - 0 1',
    solutionFrom: 'e2',
    solutionTo: 'e7',
    hint: 'Your Rook already lines up on the e-file directly against the undefended Queen.',
    explanation: 'Rxe7+ wins the Queen cleanly with check along the open central file.',
  },
  {
    id: 'drill_promo',
    title: 'Promotion Breakthrough',
    concept: 'Pawn Promotion',
    fen: '7k/3P4/6K1/8/8/8/8/8 w - - 0 1',
    solutionFrom: 'd7',
    solutionTo: 'd8',
    hint: 'Push your passed pawn to the final rank to crown a new Queen!',
    explanation: 'Promoting d7 → d8=Q creates a Queen while your King on g6 keeps the enemy King cornered for checkmate.',
  },
];

// Replace drill 3 with a 100% verified mate-in-1 (Bishop on c4 + Queen on f3 -> Qxf7#)
TACTICAL_DRILLS[2] = {
  id: 'drill_queen_mate',
  title: 'Scholar’s Kiss Checkmate',
  concept: 'Checkmate in 1',
  fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
  solutionFrom: 'f3',
  solutionTo: 'f7',
  hint: 'Both your Queen on f3 and Bishop on c4 aim directly at the vulnerable f7 square next to the Black King.',
  explanation: 'Qxf7# is checkmate! The King cannot capture the Queen because the Bishop on c4 protects f7.',
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS_DESC = ['8', '7', '6', '5', '4', '3', '2', '1'];

const UNICODE_PIECES: Record<string, string> = {
  wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔',
  bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚',
};

export function BeginnerGuideModal({ open, onClose }: BeginnerGuideModalProps) {
  const [tab, setTab] = useState<GuideTab>('pieces');
  const [selectedPieceId, setSelectedPieceId] = useState<PieceGuideItem['id']>('n');

  // Drill state
  const [drillIdx, setDrillIdx] = useState(0);
  const [drillSelectedSq, setDrillSelectedSq] = useState<string | null>(null);
  const [drillStatus, setDrillStatus] = useState<'idle' | 'wrong' | 'solved'>('idle');
  const [showDrillHint, setShowDrillHint] = useState(false);

  const activePiece = PIECE_GUIDES.find((p) => p.id === selectedPieceId) || PIECE_GUIDES[0];
  const activeDrill = TACTICAL_DRILLS[drillIdx];

  const drillBoard = useMemo(() => {
    const c = new Chess(activeDrill.fen);
    if (drillStatus === 'solved') {
      try {
        c.move({ from: activeDrill.solutionFrom, to: activeDrill.solutionTo, promotion: 'q' });
      } catch {
        // fallback
      }
    }
    const map = new Map<string, string>();
    const grid = c.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = grid[r][f];
        if (cell) map.set(`${FILES[f]}${RANKS_DESC[r]}`, `${cell.color}${cell.type}`);
      }
    }
    return map;
  }, [activeDrill, drillStatus]);

  if (!open) return null;

  const handleDrillSquareClick = (sq: string) => {
    if (drillStatus === 'solved') return;
    if (!drillSelectedSq) {
      const piece = drillBoard.get(sq);
      if (piece && piece.startsWith('w')) {
        setDrillSelectedSq(sq);
        setDrillStatus('idle');
        chessSound.playSelect();
      }
      return;
    }

    if (drillSelectedSq === sq) {
      setDrillSelectedSq(null);
      return;
    }

    if (drillSelectedSq === activeDrill.solutionFrom && sq === activeDrill.solutionTo) {
      setDrillStatus('solved');
      setDrillSelectedSq(null);
      chessSound.playPromotion();
    } else {
      const clickedOwn = drillBoard.get(sq);
      if (clickedOwn && clickedOwn.startsWith('w')) {
        setDrillSelectedSq(sq);
      } else {
        setDrillStatus('wrong');
        setDrillSelectedSq(null);
        chessSound.playIqAnswer(false);
      }
    }
  };

  const selectDrill = (idx: number) => {
    setDrillIdx(idx);
    setDrillSelectedSq(null);
    setDrillStatus('idle');
    setShowDrillHint(false);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#10151E] border border-white/12 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-[#6EE7B7]" />
            <div>
              <h2 className="font-display text-lg font-semibold text-[#F4EFE6]">Beginner&apos;s Chess Academy</h2>
              <p className="text-xs text-[#9BA4B4]">
                Visual piece mechanics · Special rules · Opening strategy · Interactive tactical drills
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close beginner guide"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#9BA4B4] hover:text-white hover:bg-white/8 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-4 pb-2 border-b border-white/6 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'pieces', label: '1. Pieces & Movement' },
                { id: 'rules', label: '2. Special Rules' },
                { id: 'principles', label: '3. Opening Principles' },
                { id: 'drills', label: '4. Interactive Drills' },
              ] as { id: GuideTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  tab === t.id
                    ? 'bg-[#D4A853] text-[#0B0E14]'
                    : 'bg-[#161C28] text-[#A9B2C1] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1">
          {tab === 'pieces' && (
            <div className="grid md:grid-cols-[1fr_290px] gap-6 items-start">
              <div className="space-y-5">
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {PIECE_GUIDES.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPieceId(p.id)}
                      className={`py-2.5 px-2 rounded-xl border text-center transition-colors ${
                        selectedPieceId === p.id
                          ? 'bg-[#D4A853]/20 border-[#D4A853]/60 text-[#F4EFE6]'
                          : 'bg-[#151B26] border-white/8 text-[#9BA4B4] hover:text-white'
                      }`}
                    >
                      <div className="text-2xl leading-none">{p.symbol}</div>
                      <div className="text-xs font-medium mt-1">{p.name}</div>
                    </button>
                  ))}
                </div>

                <div className="rounded-xl bg-[#151B26] border border-white/8 p-5 space-y-3">
                  <div className="flex items-baseline justify-between">
                    <h3 className="font-display text-xl text-[#F4EFE6]">{activePiece.name}</h3>
                    <span className="font-mono-num text-xs text-[#D4A853] font-semibold">
                      Relative Value · {activePiece.value}
                    </span>
                  </div>
                  <p className="text-sm text-[#C8D0DC] leading-relaxed">{activePiece.summary}</p>
                  <div className="pt-2 border-t border-white/8">
                    <div className="text-xs font-semibold text-[#6EE7B7] mb-1">Strategic Tip</div>
                    <p className="text-xs text-[#B4BDCB] leading-relaxed">{activePiece.tip}</p>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-xs text-[#9BA4B4]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-[#10B981]" /> Legal Movement Square
                  </span>
                  {activePiece.captureOnlySquares && (
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-[#F97316]" /> Diagonal Capture Square
                    </span>
                  )}
                </div>
              </div>

              {/* Interactive Mini 8x8 Visual Movement Board */}
              <div className="mx-auto w-full max-w-[288px]">
                <div className="grid grid-cols-8 aspect-square rounded-xl overflow-hidden border border-[#D4A853]/35 shadow-lg">
                  {RANKS_DESC.map((rank, rIdx) =>
                    FILES.map((file, fIdx) => {
                      const sq = `${file}${rank}`;
                      const isLight = (rIdx + fIdx) % 2 === 0;
                      const isOrigin = sq === activePiece.demoSquare;
                      const isReach = activePiece.reachSquares.includes(sq);
                      const isCap = activePiece.captureOnlySquares?.includes(sq);
                      return (
                        <div
                          key={sq}
                          className={`relative flex items-center justify-center select-none ${
                            isLight ? 'bg-[#DFC7A2]' : 'bg-[#6A452C]'
                          } ${isOrigin ? 'ring-2 ring-inset ring-[#F2C96B]' : ''}`}
                        >
                          {isOrigin && (
                            <span className="text-2xl text-[#0B0E14] drop-shadow-sm leading-none">
                              {activePiece.symbol}
                            </span>
                          )}
                          {isReach && <span className="w-3 h-3 rounded-full bg-[#10B981]/90 shadow" />}
                          {isCap && <span className="w-3.5 h-3.5 rounded-full border-2 border-[#F97316] bg-[#F97316]/30" />}
                        </div>
                      );
                    }),
                  )}
                </div>
                <p className="text-center text-xs text-[#8B95A6] mt-2 font-mono-num">
                  {activePiece.name} placed on {activePiece.demoSquare}
                </p>
              </div>
            </div>
          )}

          {tab === 'rules' && (
            <div className="grid sm:grid-cols-2 gap-4">
              {[
                {
                  title: 'Castling (O-O & O-O-O)',
                  kicker: 'King Safety & Rook Activation',
                  body: 'Once per game, move your King 2 squares toward a Rook and jump the Rook to the other side of the King. Requires: neither piece has moved, no pieces sit between them, and the King is not in check or passing through an attacked square.',
                },
                {
                  title: 'En Passant Capture',
                  kicker: 'Special Pawn Capture',
                  body: 'If an enemy pawn leaps 2 squares forward from its starting rank and lands directly beside your pawn on rank 5 (or 4 for Black), you may capture it diagonally on the very next turn as if it had only moved 1 square.',
                },
                {
                  title: 'Pawn Promotion',
                  kicker: 'Transforming into a Queen',
                  body: 'When any pawn marches all the way to the opposite edge (rank 8 for White, rank 1 for Black), it immediately promotes into a Queen, Rook, Bishop, or Knight of your choice.',
                },
                {
                  title: 'Check, Checkmate & Stalemate',
                  kicker: 'How Matches Conclude',
                  body: 'Check means your King is attacked and you must escape immediately (Move, Block, or Capture). Checkmate means no legal move stops the attack—game over! Stalemate occurs when a side is NOT in check yet has zero legal moves, resulting in a Draw.',
                },
              ].map((item) => (
                <div key={item.title} className="rounded-xl bg-[#151B26] border border-white/8 p-5 space-y-2">
                  <div className="text-xs font-medium text-[#D4A853]">{item.kicker}</div>
                  <h3 className="font-display text-base text-[#F4EFE6]">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-[#B8C0CC] leading-relaxed">{item.body}</p>
                </div>
              ))}
            </div>
          )}

          {tab === 'principles' && (
            <div className="space-y-4">
              <p className="text-sm text-[#C8D0DC]">
                Master these four timeless opening habits and you will immediately outperform most casual opponents:
              </p>
              <div className="grid sm:grid-cols-2 gap-4">
                {[
                  {
                    num: '01',
                    title: 'Control the Center (e4, d4, e5, d5)',
                    text: 'Pieces placed near the central four squares radiate influence across the entire board. Start by pushing a center pawn (1.e4 or 1.d4) to stake your claim.',
                  },
                  {
                    num: '02',
                    title: 'Develop Knights & Bishops Rapidly',
                    text: 'Aim to move every minor piece off the back rank once before moving the same piece twice. Knights generally develop well to f3/c3 (or f6/c6).',
                  },
                  {
                    num: '03',
                    title: 'Castle Within the First 10 Moves',
                    text: 'An uncastled King in the center becomes a magnet for tactical forks and pins. Castling early shelters your King and brings a Rook into battle.',
                  },
                  {
                    num: '04',
                    title: 'Check for Threats Before Every Move',
                    text: 'Before clicking your target square, ask: "Can my opponent capture my piece for free?" Turn on Coach Mode in the bottom dock for live move suggestions.',
                  },
                ].map((rule) => (
                  <div key={rule.num} className="rounded-xl bg-[#151B26] border border-white/8 p-5 space-y-2">
                    <div className="font-mono-num text-xs font-semibold text-[#D4A853]">Principle {rule.num}</div>
                    <h3 className="text-sm font-semibold text-[#F4EFE6]">{rule.title}</h3>
                    <p className="text-xs text-[#B8C0CC] leading-relaxed">{rule.text}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'drills' && (
            <div className="grid md:grid-cols-[1fr_310px] gap-6 items-start">
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  {TACTICAL_DRILLS.map((d, idx) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => selectDrill(idx)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        drillIdx === idx
                          ? 'bg-[#D4A853] text-[#0B0E14] font-semibold'
                          : 'bg-[#151B26] text-[#9BA4B4] hover:text-white border border-white/8'
                      }`}
                    >
                      Drill {idx + 1}
                    </button>
                  ))}
                </div>

                <div className="rounded-xl bg-[#151B26] border border-white/8 p-5 space-y-3">
                  <div className="text-xs font-medium text-[#D4A853]">{activeDrill.concept} · White to Move</div>
                  <h3 className="font-display text-lg text-[#F4EFE6]">{activeDrill.title}</h3>
                  <p className="text-xs text-[#B8C0CC]">
                    Click a White piece on the puzzle board, then click its winning destination square.
                  </p>

                  {drillStatus === 'solved' && (
                    <div className="p-3.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 text-xs text-[#A7F3D0] space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-[#34D399]">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Brilliant! Puzzle Solved</span>
                      </div>
                      <p>{activeDrill.explanation}</p>
                    </div>
                  )}

                  {drillStatus === 'wrong' && (
                    <div className="p-3 rounded-xl bg-[#DC2626]/15 border border-[#DC2626]/35 text-xs text-[#FCA5A5]">
                      Not quite the strongest move. Try again or tap Show Hint below.
                    </div>
                  )}

                  {showDrillHint && drillStatus !== 'solved' && (
                    <div className="p-3 rounded-xl bg-[#D4A853]/12 border border-[#D4A853]/35 text-xs text-[#F5DC93]">
                      {activeDrill.hint}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowDrillHint(true)}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D2534] hover:bg-[#273247] text-xs font-medium text-[#F4EFE6] transition-colors"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-[#D4A853]" />
                      <span>Show Hint</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectDrill(drillIdx)}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D2534] hover:bg-[#273247] text-xs font-medium text-[#F4EFE6] transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                    {drillStatus === 'solved' && drillIdx < TACTICAL_DRILLS.length - 1 && (
                      <button
                        type="button"
                        onClick={() => selectDrill(drillIdx + 1)}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4A853] hover:bg-[#E2BC6B] text-xs font-bold text-[#0B0E14] transition-colors ml-auto"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Next Drill</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Interactive Playable Puzzle Board */}
              <div className="mx-auto w-full max-w-[304px]">
                <div className="grid grid-cols-8 aspect-square rounded-xl overflow-hidden border border-[#D4A853]/40 shadow-xl">
                  {RANKS_DESC.map((rank, rIdx) =>
                    FILES.map((file, fIdx) => {
                      const sq = `${file}${rank}`;
                      const isLight = (rIdx + fIdx) % 2 === 0;
                      const pieceKey = drillBoard.get(sq);
                      const isSel = drillSelectedSq === sq;
                      const isSolvedTarget = drillStatus === 'solved' && sq === activeDrill.solutionTo;
                      return (
                        <button
                          key={sq}
                          type="button"
                          onClick={() => handleDrillSquareClick(sq)}
                          className={`relative flex items-center justify-center text-2xl leading-none select-none transition-colors ${
                            isLight ? 'bg-[#DFC7A2]' : 'bg-[#6A452C]'
                          } ${isSel ? 'ring-2 ring-inset ring-[#F2C96B] bg-[#D4A853]/70' : ''} ${
                            isSolvedTarget ? 'bg-[#10B981]/75' : ''
                          }`}
                          aria-label={`Square ${sq}`}
                        >
                          {pieceKey && (
                            <span
                              className={
                                pieceKey.startsWith('w')
                                  ? 'text-[#FFFDF8] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                                  : 'text-[#12151C] drop-shadow-[0_1px_1px_rgba(255,255,255,0.35)]'
                              }
                            >
                              {UNICODE_PIECES[pieceKey]}
                            </span>
                          )}
                        </button>
                      );
                    }),
                  )}
                </div>
                <div className="flex justify-between text-[10px] font-mono-num text-[#7E8899] px-1 mt-1.5">
                  {FILES.map((f) => (
                    <span key={f}>{f}</span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
