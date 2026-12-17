import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Brain, CheckCircle2, Clock, Play, TrendingUp, Trophy, X } from 'lucide-react';
import { calculateCognitiveIq, getRatingTier } from '../game/elo';
import { generateIqSession, type IqDomain, type IqQuestion, type MatrixCell } from '../game/iqBank';
import { chessSound } from '../game/sound';
import type { PlayerProfile, StoredIqTestResult, StoredMatchRecord } from '../services/persistence';

interface AnalyticsIqModalProps {
  open: boolean;
  initialTab: 'stats' | 'iq';
  profile: PlayerProfile;
  matches: StoredMatchRecord[];
  iqTests: StoredIqTestResult[];
  isSignedIn: boolean;
  onClose: () => void;
  onCompleteIqTest: (result: Omit<StoredIqTestResult, 'id' | 'userId' | 'createdAtMs'>) => Promise<void>;
}

function MatrixCellSvg({ cell }: { cell: MatrixCell }) {
  const positions: [number, number][] =
    cell.count === 1
      ? [[40, 40]]
      : cell.count === 2
        ? [[27, 40], [53, 40]]
        : [[40, 24], [25, 52], [55, 52]];

  const fill = cell.filled ? '#D4A853' : 'none';
  const stroke = '#F5DC93';

  return (
    <svg viewBox="0 0 80 80" className="w-full h-full">
      {positions.map(([cx, cy], i) => (
        <g key={i} transform={`rotate(${cell.rotation} ${cx} ${cy})`}>
          {cell.shape === 'circle' && (
            <circle cx={cx} cy={cy} r={cell.count === 1 ? 16 : 10.5} fill={fill} stroke={stroke} strokeWidth="2.4" />
          )}
          {cell.shape === 'square' && (
            <rect
              x={cx - (cell.count === 1 ? 14 : 9.5)}
              y={cy - (cell.count === 1 ? 14 : 9.5)}
              width={cell.count === 1 ? 28 : 19}
              height={cell.count === 1 ? 28 : 19}
              rx="2"
              fill={fill}
              stroke={stroke}
              strokeWidth="2.4"
            />
          )}
          {cell.shape === 'triangle' && (
            <polygon
              points={
                cell.count === 1
                  ? `${cx},${cy - 17} ${cx + 16},${cy + 13} ${cx - 16},${cy + 13}`
                  : `${cx},${cy - 11} ${cx + 10.5},${cy + 9} ${cx - 10.5},${cy + 9}`
              }
              fill={fill}
              stroke={stroke}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          )}
          {cell.shape === 'diamond' && (
            <polygon
              points={
                cell.count === 1
                  ? `${cx},${cy - 17} ${cx + 15},${cy} ${cx},${cy + 17} ${cx - 15},${cy}`
                  : `${cx},${cy - 11.5} ${cx + 10},${cy} ${cx},${cy + 11.5} ${cx - 10},${cy}`
              }
              fill={fill}
              stroke={stroke}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          )}
        </g>
      ))}
    </svg>
  );
}

