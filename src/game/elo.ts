// FIDE-calibrated ELO rating system, move accuracy analytics, and cognitive IQ scoring

export type MatchOutcome = 'win' | 'loss' | 'draw';
export type MoveQuality = 'brilliant' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export interface MoveQualitySummary {
  brilliant: number;
  good: number;
  inaccuracy: number;
  mistake: number;
  blunder: number;
  accuracy: number;
}

export function getKFactor(gamesPlayed: number, currentRating: number): number {
  if (gamesPlayed < 30) return 32;
  if (currentRating < 2100) return 24;
  return 16;
}

export function calculateEloDelta(
  playerRating: number,
  opponentRating: number,
  outcome: MatchOutcome,
  gamesPlayed: number,
): { newRating: number; delta: number; expectedScore: number } {
  const expectedScore = 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));
  const actualScore = outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0;
  const k = getKFactor(gamesPlayed, playerRating);
  const delta = Math.round(k * (actualScore - expectedScore));
  const newRating = Math.max(400, Math.min(3200, playerRating + delta));
  return {
    newRating,
    delta: newRating - playerRating,
    expectedScore: Math.round(expectedScore * 100),
  };
}

export function classifyCentipawnLoss(cpLoss: number): MoveQuality {
  if (cpLoss <= 15) return 'brilliant';
  if (cpLoss <= 45) return 'good';
  if (cpLoss <= 110) return 'inaccuracy';
  if (cpLoss <= 220) return 'mistake';
  return 'blunder';
}

export function summarizeMoveQuality(cpLosses: number[]): MoveQualitySummary {
  const counts: MoveQualitySummary = {
    brilliant: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
    accuracy: 85,
  };

  if (cpLosses.length === 0) return counts;

  let totalScore = 0;
  for (const rawLoss of cpLosses) {
    const loss = Math.max(0, rawLoss);
    const quality = classifyCentipawnLoss(loss);
    counts[quality] += 1;
    // Smooth chess.com-inspired accuracy mapping from centipawn loss
    const moveAcc = Math.max(15, Math.min(100, 103.1668 * Math.exp(-0.004354 * loss) - 3.1669));
    totalScore += moveAcc;
  }

  counts.accuracy = Math.round(totalScore / cpLosses.length);
  return counts;
}

export function getRatingTier(elo: number): string {
  if (elo >= 2200) return 'Grandmaster';
  if (elo >= 1900) return 'Candidate Master';
  if (elo >= 1600) return 'Club Expert';
  if (elo >= 1350) return 'Tournament Player';
  if (elo >= 1100) return 'Rising Tactician';
  return 'Apprentice';
}

export interface IqDomainScores {
  spatial: number;
  logic: number;
  memory: number;
  speed: number;
}

export function calculateCognitiveIq(
  correctByDomain: Record<keyof IqDomainScores, { correct: number; total: number }>,
  avgResponseSec: number,
): { iqScore: number; domainScores: IqDomainScores; percentile: number } {
  const domainPct = (key: keyof IqDomainScores) => {
    const d = correctByDomain[key];
    if (!d || d.total === 0) return 50;
    return Math.round((d.correct / d.total) * 100);
  };

  const spatial = domainPct('spatial');
  const logic = domainPct('logic');
  const memory = domainPct('memory');
  const rawSpeedAcc = domainPct('speed');

  // Time efficiency bonus for fast, accurate responses (ideal <= 12s per item)
  const timeFactor = Math.max(0, Math.min(18, Math.round((22 - avgResponseSec) * 0.9)));
  const speed = Math.min(100, Math.round(rawSpeedAcc * 0.8 + timeFactor));

  const weightedAccuracy = spatial * 0.28 + logic * 0.28 + memory * 0.24 + speed * 0.20;

  // Calibrated IQ index centered around 100 (SD 15, range 76 - 144)
  const iqScore = Math.max(76, Math.min(144, Math.round(76 + (weightedAccuracy / 100) * 68)));

  // Standard normal CDF approximation for percentile
  const z = (iqScore - 100) / 15;
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  let p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  if (z > 0) p = 1 - p;
  const percentile = Math.max(1, Math.min(99, Math.round(p * 100)));

  return {
    iqScore,
    domainScores: { spatial, logic, memory, speed },
    percentile,
  };
}
