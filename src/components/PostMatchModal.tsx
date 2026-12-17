import { Brain, RotateCcw, Trophy } from 'lucide-react';
import type { MatchOutcome, MoveQualitySummary } from '../game/elo';

export interface PostMatchSummary {
  outcome: MatchOutcome;
  termination: string;
  opponentName: string;
  opponentElo: number;
  eloBefore: number;
  eloAfter: number;
  eloDelta: number;
  quality: MoveQualitySummary;
  movesCount: number;
  isRated: boolean;
}

interface PostMatchModalProps {
  summary: PostMatchSummary | null;
  onPlayAgain: () => void;
  onOpenIqTest: () => void;
  onReturnMenu: () => void;
}

export function PostMatchModal({
  summary,
  onPlayAgain,
  onOpenIqTest,
  onReturnMenu,
}: PostMatchModalProps) {
  if (!summary) return null;

  const title =
    summary.outcome === 'win'
      ? 'Victory Secured'
      : summary.outcome === 'draw'
        ? 'Match Drawn'
        : 'Defeat';

  const titleColor =
    summary.outcome === 'win'
      ? 'text-[#F5DC93]'
      : summary.outcome === 'draw'
        ? 'text-[#D6DCE6]'
        : 'text-[#FCA5A5]';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#10151E] border border-white/12 p-6 shadow-2xl space-y-5 text-center">
        <div className="space-y-1">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#D4A853]/15 border border-[#D4A853]/35 text-[#F5DC93] mb-1">
            <Trophy className="w-6 h-6" />
          </div>
          <h2 className={`font-display text-2xl font-bold ${titleColor}`}>{title}</h2>
          <p className="text-xs text-[#9BA4B4]">
            {summary.termination} · vs {summary.opponentName} ({summary.opponentElo} ELO)
          </p>
        </div>

        {/* ELO Delta Card */}
        <div className="rounded-xl bg-[#151B26] border border-white/8 p-4 flex items-center justify-around">
          <div>
            <div className="text-[11px] text-[#9BA4B4]">Updated Rating</div>
            <div className="font-mono-num text-2xl font-bold text-[#F4EFE6] mt-0.5">
              {summary.eloAfter}
            </div>
          </div>
          <div className="h-9 w-px bg-white/10" />
          <div>
            <div className="text-[11px] text-[#9BA4B4]">ELO Change</div>
            <div
              className={`font-mono-num text-2xl font-bold mt-0.5 ${
                summary.eloDelta > 0
                  ? 'text-[#6EE7B7]'
                  : summary.eloDelta < 0
                    ? 'text-[#FCA5A5]'
                    : 'text-[#9BA4B4]'
              }`}
            >
              {summary.isRated
                ? summary.eloDelta >= 0
                  ? `+${summary.eloDelta}`
                  : summary.eloDelta
                : 'Unrated'}
            </div>
          </div>
          <div className="h-9 w-px bg-white/10" />
          <div>
            <div className="text-[11px] text-[#9BA4B4]">Accuracy</div>
            <div className="font-mono-num text-2xl font-bold text-[#93C5FD] mt-0.5">
              {summary.quality.accuracy}%
            </div>
          </div>
        </div>

        {/* Move Classification Breakdown */}
        <div className="grid grid-cols-4 gap-2 text-xs">
          <div className="rounded-lg bg-[#0B0E14] border border-white/6 py-2.5">
            <div className="font-mono-num text-base font-bold text-[#6EE7B7]">{summary.quality.brilliant}</div>
            <div className="text-[10px] text-[#8B95A6] mt-0.5">Optimal</div>
          </div>
          <div className="rounded-lg bg-[#0B0E14] border border-white/6 py-2.5">
            <div className="font-mono-num text-base font-bold text-[#93C5FD]">{summary.quality.good}</div>
            <div className="text-[10px] text-[#8B95A6] mt-0.5">Solid</div>
          </div>
          <div className="rounded-lg bg-[#0B0E14] border border-white/6 py-2.5">
            <div className="font-mono-num text-base font-bold text-[#F5DC93]">
              {summary.quality.inaccuracy + summary.quality.mistake}
            </div>
            <div className="text-[10px] text-[#8B95A6] mt-0.5">Mistakes</div>
          </div>
          <div className="rounded-lg bg-[#0B0E14] border border-white/6 py-2.5">
            <div className="font-mono-num text-base font-bold text-[#FCA5A5]">{summary.quality.blunder}</div>
            <div className="text-[10px] text-[#8B95A6] mt-0.5">Blunders</div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={onPlayAgain}
            className="w-full py-3 rounded-xl bg-[#D4A853] hover:bg-[#E2BC6B] text-[#0B0E14] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Another Match</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenIqTest}
              className="py-2.5 px-3 rounded-xl bg-[#19202D] hover:bg-[#232D40] border border-white/10 text-[#C4B5FD] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Brain className="w-4 h-4" />
              <span>Cognitive IQ Test</span>
            </button>
            <button
              type="button"
              onClick={onReturnMenu}
              className="py-2.5 px-3 rounded-xl bg-[#19202D] hover:bg-[#232D40] border border-white/10 text-[#D6DCE6] text-xs font-semibold transition-colors whitespace-nowrap"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