function TrendLineSvg({
  values,
  color,
  minBound,
  maxBound,
  unit,
}: {
  values: number[];
  color: string;
  minBound: number;
  maxBound: number;
  unit: string;
}) {
  if (values.length === 0) {
    return (
      <div className="h-36 flex items-center justify-center text-xs text-[#7E8899] bg-[#0B0E14] rounded-xl border border-white/6">
        Complete at least 1 session to plot your progression curve.
      </div>
    );
  }

  const pts = values.length === 1 ? [values[0], values[0]] : values;
  const minVal = Math.min(minBound, ...pts) - 10;
  const maxVal = Math.max(maxBound, ...pts) + 10;
  const range = Math.max(1, maxVal - minVal);

  const w = 440;
  const h = 132;
  const padX = 20;
  const padY = 16;

  const coords = pts.map((v, i) => {
    const x = padX + (i / (pts.length - 1)) * (w - padX * 2);
    const y = h - padY - ((v - minVal) / range) * (h - padY * 2);
    return { x, y, v };
  });

  const pathD = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaD = `${pathD} L ${coords[coords.length - 1].x.toFixed(1)} ${h - padY} L ${coords[0].x.toFixed(1)} ${h - padY} Z`;

  return (
    <div className="rounded-xl bg-[#0B0E14] border border-white/8 p-3">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-32 overflow-visible">
        <defs>
          <linearGradient id={`grad-${unit}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((r) => (
          <line
            key={r}
            x1={padX}
            y1={padY + r * (h - padY * 2)}
            x2={w - padX}
            y2={padY + r * (h - padY * 2)}
            stroke="rgba(255,255,255,0.06)"
            strokeDasharray="3 4"
          />
        ))}
        <path d={areaD} fill={`url(#grad-${unit})`} />
        <path d={pathD} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {coords.map((c, idx) => (
          <g key={idx}>
            <circle cx={c.x} cy={c.y} r="3.6" fill="#0B0E14" stroke={color} strokeWidth="2.2" />
            {(idx === 0 || idx === coords.length - 1) && (
              <text
                x={c.x}
                y={c.y - 9}
                textAnchor="middle"
                fill="#D6DCE6"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {c.v}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export function AnalyticsIqModal({
  open,
  initialTab,
  profile,
  matches,
  iqTests,
  isSignedIn,
  onClose,
  onCompleteIqTest,
}: AnalyticsIqModalProps) {
  const [tab, setTab] = useState<'stats' | 'iq'>(initialTab);

  // Interactive IQ Test runner state
  const [testPhase, setTestPhase] = useState<'overview' | 'running' | 'result'>('overview');
  const [questions, setQuestions] = useState<IqQuestion[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [qStartTime, setQStartTime] = useState(0);
  const [responseTimes, setResponseTimes] = useState<number[]>([]);
  const [answers, setAnswers] = useState<{ domain: IqDomain; correct: boolean }[]>([]);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [memoryVisible, setMemoryVisible] = useState(true);
  const [latestResult, setLatestResult] = useState<Omit<StoredIqTestResult, 'id' | 'userId' | 'createdAtMs'> | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  const currentQuestion = questions[qIndex] ?? null;

  // Handle working memory 3.4s flash countdown
  useEffect(() => {
    if (testPhase !== 'running' || !currentQuestion?.memoryFlashSquares) {
      setMemoryVisible(false);
      return;
    }
    setMemoryVisible(true);
    const timer = window.setTimeout(() => {
      setMemoryVisible(false);
    }, 3400);
    return () => clearTimeout(timer);
  }, [testPhase, qIndex, currentQuestion]);

  const eloSeries = useMemo(() => {
    const ordered = [...matches].reverse();
    if (ordered.length === 0) return [profile.elo];
    return [ordered[0].eloBefore, ...ordered.map((m) => m.eloAfter)];
  }, [matches, profile.elo]);

  const iqSeries = useMemo(() => {
    return [...iqTests].reverse().map((t) => t.iqScore);
  }, [iqTests]);

  const iqDeltaSinceFirst = useMemo(() => {
    if (iqSeries.length < 2) return null;
    return iqSeries[iqSeries.length - 1] - iqSeries[0];
  }, [iqSeries]);

  if (!open) return null;

  const startIqAssessment = () => {
    const qs = generateIqSession();
    setQuestions(qs);
    setQIndex(0);
    setAnswers([]);
    setResponseTimes([]);
    setSelectedOpt(null);
    setQStartTime(performance.now());
    setTestPhase('running');
  };

  const handleSelectOption = async (optIdx: number) => {
    if (!currentQuestion || selectedOpt !== null) return;
    setSelectedOpt(optIdx);
    const elapsedSec = Math.max(0.8, (performance.now() - qStartTime) / 1000);
    const isCorrect = optIdx === currentQuestion.correctIndex;
    chessSound.playIqAnswer(isCorrect);

    const nextAnswers = [...answers, { domain: currentQuestion.domain, correct: isCorrect }];
    const nextTimes = [...responseTimes, elapsedSec];
    setAnswers(nextAnswers);
    setResponseTimes(nextTimes);

    window.setTimeout(async () => {
      if (qIndex + 1 < questions.length) {
        setQIndex(qIndex + 1);
        setSelectedOpt(null);
        setQStartTime(performance.now());
      } else {
        // Compute final Cognitive IQ Index & persist
        const domainMap: Record<IqDomain, { correct: number; total: number }> = {
          spatial: { correct: 0, total: 0 },
          logic: { correct: 0, total: 0 },
          memory: { correct: 0, total: 0 },
          speed: { correct: 0, total: 0 },
        };
        let totalCorrect = 0;
        for (const a of nextAnswers) {
          domainMap[a.domain].total += 1;
          if (a.correct) {
            domainMap[a.domain].correct += 1;
            totalCorrect += 1;
          }
        }
        const avgSec = nextTimes.reduce((s, v) => s + v, 0) / nextTimes.length;
        const calc = calculateCognitiveIq(domainMap, avgSec);
        const payload: Omit<StoredIqTestResult, 'id' | 'userId' | 'createdAtMs'> = {
          iqScore: calc.iqScore,
          percentile: calc.percentile,
          spatialScore: calc.domainScores.spatial,
          logicScore: calc.domainScores.logic,
          memoryScore: calc.domainScores.memory,
          speedScore: calc.domainScores.speed,
          correctCount: totalCorrect,
          totalQuestions: questions.length,
          avgResponseSec: Math.round(avgSec * 10) / 10,
          eloAtTest: profile.elo,
        };
        setLatestResult(payload);
        setTestPhase('result');
        await onCompleteIqTest(payload);
      }
    }, 950);
  };

  const winRate =
    profile.gamesPlayed > 0 ? Math.round((profile.wins / profile.gamesPlayed) * 100) : 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#10151E] border border-white/12 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            {tab === 'stats' ? (
              <BarChart3 className="w-5 h-5 text-[#D4A853]" />
            ) : (
              <Brain className="w-5 h-5 text-[#C4B5FD]" />
            )}
            <div>
              <h2 className="font-display text-lg font-semibold text-[#F4EFE6]">
                Performance Analytics &amp; Cognitive IQ
              </h2>
              <p className="text-xs text-[#9BA4B4]">
                {isSignedIn ? 'Synced to Firebase Cloud' : 'Local Guest Profile (Sign in with Google to sync across devices)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close analytics modal"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#9BA4B4] hover:text-white hover:bg-white/8 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-white/6 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setTab('stats');
              setTestPhase('overview');
            }}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'stats'
                ? 'bg-[#D4A853] text-[#0B0E14]'
                : 'bg-[#161C28] text-[#A9B2C1] hover:text-white'
            }`}
          >
            ELO Rating &amp; Match History
          </button>
          <button
            type="button"
            onClick={() => setTab('iq')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'iq'
                ? 'bg-[#D4A853] text-[#0B0E14]'
                : 'bg-[#161C28] text-[#A9B2C1] hover:text-white'
            }`}
          >
            Cognitive IQ Assessment &amp; Growth
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {tab === 'stats' && (
            <>
              {/* 4-column KPI Strip */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-xl bg-[#151B26] border border-white/8 p-4">
                  <div className="text-xs text-[#9BA4B4]">Current ELO</div>
                  <div className="font-mono-num text-2xl font-bold text-[#F5DC93] mt-1">{profile.elo}</div>
                  <div className="text-[11px] text-[#8B95A6] mt-0.5">{getRatingTier(profile.elo)}</div>
                </div>
                <div className="rounded-xl bg-[#151B26] border border-white/8 p-4">
                  <div className="text-xs text-[#9BA4B4]">Peak ELO</div>
                  <div className="font-mono-num text-2xl font-bold text-[#F4EFE6] mt-1">{profile.peakElo}</div>
                  <div className="text-[11px] text-[#8B95A6] mt-0.5 font-mono-num">
                    {profile.gamesPlayed} matches
                  </div>
                </div>
                <div className="rounded-xl bg-[#151B26] border border-white/8 p-4">
                  <div className="text-xs text-[#9BA4B4]">Win Rate</div>
                  <div className="font-mono-num text-2xl font-bold text-[#6EE7B7] mt-1">{winRate}%</div>
                  <div className="text-[11px] text-[#8B95A6] mt-0.5 font-mono-num">
                    {profile.wins}W · {profile.draws}D · {profile.losses}L
                  </div>
                </div>
                <div className="rounded-xl bg-[#151B26] border border-white/8 p-4">
                  <div className="text-xs text-[#9BA4B4]">Avg Move Accuracy</div>
                  <div className="font-mono-num text-2xl font-bold text-[#93C5FD] mt-1">
                    {profile.avgAccuracy > 0 ? `${profile.avgAccuracy}%` : '—'}
                  </div>
                  <div className="text-[11px] text-[#8B95A6] mt-0.5 font-mono-num">
                    Best Streak: {profile.bestWinStreak}
                  </div>
                </div>
              </div>

              {/* ELO Curve */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#F4EFE6] flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#D4A853]" />
                    <span>FIDE ELO Progression</span>
                  </h3>
                  <span className="text-xs text-[#8B95A6] font-mono-num">
                    K-factor adaptive · {matches.length} logged matches
                  </span>
                </div>
                <TrendLineSvg
                  values={eloSeries}
                  color="#D4A853"
                  minBound={1100}
                  maxBound={1350}
                  unit="elo"
                />
              </div>

              {/* Match History Table */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-[#F4EFE6]">Recent Match Ledger</h3>
                {matches.length === 0 ? (
                  <div className="py-8 text-center rounded-xl bg-[#0B0E14] border border-white/6 text-xs text-[#8B95A6]">
                    No completed matches yet. Finish a rated game against the engine or online opponent to calculate your ELO delta.
                  </div>
                ) : (
                  <div className="rounded-xl border border-white/8 overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#151B26] text-[#9BA4B4]">
                        <tr>
                          <th className="py-2.5 px-4 font-medium">Opponent</th>
                          <th className="py-2.5 px-3 font-medium">Result</th>
                          <th className="py-2.5 px-3 font-medium">ELO Change</th>
                          <th className="py-2.5 px-3 font-medium">Accuracy</th>
                          <th className="py-2.5 px-4 font-medium text-right">Moves</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/6 bg-[#0C1017]">
                        {matches.slice(0, 12).map((m) => (
                          <tr key={m.id} className="hover:bg-white/[0.02]">
                            <td className="py-2.5 px-4">
                              <div className="font-medium text-[#F4EFE6]">{m.opponentName}</div>
                              <div className="text-[11px] text-[#7E8899] font-mono-num">
                                {m.opponentElo} ELO · {m.termination}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 capitalize font-semibold">
                              <span
                                className={
                                  m.outcome === 'win'
                                    ? 'text-[#6EE7B7]'
                                    : m.outcome === 'loss'
                                      ? 'text-[#FCA5A5]'
                                      : 'text-[#D6DCE6]'
                                }
                              >
                                {m.outcome}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono-num">
                              <span className="text-[#F4EFE6]">{m.eloAfter}</span>{' '}
                              <span
                                className={
                                  m.eloDelta > 0
                                    ? 'text-[#6EE7B7]'
                                    : m.eloDelta < 0
                                      ? 'text-[#FCA5A5]'
                                      : 'text-[#8B95A6]'
                                }
                              >
                                ({m.eloDelta >= 0 ? `+${m.eloDelta}` : m.eloDelta})
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono-num text-[#93C5FD]">{m.accuracy}%</td>
                            <td className="py-2.5 px-4 font-mono-num text-right text-[#9BA4B4]">
                              {Math.ceil(m.movesCount / 2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'iq' && testPhase === 'overview' && (
            <>
              {/* Cognitive IQ Hero Card */}
              <div className="rounded-2xl bg-[#151B26] border border-white/10 p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#C4B5FD]">
                    Chess-Linked Cognitive Benchmark · 10 Timed Items
                  </div>
                  <h3 className="font-display text-xl text-[#F4EFE6]">Measure Your Cognitive Growth</h3>
                  <p className="text-xs sm:text-sm text-[#B4BDCB] max-w-xl leading-relaxed">
                    Evaluates Spatial Board Visualization, Raven-Style Visual Matrix Logic, Working Memory Sequence Recall, and Tactical Processing Speed to track cognitive improvement alongside your Chess ELO over time.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={startIqAssessment}
                  className="px-5 py-3 rounded-xl bg-[#D4A853] hover:bg-[#E2BC6B] text-[#0B0E14] font-bold text-sm flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4" />
                  <span>Start IQ Test</span>
                </button>
              </div>

              {/* IQ KPI Row */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-[#151B26] border border-white/8 p-4">
                  <div className="text-xs text-[#9BA4B4]">Latest Cognitive IQ</div>
                  <div className="font-mono-num text-2xl font-bold text-[#C4B5FD] mt-1">
                    {profile.latestIq > 0 ? profile.latestIq : '—'}
                  </div>
                  <div className="text-[11px] text-[#8B95A6] mt-0.5">
                    {iqTests[0] ? `Top ${100 - iqTests[0].percentile}% estimate` : 'Take your baseline test'}
                  </div>
                </div>
                <div className="rounded-xl bg-[#151B26] border border-white/8 p-4">
                  <div className="text-xs text-[#9BA4B4]">Peak IQ Index</div>
                  <div className="font-mono-num text-2xl font-bold text-[#F4EFE6] mt-1">
                    {profile.peakIq > 0 ? profile.peakIq : '—'}
                  </div>
                  <div className="text-[11px] text-[#8B95A6] mt-0.5 font-mono-num">
                    {profile.iqTestsTaken} assessments
                  </div>
                </div>
                <div className="rounded-xl bg-[#151B26] border border-white/8 p-4">
                  <div className="text-xs text-[#9BA4B4]">Growth Since Baseline</div>
                  <div
                    className={`font-mono-num text-2xl font-bold mt-1 ${
                      iqDeltaSinceFirst === null
                        ? 'text-[#8B95A6]'
                        : iqDeltaSinceFirst >= 0
                          ? 'text-[#6EE7B7]'
                          : 'text-[#FCA5A5]'
                    }`}
                  >
                    {iqDeltaSinceFirst === null
                      ? '—'
                      : iqDeltaSinceFirst >= 0
                        ? `+${iqDeltaSinceFirst}`
                        : iqDeltaSinceFirst}
                  </div>
                  <div className="text-[11px] text-[#8B95A6] mt-0.5">IQ points delta</div>
                </div>
              </div>

              {/* Cognitive Improvement Over Time Chart */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#F4EFE6]">Cognitive IQ Progression Over Time</h3>
                  <span className="text-xs text-[#8B95A6] font-mono-num">Scale 76 – 144 (mean 100)</span>
                </div>
                <TrendLineSvg
                  values={iqSeries}
                  color="#A78BFA"
                  minBound={85}
                  maxBound={135}
                  unit="iq"
                />
              </div>

              {/* Past Assessments List */}
              {iqTests.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-[#F4EFE6]">Assessment History</h3>
                  <div className="space-y-2">
                    {iqTests.slice(0, 8).map((t) => (
                      <div
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#0C1017] border border-white/8 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-mono-num text-lg font-bold text-[#C4B5FD]">{t.iqScore}</span>
                          <div>
                            <div className="text-[#F4EFE6] font-medium">
                              {t.correctCount}/{t.totalQuestions} Correct · Avg {t.avgResponseSec}s
                            </div>
                            <div className="text-[11px] text-[#8B95A6] font-mono-num">
                              Chess ELO at test: {t.eloAtTest}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 font-mono-num text-[11px] text-[#A9B2C1]">
                          <span>Spatial {t.spatialScore}%</span>
                          <span>·</span>
                          <span>Logic {t.logicScore}%</span>
                          <span>·</span>
                          <span>Memory {t.memoryScore}%</span>
                          <span>·</span>
                          <span>Speed {t.speedScore}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'iq' && testPhase === 'running' && currentQuestion && (
            <div className="max-w-2xl mx-auto space-y-5">
              {/* Progress Bar */}
              <div className="flex items-center justify-between text-xs text-[#9BA4B4]">
                <span className="font-medium text-[#C4B5FD]">{currentQuestion.domainLabel}</span>
                <span className="font-mono-num flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#D4A853]" />
                  Question {qIndex + 1} / {questions.length}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[#19202D] overflow-hidden">
                <div
                  className="h-full bg-[#D4A853] transition-all duration-300"
                  style={{ width: `${((qIndex + 1) / questions.length) * 100}%` }}
                />
              </div>

              {/* Prompt */}
              <div className="space-y-1">
                <h3 className="text-base sm:text-lg font-semibold text-[#F4EFE6] leading-snug">
                  {currentQuestion.prompt}
                </h3>
                {currentQuestion.subtext && (
                  <p className="text-xs text-[#9BA4B4]">{currentQuestion.subtext}</p>
                )}
              </div>

              {/* Raven-Style 3x3 Visual Pattern Matrix */}
              {currentQuestion.matrix && (
                <div className="grid grid-cols-3 gap-2 max-w-[270px] mx-auto p-3 rounded-2xl bg-[#0A0D14] border border-white/10">
                  {currentQuestion.matrix.map((cell, idx) => (
                    <div
                      key={idx}
                      className={`aspect-square rounded-lg border flex items-center justify-center p-1 ${
                        cell === null
                          ? 'border-[#D4A853]/70 bg-[#D4A853]/10 text-[#F5DC93] font-mono-num text-xl font-bold'
                          : 'border-white/10 bg-[#141A24]'
                      }`}
                    >
                      {cell ? <MatrixCellSvg cell={cell} /> : '?'}
                    </div>
                  ))}
                </div>
              )}

              {/* Working Memory 4x4 Coordinate Flash Grid */}
              {currentQuestion.memoryFlashSquares && (
                <div className="max-w-[240px] mx-auto space-y-2 text-center">
                  <div className="grid grid-cols-4 gap-1.5 p-2.5 rounded-2xl bg-[#0A0D14] border border-white/10">
                    {['4', '3', '2', '1'].map((rank) =>
                      ['a', 'b', 'c', 'd'].map((file) => {
                        const sq = `${file}${rank}`;
                        const orderIdx = currentQuestion.memoryFlashSquares!.indexOf(sq);
                        const lit = memoryVisible && orderIdx !== -1;
                        return (
                          <div
                            key={sq}
                            className={`aspect-square rounded-lg flex flex-col items-center justify-center font-mono-num text-xs border transition-colors ${
                              lit
                                ? 'bg-[#D4A853] border-[#F5DC93] text-[#0B0E14] font-bold'
                                : 'bg-[#151B26] border-white/8 text-[#697487]'
                            }`}
                          >
                            <span>{lit ? orderIdx + 1 : sq}</span>
                          </div>
                        );
                      }),
                    )}
                  </div>
                  <p className="text-[11px] text-[#9BA4B4]">
                    {memoryVisible ? 'Memorize the numbered order (1 → 4)...' : 'Pattern hidden — select the exact sequence below.'}
                  </p>
                </div>
              )}

              {/* Answer Options */}
              <div className="grid sm:grid-cols-2 gap-3">
                {currentQuestion.options.map((opt, idx) => {
                  const isChosen = selectedOpt === idx;
                  const isCorrect = idx === currentQuestion.correctIndex;
                  let btnStyle = 'bg-[#151B26] border-white/10 hover:border-[#D4A853]/60 text-[#F4EFE6]';
                  if (selectedOpt !== null) {
                    if (isCorrect) btnStyle = 'bg-[#10B981]/20 border-[#10B981] text-[#A7F3D0]';
                    else if (isChosen) btnStyle = 'bg-[#DC2626]/20 border-[#DC2626] text-[#FCA5A5]';
                    else btnStyle = 'bg-[#121720] border-white/6 text-[#697487]';
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={selectedOpt !== null || (Boolean(currentQuestion.memoryFlashSquares) && memoryVisible)}
                      onClick={() => handleSelectOption(idx)}
                      className={`p-3.5 rounded-xl border text-left transition-all flex items-center gap-3 disabled:cursor-not-allowed ${btnStyle}`}
                    >
                      {opt.matrixCell ? (
                        <>
                          <div className="w-14 h-14 rounded-lg bg-[#0B0E14] border border-white/10 p-1 shrink-0">
                            <MatrixCellSvg cell={opt.matrixCell} />
                          </div>
                          <span className="text-sm font-semibold">{opt.label}</span>
                        </>
                      ) : (
                        <>
                          <span className="w-6 h-6 rounded-md bg-white/8 flex items-center justify-center font-mono-num text-xs shrink-0">
                            {String.fromCharCode(65 + idx)}
                          </span>
                          <span className="text-sm font-medium">{opt.label}</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedOpt !== null && (
                <div className="p-3.5 rounded-xl bg-[#151B26] border border-white/10 text-xs text-[#C8D0DC]">
                  {currentQuestion.explanation}
                </div>
              )}
            </div>
          )}

          {tab === 'iq' && testPhase === 'result' && latestResult && (
            <div className="max-w-xl mx-auto text-center space-y-6 py-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#6EE7B7]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Cognitive Assessment Saved</span>
              </div>

              <div className="space-y-1">
                <div className="text-xs text-[#9BA4B4]">Calibrated Cognitive IQ Index</div>
                <div className="font-mono-num text-6xl font-bold text-[#F5DC93]">{latestResult.iqScore}</div>
                <div className="text-xs text-[#B8C0CC] font-mono-num">
                  Estimated {latestResult.percentile}th Percentile · {latestResult.correctCount}/{latestResult.totalQuestions} Accurate · Avg {latestResult.avgResponseSec}s
                </div>
              </div>

              {/* 4-Domain Score Breakdown */}
              <div className="grid grid-cols-2 gap-3 text-left">
                {[
                  { label: 'Spatial Visualization', score: latestResult.spatialScore, color: '#D4A853' },
                  { label: 'Matrix & Pattern Logic', score: latestResult.logicScore, color: '#A78BFA' },
                  { label: 'Working Memory', score: latestResult.memoryScore, color: '#34D399' },
                  { label: 'Tactical Speed', score: latestResult.speedScore, color: '#60A5FA' },
                ].map((d) => (
                  <div key={d.label} className="rounded-xl bg-[#151B26] border border-white/8 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#C8D0DC] font-medium">{d.label}</span>
                      <span className="font-mono-num font-bold text-[#F4EFE6]">{d.score}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#0A0D14] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${d.score}%`, backgroundColor: d.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setTestPhase('overview')}
                  className="px-5 py-2.5 rounded-xl bg-[#D4A853] hover:bg-[#E2BC6B] text-[#0B0E14] font-bold text-sm flex items-center gap-2 transition-colors"
                >
                  <Trophy className="w-4 h-4" />
                  <span>View Progress Chart</span>
                </button>
                <button
                  type="button"
                  onClick={startIqAssessment}
                  className="px-5 py-2.5 rounded-xl bg-[#1A212E] hover:bg-[#242E40] text-[#F4EFE6] font-semibold text-sm border border-white/10 transition-colors"
                >
                  Retake Test
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
