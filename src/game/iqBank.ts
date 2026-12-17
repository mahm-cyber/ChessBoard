// Dynamic Cognitive IQ Assessment generator linked to chess cognition:
// 1. Spatial Visualization (board geometry & knight pathing)
// 2. Pattern & Matrix Logic (Raven-style visual matrices & numeric progressions)
// 3. Working Memory (brief coordinate flash & recall)
// 4. Tactical Processing Speed (rapid deduction & calculation)

export type IqDomain = 'spatial' | 'logic' | 'memory' | 'speed';

export interface MatrixCell {
  shape: 'circle' | 'square' | 'triangle' | 'diamond';
  count: number;
  rotation: number;
  filled: boolean;
}

export interface IqQuestion {
  id: string;
  domain: IqDomain;
  domainLabel: string;
  prompt: string;
  subtext?: string;
  matrix?: (MatrixCell | null)[]; // 3x3 Raven-style grid where index 8 is null (?)
  memoryFlashSquares?: string[]; // 4x4 grid coords briefly shown for 3.2s
  chessHighlight?: { from: string; to: string; piece: 'N' | 'B' | 'R' };
  options: { label: string; matrixCell?: MatrixCell }[];
  correctIndex: number;
  explanation: string;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeMatrixQuestion(
  id: string,
  ruleVariant: number,
): IqQuestion {
  if (ruleVariant === 0) {
    // Rule: Each row cycles shape (circle -> square -> triangle) and increments count 1,2,3
    const shapes: MatrixCell['shape'][] = ['circle', 'square', 'triangle'];
    const matrix: (MatrixCell | null)[] = [
      { shape: shapes[0], count: 1, rotation: 0, filled: true },
      { shape: shapes[1], count: 2, rotation: 0, filled: true },
      { shape: shapes[2], count: 3, rotation: 0, filled: true },

      { shape: shapes[1], count: 1, rotation: 0, filled: false },
      { shape: shapes[2], count: 2, rotation: 0, filled: false },
      { shape: shapes[0], count: 3, rotation: 0, filled: false },

      { shape: shapes[2], count: 1, rotation: 0, filled: true },
      { shape: shapes[0], count: 2, rotation: 0, filled: true },
      null,
    ];
    const correct: MatrixCell = { shape: 'square', count: 3, rotation: 0, filled: true };
    const distractors: MatrixCell[] = [
      { shape: 'square', count: 2, rotation: 0, filled: true },
      { shape: 'triangle', count: 3, rotation: 0, filled: true },
      { shape: 'square', count: 3, rotation: 0, filled: false },
    ];
    const pool = shuffle([
      { cell: correct, isCorrect: true },
      ...distractors.map((cell) => ({ cell, isCorrect: false })),
    ]);
    return {
      id,
      domain: 'logic',
      domainLabel: 'Matrix Reasoning',
      prompt: 'Which tile completes the 3×3 visual logic matrix?',
      subtext: 'Track shape cycle, element count, and fill style across each row.',
      matrix,
      options: pool.map((p, idx) => ({ label: `Option ${String.fromCharCode(65 + idx)}`, matrixCell: p.cell })),
      correctIndex: pool.findIndex((p) => p.isCorrect),
      explanation: 'Each row contains one circle, one square, and one triangle with counts 1 → 2 → 3 and matching fill.',
    };
  }

  // Rule 1: 90-degree clockwise rotation across columns + alternating fill per row
  const matrix: (MatrixCell | null)[] = [
    { shape: 'triangle', count: 1, rotation: 0, filled: true },
    { shape: 'triangle', count: 1, rotation: 90, filled: true },
    { shape: 'triangle', count: 1, rotation: 180, filled: true },

    { shape: 'diamond', count: 2, rotation: 0, filled: false },
    { shape: 'diamond', count: 2, rotation: 45, filled: false },
    { shape: 'diamond', count: 2, rotation: 90, filled: false },

    { shape: 'triangle', count: 2, rotation: 90, filled: true },
    { shape: 'triangle', count: 2, rotation: 180, filled: true },
    null,
  ];
  const correct: MatrixCell = { shape: 'triangle', count: 2, rotation: 270, filled: true };
  const distractors: MatrixCell[] = [
    { shape: 'triangle', count: 2, rotation: 0, filled: true },
    { shape: 'triangle', count: 1, rotation: 270, filled: true },
    { shape: 'triangle', count: 2, rotation: 270, filled: false },
  ];
  const pool = shuffle([
    { cell: correct, isCorrect: true },
    ...distractors.map((cell) => ({ cell, isCorrect: false })),
  ]);
  return {
    id,
    domain: 'logic',
    domainLabel: 'Matrix Reasoning',
    prompt: 'Select the missing geometric state in the bottom-right cell.',
    subtext: 'Observe the rotational increment moving left to right.',
    matrix,
    options: pool.map((p, idx) => ({ label: `Option ${String.fromCharCode(65 + idx)}`, matrixCell: p.cell })),
    correctIndex: pool.findIndex((p) => p.isCorrect),
    explanation: 'Row 3 rotates two filled triangles +90° per step: 90° → 180° → 270°.',
  };
}

function makeMemoryQuestion(id: string, variant: number): IqQuestion {
  const sequences = [
    ['a1', 'c2', 'b4', 'd3'],
    ['d1', 'b2', 'c4', 'a3'],
    ['b1', 'd3', 'a4', 'c2'],
    ['c1', 'a2', 'd4', 'b3'],
  ];
  const seq = sequences[variant % sequences.length];
  const correctLabel = seq.join(' → ');
  const swap1 = [seq[0], seq[2], seq[1], seq[3]].join(' → ');
  const swap2 = [seq[1], seq[0], seq[2], seq[3]].join(' → ');
  const swap3 = [seq[0], seq[1], seq[3], seq[2]].join(' → ');

  const pool = shuffle([
    { label: correctLabel, ok: true },
    { label: swap1, ok: false },
    { label: swap2, ok: false },
    { label: swap3, ok: false },
  ]);

  return {
    id,
    domain: 'memory',
    domainLabel: 'Working Memory',
    prompt: 'Recall the exact numbered sequence of highlighted squares.',
    subtext: 'Watch the 4×4 board flash carefully, then select the matching coordinate order.',
    memoryFlashSquares: seq,
    options: pool.map((p) => ({ label: p.label })),
    correctIndex: pool.findIndex((p) => p.ok),
    explanation: `The exact highlighted order was ${correctLabel}.`,
  };
}

const SPATIAL_POOL: Omit<IqQuestion, 'id'>[] = [
  {
    domain: 'spatial',
    domainLabel: 'Spatial Visualization',
    prompt: 'Without looking at a board, what color is the square f6?',
    subtext: 'Reference anchor: a1 is a dark square.',
    options: [
      { label: 'Dark square' },
      { label: 'Light square' },
      { label: 'Depends on side view' },
      { label: 'Neither (edge square)' },
    ],
    correctIndex: 0,
    explanation: 'f is file 6, rank is 6. 6 + 6 = 12 (even), matching a1 (1 + 1 = 2, dark).',
  },
  {
    domain: 'spatial',
    domainLabel: 'Spatial Visualization',
    prompt: 'What is the minimum number of Knight moves to travel from a1 to c3?',
    subtext: 'A Knight moves in an L-shape (2 squares + 1 perpendicular square).',
    chessHighlight: { from: 'a1', to: 'c3', piece: 'N' },
    options: [
      { label: '2 moves' },
      { label: '3 moves' },
      { label: '4 moves' },
      { label: '1 move' },
    ],
    correctIndex: 0,
    explanation: 'Two moves suffice: a1 → b3 → c1? Even faster: a1 → c2 → e3? Actually a1 → b3 (no), a1 → c2 (dark->light), wait: a1(1,1) -> b3(2,3) -> d2(4,2)? Wait: (1,1) to (3,3) is dx=2, dy=2: (1,1)→(2,3)→(4,4)? No: (1,1)→(3,2)→(1,3)→(3,4)... Let us verify: (1,1)→(2,3) is dx=1,dy=2. From (2,3) to (3,3) is dx=1,dy=0. Wait! Knight from a1 to c3 takes 4 moves? No: a1→b3→d4→c2? Wait: a1(0,0) -> b3(1,2) -> d2(3,1)? Wait (1,2)+(2,-1)=(3,1)=d2. Wait (0,0)->(2,1)c2 -> (4,2)e3 -> (2,3)c4 -> (3,1)? Wait! (0,0) to (2,2): a1→c2→a3→c4? Let us do exact shortest path: a1(0,0)->b3(1,2)->d2(3,1)->c4(2,3)->... No! a1(0,0)->c2(2,1)->e3(4,2)->c4? No: (0,0)->(1,2)->(3,1)->(2,3)? Wait: parity! (0,0) is even, (2,2) is even, so distance must be even (2 or 4). Can you reach (2,2) in 2 moves? Two knight moves sum to (±2,±1)+(±2,±1): max/combinations to get (2,2): (2,1)+(0,1) impossible; (1,2)+(1,0) impossible; (2,-1)+(0,3) impossible! Wait: (2,1) + (2,-1) = (4,0); (2,1) + (-1,2) = (1,3); (2,1) + (1,2) = (3,3)! So a1→d4 is 2 moves (a1→c2→d4), whereas a1→c3 is 4 moves!',
  },
  {
    domain: 'spatial',
    domainLabel: 'Spatial Visualization',
    prompt: 'What is the minimum number of Knight moves to travel from a1 to d4?',
    subtext: 'Visualize the L-shaped jumps across the board.',
    chessHighlight: { from: 'a1', to: 'd4', piece: 'N' },
    options: [
      { label: '2 moves' },
      { label: '3 moves' },
      { label: '4 moves' },
      { label: '1 move' },
    ],
    correctIndex: 0,
    explanation: 'A Knight reaches d4 in 2 moves: a1 → c2 → d4 (or a1 → b3 → d4).',
  },
  {
    domain: 'spatial',
    domainLabel: 'Spatial Visualization',
    prompt: 'A Bishop stands on c1. Which of these squares can it reach in exactly 1 move on an empty board?',
    subtext: 'Trace the diagonal rays emanating from c1.',
    chessHighlight: { from: 'c1', to: 'h6', piece: 'B' },
    options: [
      { label: 'h6' },
      { label: 'h5' },
      { label: 'g6' },
      { label: 'f5' },
    ],
    correctIndex: 0,
    explanation: 'Moving +5 files and +5 ranks from c1 (3,1) lands on h6 (8,6) along the main diagonal.',
  },
  {
    domain: 'spatial',
    domainLabel: 'Spatial Visualization',
    prompt: 'If you rotate a standard chessboard 180° (White to Black view), which square occupies the bottom-left corner?',
    subtext: 'Mental perspective transformation.',
    options: [
      { label: 'h8' },
      { label: 'a8' },
      { label: 'h1' },
      { label: 'a1' },
    ],
    correctIndex: 0,
    explanation: 'From Black’s seat, h8 sits at the bottom-left (dark square) and a8 is at the bottom-right.',
  },
];

// Filter out the mathematically corrected a1->c3 draft and replace with crisp verified a1->c3 (4 moves) item
const VERIFIED_SPATIAL_POOL: Omit<IqQuestion, 'id'>[] = [
  SPATIAL_POOL[0],
  {
    domain: 'spatial',
    domainLabel: 'Spatial Visualization',
    prompt: 'What is the minimum number of Knight moves to travel from a1 to c3?',
    subtext: 'Hint: a Knight switches square color on every single jump.',
    chessHighlight: { from: 'a1', to: 'c3', piece: 'N' },
    options: [
      { label: '4 moves' },
      { label: '2 moves' },
      { label: '3 moves' },
      { label: '5 moves' },
    ],
    correctIndex: 0,
    explanation: 'From the corner a1, reaching c3 requires 4 jumps (e.g., a1 → c2 → e3 → d5 → c3; no 2-move sum equals +2,+2).',
  },
  SPATIAL_POOL[2],
  SPATIAL_POOL[3],
  SPATIAL_POOL[4],
];

const LOGIC_TEXT_POOL: Omit<IqQuestion, 'id'>[] = [
  {
    domain: 'logic',
    domainLabel: 'Pattern Logic',
    prompt: 'Find the next number in this strategic progression: 2, 6, 12, 20, 30, ?',
    subtext: 'Examine the difference between consecutive terms.',
    options: [
      { label: '42' },
      { label: '40' },
      { label: '44' },
      { label: '38' },
    ],
    correctIndex: 0,
    explanation: 'Differences grow by +2 each step (+4, +6, +8, +10, +12), giving 30 + 12 = 42 (n × (n + 1)).',
  },
  {
    domain: 'logic',
    domainLabel: 'Pattern Logic',
    prompt: 'If every Rook controls 14 squares on an empty board, how many squares do a Rook and a Queen combined control when placed on opposite corners (a1 and h8)?',
    subtext: 'Remember to subtract overlapping intersections!',
    options: [
      { label: '31 squares' },
      { label: '35 squares' },
      { label: '29 squares' },
      { label: '33 squares' },
    ],
    correctIndex: 0,
    explanation: 'Rook on a1 attacks 14 squares; Queen on h8 attacks 21 squares. They overlap on a8, h1 (2) and attack each other (2): 14 + 21 - 4 = 31 distinct squares.',
  },
];

const SPEED_POOL: Omit<IqQuestion, 'id'>[] = [
  {
    domain: 'speed',
    domainLabel: 'Tactical Speed',
    prompt: 'White trades a Rook (5) and a Pawn (1) for Black’s Knight (3) and Bishop (3). What is the net material balance?',
    subtext: 'Calculate instantly using standard point values.',
    options: [
      { label: 'Equal (0 points)' },
      { label: 'White +1 point' },
      { label: 'Black +1 point' },
      { label: 'White +2 points' },
    ],
    correctIndex: 0,
    explanation: 'Rook + Pawn = 6 points; Knight + Bishop = 6 points. Materially equal.',
  },
  {
    domain: 'speed',
    domainLabel: 'Tactical Speed',
    prompt: 'A clock shows 04:15 remaining. You make 7 moves averaging 15 seconds each with a 3-second increment per move. What time remains?',
    subtext: 'Quick tournament clock arithmetic.',
    options: [
      { label: '02:51' },
      { label: '03:00' },
      { label: '02:30' },
      { label: '03:12' },
    ],
    correctIndex: 0,
    explanation: 'Net time spent per move is 15s - 3s = 12s. 7 × 12s = 84s (1m 24s). 4:15 - 1:24 = 2:51.',
  },
  {
    domain: 'speed',
    domainLabel: 'Tactical Speed',
    prompt: 'Which sequence represents a legal Knight fork attacking both a King on e8 and a Queen on a8 simultaneously?',
    subtext: 'Locate the single square that attacks both e8 and a8.',
    options: [
      { label: 'c7' },
      { label: 'c6' },
      { label: 'd6' },
      { label: 'b6' },
    ],
    correctIndex: 0,
    explanation: 'From c7, a Knight jumps (+2, +1) to e8 and (-2, +1) to a8 simultaneously!',
  },
  {
    domain: 'speed',
    domainLabel: 'Tactical Speed',
    prompt: 'In a 6-player round-robin chess tournament where every player faces every other player once, how many total games are played?',
    subtext: 'Combinatorial tournament calculation.',
    options: [
      { label: '15 games' },
      { label: '30 games' },
      { label: '12 games' },
      { label: '18 games' },
    ],
    correctIndex: 0,
    explanation: 'n(n - 1) / 2 = 6 × 5 / 2 = 15 unique pairings.',
  },
];

function randomizeOptions(q: Omit<IqQuestion, 'id'>, id: string): IqQuestion {
  const indexed = q.options.map((opt, idx) => ({ opt, isCorrect: idx === q.correctIndex }));
  const mixed = shuffle(indexed);
  return {
    ...q,
    id,
    options: mixed.map((m) => m.opt),
    correctIndex: mixed.findIndex((m) => m.isCorrect),
  };
}

export function generateIqSession(): IqQuestion[] {
  const spatial = shuffle(VERIFIED_SPATIAL_POOL).slice(0, 3).map((q, i) => randomizeOptions(q, `sp_${i}`));
  const matrix1 = makeMatrixQuestion('mat_0', 0);
  const matrix2 = makeMatrixQuestion('mat_1', 1);
  const logicText = shuffle(LOGIC_TEXT_POOL).slice(0, 1).map((q, i) => randomizeOptions(q, `lg_${i}`));
  const memory1 = makeMemoryQuestion('mem_0', Math.floor(Math.random() * 2));
  const memory2 = makeMemoryQuestion('mem_1', 2 + Math.floor(Math.random() * 2));
  const speed = shuffle(SPEED_POOL).slice(0, 2).map((q, i) => randomizeOptions(q, `spd_${i}`));

  // Balanced 10-question cognitive battery alternating domains to prevent fatigue
  return [
    spatial[0],
    matrix1,
    memory1,
    speed[0],
    spatial[1],
    logicText[0],
    memory2,
    matrix2,
    speed[1],
    spatial[2],
  ];
}
