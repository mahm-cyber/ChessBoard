import { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  Flag,
  Handshake,
  Home,
  Lightbulb,
  Palette,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CoachHint } from '../game/chessEngine';
import type { CameraPreset } from '../three/ChessScene3D';
import { BOARD_THEMES, type BoardThemeId } from '../three/textures';

interface GameHudProps {
  mode: 'solo' | 'multiplayer' | 'local';
  roomCode?: string | null;
  turn: 'w' | 'b';
  playerColor: 'w' | 'b';
  whiteName: string;
  whiteElo: number;
  blackName: string;
  blackElo: number;
  whiteTimeSec: number;
  blackTimeSec: number;
  materialAdvantage: number; // + favors white, - favors black
  inCheck: boolean;
  botThinking: boolean;
  moveCount: number;
  lastSan: string | null;
  coachEnabled: boolean;
  activeHint: CoachHint | null;
  pendingPromotion: { from: string; to: string; color: 'w' | 'b' } | null;
  incomingDrawOffer: boolean;
  themeId: BoardThemeId;
  cameraPreset: CameraPreset;
  muted: boolean;
  dockCollapsed: boolean;
  onToggleDock: () => void;
  onSelectPromotion: (piece: 'q' | 'r' | 'b' | 'n') => void;
  onCancelPromotion: () => void;
  onRequestHint: () => void;
  onToggleCoach: () => void;
  onUndo: () => void;
  onResign: () => void;
  onOfferDraw: () => void;
  onDeclineDraw: () => void;
  onSelectCamera: (preset: CameraPreset) => void;
  onSelectTheme: (theme: BoardThemeId) => void;
  onToggleMute: () => void;
  onOpenGuide: () => void;
  onOpenAnalytics: () => void;
  onReturnHome: () => void;
}

