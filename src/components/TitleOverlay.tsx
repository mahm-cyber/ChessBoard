import { useState } from 'react';
import {
  BookOpen,
  Brain,
  ChevronRight,
  Crown,
  LogIn,
  LogOut,
  Swords,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BOT_PRESETS, type BotDifficulty } from '../game/chessEngine';
import { getRatingTier } from '../game/elo';
import type { PlayerProfile } from '../services/persistence';

interface TitleOverlayProps {
  profile: PlayerProfile;
  isSignedIn: boolean;
  authLoading: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onStartSolo: (difficulty: BotDifficulty, color: 'w' | 'b', coachEnabled: boolean) => void;
  onStartLocal: () => void;
  onOpenMultiplayer: () => void;
  onOpenGuide: () => void;
  onOpenAnalytics: (tab?: 'stats' | 'iq') => void;
}

export function TitleOverlay({
  profile,
  isSignedIn,
  authLoading,
  muted,
  onToggleMute,
  onSignIn,
  onSignOut,
  onStartSolo,
  onStartLocal,
  onOpenMultiplayer,
  onOpenGuide,
  onOpenAnalytics,
}: TitleOverlayProps) {
  const [difficulty, setDifficulty] = useState<BotDifficulty>('club');
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w');
  const [coachOn, setCoachOn] = useState(true);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 md:p-8">
      {/* Top quiet header row: Account status + Audio toggle */}
      <div className="flex items-center justify-between gap-4 pointer-events-auto">
        <div className="flex items-center gap-3 px-4 py-2 rounded-xl bg-[#0E121A]/90 border border-white/10">
          <div className="text-left">
            <div className="text-sm font-semibold text-[#F4EFE6] leading-tight truncate max-w-[160px] sm:max-w-[220px]">
              {profile.displayName}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#9BA4B4] font-mono-num">
              <span className="text-[#D4A853] font-semibold">{profile.elo} ELO</span>
              <span aria-hidden="true">·</span>
              <span className="font-sans">{getRatingTier(profile.elo)}</span>
              {profile.latestIq > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#34D399]">IQ {profile.latestIq}</span>
                </>
              )}
            </div>
          </div>
          <div className="h-6 w-px bg-white/10 mx-1" />
          {isSignedIn ? (
            <button
              type="button"
              onClick={onSignOut}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#B8C0CC] hover:text-white hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={authLoading}
              onClick={onSignIn}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D4A853]/15 hover:bg-[#D4A853]/25 text-[#E8C574] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{authLoading ? 'Connecting...' : 'Sync with Google'}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="w-10 h-10 rounded-xl bg-[#0E121A]/90 border border-white/10 flex items-center justify-center text-[#D4D9E2] hover:text-[#D4A853] transition-colors"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Main side-anchored Title & Launch Panel leaving 65%+ calm 3D board visibility */}
      <div className="my-auto max-w-[430px] w-full pointer-events-auto">
        <div className="rounded-2xl bg-[#0E121A]/92 border border-white/12 p-6 sm:p-7 shadow-2xl space-y-6">
          {/* Bespoke inline SVG Title Lockup */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-3.5">
              <svg
                viewBox="0 0 48 48"
                className="w-11 h-11 shrink-0"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="goldCrown" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#F5DC93" />
                    <stop offset="55%" stopColor="#D4A853" />
                    <stop offset="100%" stopColor="#9A7228" />
                  </linearGradient>
                </defs>
                <rect x="2" y="2" width="44" height="44" rx="10" fill="#141A24" stroke="url(#goldCrown)" strokeWidth="1.5" />
                <path
                  d="M24 9v6M21 12h6M16 33h16l2.5-11.5L29 25l-5-8.5L19 25l-5.5-3.5L16 33z"
                  fill="none"
                  stroke="url(#goldCrown)"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <line x1="14.5" y1="37.5" x2="33.5" y2="37.5" stroke="url(#goldCrown)" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
              <div>
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-wide text-[#F4EFE6] leading-none">
                  Sovereign Chess
                </h1>
                <p className="text-xs text-[#9BA4B4] mt-1.5">
                  3D Staunton Arena · Multiplayer · ELO &amp; Cognitive IQ
                </p>
              </div>
            </div>
          </div>

          {/* Solo Match Configuration */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between text-xs text-[#9BA4B4]">
              <span className="font-medium text-[#D6DCE6]">Solo Engine Opponent</span>
              <span className="font-mono-num text-[#D4A853]">{BOT_PRESETS[difficulty].elo} ELO</span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#090C11] border border-white/6">
              {(['novice', 'club', 'candidate', 'master'] as BotDifficulty[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDifficulty(lvl)}
                  className={`py-2 px-2 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                    difficulty === lvl
                      ? 'bg-[#1D2432] text-[#F4EFE6] border border-[#D4A853]/40'
                      : 'text-[#8B95A6] hover:text-[#D6DCE6]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#090C11] border border-white/6 flex-1">
                <button
                  type="button"
                  onClick={() => setPlayerColor('w')}
                  className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    playerColor === 'w'
                      ? 'bg-[#F4EFE6] text-[#0B0E14] font-semibold'
                      : 'text-[#8B95A6] hover:text-white'
                  }`}
                >
                  Play White
                </button>
                <button
                  type="button"
                  onClick={() => setPlayerColor('b')}
                  className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    playerColor === 'b'
                      ? 'bg-[#2A3241] text-[#F4EFE6] font-semibold border border-white/15'
                      : 'text-[#8B95A6] hover:text-white'
                  }`}
                >
                  Play Black
                </button>
              </div>

              <button
                type="button"
                onClick={() => setCoachOn((v) => !v)}
                className={`py-2 px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  coachOn
                    ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#6EE7B7]'
                    : 'bg-[#090C11] border-white/8 text-[#8B95A6] hover:text-white'
                }`}
              >
                Coach: {coachOn ? 'On' : 'Off'}
              </button>
            </div>

            {/* Primary Start CTA */}
            <button
              type="button"
              onClick={() => onStartSolo(difficulty, playerColor, coachOn)}
              className="w-full py-3.5 px-5 rounded-xl bg-[#D4A853] hover:bg-[#E2BC6B] active:scale-[0.99] text-[#0B0E14] font-bold text-sm flex items-center justify-between transition-all shadow-lg whitespace-nowrap"
            >
              <span className="flex items-center gap-2.5">
                <Crown className="w-4 h-4" />
                <span>Play Rated Match</span>
              </span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="h-px bg-white/8" />

          {/* Secondary Modes & Suites */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="py-2.5 px-3.5 rounded-xl bg-[#151B26] hover:bg-[#1C2433] border border-white/10 text-[#F4EFE6] text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Swords className="w-4 h-4 text-[#D4A853] shrink-0" />
              <span>Online Match</span>
            </button>

            <button
              type="button"
              onClick={onStartLocal}
              className="py-2.5 px-3.5 rounded-xl bg-[#151B26] hover:bg-[#1C2433] border border-white/10 text-[#F4EFE6] text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Users className="w-4 h-4 text-[#93C5FD] shrink-0" />
              <span>Pass &amp; Play</span>
            </button>

            <button
              type="button"
              onClick={onOpenGuide}
              className="py-2.5 px-3.5 rounded-xl bg-[#151B26] hover:bg-[#1C2433] border border-white/10 text-[#F4EFE6] text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-[#6EE7B7] shrink-0" />
              <span>Beginner Guide</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAnalytics('iq')}
              className="py-2.5 px-3.5 rounded-xl bg-[#151B26] hover:bg-[#1C2433] border border-white/10 text-[#F4EFE6] text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Brain className="w-4 h-4 text-[#C4B5FD] shrink-0" />
              <span>IQ &amp; ELO Stats</span>
            </button>
          </div>
        </div>
      </div>

      {/* Single flat control-hint line */}
      <div className="flex items-center justify-center pointer-events-none">
        <p className="text-xs text-[#9BA4B4] bg-[#0E121A]/82 px-4 py-1.5 rounded-lg border border-white/8">
          Click Piece to Move · Drag to Orbit · Scroll to Zoom · Press H to Toggle Controls
        </p>
      </div>
    </div>
  );
}