function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function GameHud({
  mode,
  roomCode,
  turn,
  playerColor,
  whiteName,
  whiteElo,
  blackName,
  blackElo,
  whiteTimeSec,
  blackTimeSec,
  materialAdvantage,
  inCheck,
  botThinking,
  moveCount,
  lastSan,
  coachEnabled,
  activeHint,
  pendingPromotion,
  incomingDrawOffer,
  themeId,
  cameraPreset,
  muted,
  dockCollapsed,
  onToggleDock,
  onSelectPromotion,
  onCancelPromotion,
  onRequestHint,
  onToggleCoach,
  onUndo,
  onResign,
  onOfferDraw,
  onDeclineDraw,
  onSelectCamera,
  onSelectTheme,
  onToggleMute,
  onOpenGuide,
  onOpenAnalytics,
  onReturnHome,
}: GameHudProps) {
  const [subMenu, setSubMenu] = useState<'none' | 'camera' | 'theme'>('none');

  const topIsBlack = playerColor === 'w';
  const topPlayer = topIsBlack
    ? { name: blackName, elo: blackElo, time: blackTimeSec, active: turn === 'b', adv: materialAdvantage < 0 ? -materialAdvantage : 0, color: 'b' as const }
    : { name: whiteName, elo: whiteElo, time: whiteTimeSec, active: turn === 'w', adv: materialAdvantage > 0 ? materialAdvantage : 0, color: 'w' as const };

  const bottomPlayer = topIsBlack
    ? { name: whiteName, elo: whiteElo, time: whiteTimeSec, active: turn === 'w', adv: materialAdvantage > 0 ? materialAdvantage : 0, color: 'w' as const }
    : { name: blackName, elo: blackElo, time: blackTimeSec, active: turn === 'b', adv: materialAdvantage < 0 ? -materialAdvantage : 0, color: 'b' as const };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* Top Perimeter Status Strip: Compact player plaques + Center turn indicator */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Bottom Player (You / White) */}
        <div
          className={`pointer-events-auto flex items-center gap-3 px-3.5 py-2 rounded-xl bg-[#0E121A]/90 border transition-colors ${
            bottomPlayer.active ? 'border-[#D4A853]/70' : 'border-white/10'
          }`}
        >
          <span
            className={`w-3.5 h-3.5 rounded-sm border shrink-0 ${
              bottomPlayer.color === 'w'
                ? 'bg-[#F4EFE6] border-[#D4A853]/50'
                : 'bg-[#1F242E] border-white/25'
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-semibold text-[#F4EFE6] truncate max-w-[115px] sm:max-w-[160px]">
                {bottomPlayer.name}
              </span>
              {bottomPlayer.adv > 0 && (
                <span className="text-xs font-mono-num text-[#6EE7B7]">+{bottomPlayer.adv}</span>
              )}
            </div>
            <div className="text-[11px] font-mono-num text-[#9BA4B4]">{bottomPlayer.elo} ELO</div>
          </div>
          <div
            className={`ml-1 px-2.5 py-1 rounded-lg font-mono-num text-xs sm:text-sm font-semibold ${
              bottomPlayer.active
                ? 'bg-[#D4A853]/20 text-[#F5DC93]'
                : 'bg-[#151B26] text-[#8B95A6]'
            }`}
          >
            {formatClock(bottomPlayer.time)}
          </div>
        </div>

        {/* Top-Center: Quiet Turn / Check / Room Status */}
        <div className="hidden md:flex flex-col items-center gap-1.5 pointer-events-auto">
          <div className="px-4 py-1.5 rounded-xl bg-[#0E121A]/90 border border-white/10 flex items-center gap-2.5 text-xs">
            <span className="font-medium text-[#F4EFE6]">
              {botThinking
                ? 'Engine Calculating...'
                : turn === 'w'
                  ? "White's Turn"
                  : "Black's Turn"}
            </span>
            {inCheck && (
              <>
                <span className="text-white/20" aria-hidden="true">·</span>
                <span className="font-semibold text-[#F87171]">Check</span>
              </>
            )}
            {lastSan && (
              <>
                <span className="text-white/20" aria-hidden="true">·</span>
                <span className="font-mono-num text-[#D4A853]">
                  #{Math.ceil(moveCount / 2)} {lastSan}
                </span>
              </>
            )}
            {mode === 'multiplayer' && roomCode && (
              <>
                <span className="text-white/20" aria-hidden="true">·</span>
                <span className="font-mono-num text-[#93C5FD]">Room {roomCode}</span>
              </>
            )}
          </div>

          {activeHint && (
            <div className="max-w-md px-3.5 py-2 rounded-xl bg-[#0F1F1A]/95 border border-[#10B981]/40 text-xs text-[#A7F3D0] text-center">
              <span className="font-mono-num font-semibold text-[#34D399] mr-1.5">{activeHint.san}</span>
              <span>{activeHint.reason}</span>
            </div>
          )}
        </div>

        {/* Top-Right: Opponent Player */}
        <div
          className={`pointer-events-auto flex items-center gap-3 px-3.5 py-2 rounded-xl bg-[#0E121A]/90 border transition-colors ${
            topPlayer.active ? 'border-[#D4A853]/70' : 'border-white/10'
          }`}
        >
          <div
            className={`mr-1 px-2.5 py-1 rounded-lg font-mono-num text-xs sm:text-sm font-semibold ${
              topPlayer.active
                ? 'bg-[#D4A853]/20 text-[#F5DC93]'
                : 'bg-[#151B26] text-[#8B95A6]'
            }`}
          >
            {formatClock(topPlayer.time)}
          </div>
          <div className="min-w-0 text-right">
            <div className="flex items-center justify-end gap-2">
              {topPlayer.adv > 0 && (
                <span className="text-xs font-mono-num text-[#6EE7B7]">+{topPlayer.adv}</span>
              )}
              <span className="text-xs sm:text-sm font-semibold text-[#F4EFE6] truncate max-w-[115px] sm:max-w-[160px]">
                {topPlayer.name}
              </span>
            </div>
            <div className="text-[11px] font-mono-num text-[#9BA4B4]">{topPlayer.elo} ELO</div>
          </div>
          <span
            className={`w-3.5 h-3.5 rounded-sm border shrink-0 ${
              topPlayer.color === 'w'
                ? 'bg-[#F4EFE6] border-[#D4A853]/50'
                : 'bg-[#1F242E] border-white/25'
            }`}
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Center Overlays ONLY when prompted (Pawn Promotion or Incoming Draw Offer) */}
      <div className="flex flex-col items-center justify-center gap-3">
        {pendingPromotion && (
          <div className="pointer-events-auto rounded-2xl bg-[#0E121A]/96 border border-[#D4A853]/50 p-5 shadow-2xl space-y-3 text-center">
            <h3 className="font-display text-base text-[#F4EFE6]">Promote Pawn</h3>
            <div className="flex items-center gap-2">
              {(
                [
                  { id: 'q', label: 'Queen', sym: pendingPromotion.color === 'w' ? '♕' : '♛' },
                  { id: 'r', label: 'Rook', sym: pendingPromotion.color === 'w' ? '♖' : '♜' },
                  { id: 'b', label: 'Bishop', sym: pendingPromotion.color === 'w' ? '♗' : '♝' },
                  { id: 'n', label: 'Knight', sym: pendingPromotion.color === 'w' ? '♘' : '♞' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPromotion(p.id)}
                  className="flex flex-col items-center gap-1 px-4 py-3 rounded-xl bg-[#161D2A] hover:bg-[#D4A853]/20 border border-white/10 hover:border-[#D4A853]/60 transition-colors"
                >
                  <span className="text-2xl leading-none">{p.sym}</span>
                  <span className="text-xs font-medium text-[#D6DCE6]">{p.label}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onCancelPromotion}
              className="text-xs text-[#9BA4B4] hover:text-white transition-colors"
            >
              Cancel
            </button>
          </div>
        )}

        {incomingDrawOffer && (
          <div className="pointer-events-auto rounded-xl bg-[#0E121A]/95 border border-[#D4A853]/40 px-5 py-3 flex items-center gap-4 shadow-xl">
            <span className="text-xs sm:text-sm text-[#F4EFE6]">Opponent offered a draw.</span>
            <button
              type="button"
              onClick={onOfferDraw}
              className="px-3 py-1.5 rounded-lg bg-[#D4A853] text-[#0B0E14] text-xs font-semibold hover:bg-[#E2BC6B] whitespace-nowrap"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={onDeclineDraw}
              className="px-3 py-1.5 rounded-lg bg-[#1A212E] text-[#D6DCE6] text-xs font-medium hover:bg-[#232C3D] whitespace-nowrap"
            >
              Decline
            </button>
          </div>
        )}
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Mid-Screen Occlusion) */}
      <div className="flex flex-col items-center gap-2">
        {/* Mobile Coach Hint Strip */}
        {activeHint && (
          <div className="md:hidden pointer-events-auto max-w-[92vw] px-3.5 py-2 rounded-xl bg-[#0F1F1A]/95 border border-[#10B981]/40 text-xs text-[#A7F3D0] text-center">
            <span className="font-mono-num font-semibold text-[#34D399] mr-1.5">{activeHint.san}</span>
            <span>{activeHint.reason}</span>
          </div>
        )}

        {/* Contextual Pop-up Tray above Dock (Camera or Board Finish) */}
        {!dockCollapsed && subMenu === 'camera' && (
          <div className="pointer-events-auto flex items-center gap-1.5 p-1.5 rounded-xl bg-[#0E121A]/95 border border-white/12 shadow-xl">
            {(
              [
                { id: 'white', label: 'White View' },
                { id: 'black', label: 'Black View' },
                { id: 'side', label: 'Broadcast' },
                { id: 'top', label: 'Overhead' },
              ] as { id: CameraPreset; label: string }[]
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => {
                  onSelectCamera(cam.id);
                  setSubMenu('none');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  cameraPreset === cam.id
                    ? 'bg-[#D4A853] text-[#0B0E14] font-semibold'
                    : 'text-[#C8D0DC] hover:bg-white/8'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        )}

        {!dockCollapsed && subMenu === 'theme' && (
          <div className="pointer-events-auto flex items-center gap-1.5 p-1.5 rounded-xl bg-[#0E121A]/95 border border-white/12 shadow-xl">
            {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
              const t = BOARD_THEMES[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onSelectTheme(id);
                    setSubMenu('none');
                  }}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    themeId === id
                      ? 'bg-[#D4A853] text-[#0B0E14] font-semibold'
                      : 'text-[#C8D0DC] hover:bg-white/8'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-sm border border-black/30 shrink-0"
                    style={{ backgroundColor: t.darkSquareHex }}
                  />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Collapse / Expand Handle */}
        <button
          type="button"
          onClick={onToggleDock}
          className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 rounded-t-lg rounded-b-md bg-[#0E121A]/90 border border-white/10 text-[11px] font-medium text-[#A9B2C1] hover:text-[#F4EFE6] transition-colors whitespace-nowrap"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {/* Main Horizontal Control Dock */}
        {!dockCollapsed && (
          <div className="pointer-events-auto max-w-[96vw] overflow-x-auto rounded-2xl bg-[#0E121A]/92 border border-white/12 px-2.5 py-2 shadow-2xl">
            <div className="flex items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={onReturnHome}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#C8D0DC] hover:text-white hover:bg-white/8 transition-colors whitespace-nowrap shrink-0"
                title="Main Menu"
              >
                <Home className="w-4 h-4" />
                <span className="hidden sm:inline">Menu</span>
              </button>

              <div className="w-px h-5 bg-white/10 mx-0.5 shrink-0" />

              <button
                type="button"
                onClick={() => setSubMenu((m) => (m === 'camera' ? 'none' : 'camera'))}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  subMenu === 'camera'
                    ? 'bg-[#D4A853]/20 text-[#F5DC93]'
                    : 'text-[#C8D0DC] hover:text-white hover:bg-white/8'
                }`}
              >
                <Camera className="w-4 h-4" />
                <span>Camera</span>
              </button>

              <button
                type="button"
                onClick={() => setSubMenu((m) => (m === 'theme' ? 'none' : 'theme'))}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  subMenu === 'theme'
                    ? 'bg-[#D4A853]/20 text-[#F5DC93]'
                    : 'text-[#C8D0DC] hover:text-white hover:bg-white/8'
                }`}
              >
                <Palette className="w-4 h-4" />
                <span>Finish</span>
              </button>

              {mode !== 'multiplayer' && (
                <>
                  <button
                    type="button"
                    onClick={onRequestHint}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#6EE7B7] hover:bg-[#10B981]/15 transition-colors whitespace-nowrap shrink-0"
                    title="Request Beginner Coach Move Suggestion"
                  >
                    <Lightbulb className="w-4 h-4" />
                    <span>Hint</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleCoach}
                    className={`px-3 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      coachEnabled
                        ? 'bg-[#10B981]/15 text-[#6EE7B7]'
                        : 'text-[#8B95A6] hover:text-white hover:bg-white/8'
                    }`}
                  >
                    Coach {coachEnabled ? 'On' : 'Off'}
                  </button>

                  <button
                    type="button"
                    onClick={onUndo}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#C8D0DC] hover:text-white hover:bg-white/8 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span className="hidden sm:inline">Undo</span>
                  </button>
                </>
              )}

              {mode === 'multiplayer' && (
                <button
                  type="button"
                  onClick={onOfferDraw}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#C8D0DC] hover:text-white hover:bg-white/8 transition-colors whitespace-nowrap shrink-0"
                >
                  <Handshake className="w-4 h-4" />
                  <span>Draw</span>
                </button>
              )}

              <button
                type="button"
                onClick={onResign}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#FCA5A5] hover:bg-[#DC2626]/15 transition-colors whitespace-nowrap shrink-0"
              >
                <Flag className="w-4 h-4" />
                <span>Resign</span>
              </button>

              <div className="w-px h-5 bg-white/10 mx-0.5 shrink-0" />

              <button
                type="button"
                onClick={onOpenGuide}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#C8D0DC] hover:text-white hover:bg-white/8 transition-colors whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-4 h-4" />
                <span className="hidden md:inline">Guide</span>
              </button>

              <button
                type="button"
                onClick={onOpenAnalytics}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#C8D0DC] hover:text-white hover:bg-white/8 transition-colors whitespace-nowrap shrink-0"
              >
                <BarChart3 className="w-4 h-4" />
                <span className="hidden md:inline">Stats &amp; IQ</span>
              </button>

              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute sound' : 'Mute sound'}
                className="p-2 rounded-xl text-[#C8D0DC] hover:text-[#D4A853] hover:bg-white/8 transition-colors shrink-0"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
