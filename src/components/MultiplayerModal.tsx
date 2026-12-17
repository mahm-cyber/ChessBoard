import { useEffect, useState } from 'react';
import { Check, Copy, RefreshCw, Swords, X } from 'lucide-react';
import type { OpenLobbyRoom, RemoteRoomState } from '../services/multiplayerClient';

interface MultiplayerModalProps {
  open: boolean;
  connected: boolean;
  openRooms: OpenLobbyRoom[];
  waitingRoom: RemoteRoomState | null;
  errorMsg: string | null;
  onClose: () => void;
  onRefreshRooms: () => void;
  onCreateRoom: (color: 'w' | 'b', timeControlSec: number) => void;
  onJoinRoom: (code: string) => void;
  onCancelWaiting: () => void;
}

export function MultiplayerModal({
  open,
  connected,
  openRooms,
  waitingRoom,
  errorMsg,
  onClose,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onCancelWaiting,
}: MultiplayerModalProps) {
  const [joinCode, setJoinCode] = useState('');
  const [selectedColor, setSelectedColor] = useState<'w' | 'b'>('w');
  const [timeControl, setTimeControl] = useState<number>(600);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open && !waitingRoom) {
      onRefreshRooms();
    }
  }, [open, waitingRoom, onRefreshRooms]);

  if (!open) return null;

  const handleCopy = () => {
    if (!waitingRoom) return;
    navigator.clipboard?.writeText(waitingRoom.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#10151E] border border-white/12 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Swords className="w-5 h-5 text-[#D4A853]" />
            <div>
              <h2 className="font-display text-lg font-semibold text-[#F4EFE6]">Online Multiplayer Arena</h2>
              <p className="text-xs text-[#9BA4B4]">
                Server-authoritative WebSocket rooms · {connected ? 'Connected' : 'Connecting...'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={waitingRoom ? onCancelWaiting : onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#9BA4B4] hover:text-white hover:bg-white/8 transition-colors"
            aria-label="Close multiplayer modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[78vh] overflow-y-auto">
          {errorMsg && (
            <div className="px-4 py-2.5 rounded-xl bg-[#DC2626]/15 border border-[#DC2626]/35 text-xs text-[#FCA5A5]">
              {errorMsg}
            </div>
          )}

          {waitingRoom ? (
            <div className="py-4 text-center space-y-5">
              <div className="space-y-1">
                <p className="text-sm text-[#B8C0CC]">Share this 6-character code with your opponent</p>
                <p className="text-xs text-[#8B95A6]">
                  Match starts automatically the moment your challenger joins.
                </p>
              </div>

              <div className="inline-flex items-center gap-3 px-6 py-4 rounded-2xl bg-[#0A0D14] border border-[#D4A853]/40">
                <span className="font-mono-num text-3xl font-bold tracking-[0.22em] text-[#F5DC93]">
                  {waitingRoom.code}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#D4A853]/20 hover:bg-[#D4A853]/30 text-[#F5DC93] text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <div className="text-xs text-[#9BA4B4] font-mono-num">
                Time Control: {waitingRoom.timeControlSec / 60} min · Host:{' '}
                {waitingRoom.white ? `${waitingRoom.white.name} (White)` : `${waitingRoom.black?.name} (Black)`}
              </div>

              <button
                type="button"
                onClick={onCancelWaiting}
                className="px-5 py-2.5 rounded-xl bg-[#1A2230] hover:bg-[#232D40] text-xs font-semibold text-[#D6DCE6] transition-colors"
              >
                Leave Room
              </button>
            </div>
          ) : (
            <>
              {/* Create Room Section */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[#F4EFE6]">Host a Live Room</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs text-[#9BA4B4]">Your Side</label>
                    <div className="flex gap-1.5 p-1 rounded-xl bg-[#0A0D14] border border-white/8">
                      <button
                        type="button"
                        onClick={() => setSelectedColor('w')}
                        className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${
                          selectedColor === 'w'
                            ? 'bg-[#F4EFE6] text-[#0B0E14]'
                            : 'text-[#8B95A6] hover:text-white'
                        }`}
                      >
                        White
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedColor('b')}
                        className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${
                          selectedColor === 'b'
                            ? 'bg-[#283142] text-[#F4EFE6]'
                            : 'text-[#8B95A6] hover:text-white'
                        }`}
                      >
                        Black
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-[#9BA4B4]">Time Control</label>
                    <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0A0D14] border border-white/8">
                      {[180, 300, 600, 900].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setTimeControl(sec)}
                          className={`py-2 rounded-lg text-xs font-mono-num font-medium transition-colors ${
                            timeControl === sec
                              ? 'bg-[#D4A853] text-[#0B0E14] font-semibold'
                              : 'text-[#8B95A6] hover:text-white'
                          }`}
                        >
                          {sec / 60}m
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onCreateRoom(selectedColor, timeControl)}
                  className="w-full py-3 rounded-xl bg-[#D4A853] hover:bg-[#E2BC6B] text-[#0B0E14] font-bold text-sm transition-colors"
                >
                  Create Live Room
                </button>
              </div>

              <div className="h-px bg-white/8" />

              {/* Join by Room Code */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-[#F4EFE6]">Join with Invite Code</h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 8))}
                    placeholder="ENTER CODE (E.G. K7M9P2)"
                    className="flex-1 px-4 py-2.5 rounded-xl bg-[#0A0D14] border border-white/12 text-sm font-mono-num tracking-wider text-[#F4EFE6] placeholder:text-[#5B6475] focus:outline-none focus:border-[#D4A853]"
                  />
                  <button
                    type="button"
                    disabled={joinCode.trim().length < 4}
                    onClick={() => onJoinRoom(joinCode)}
                    className="px-5 py-2.5 rounded-xl bg-[#1D2534] hover:bg-[#273247] disabled:opacity-45 text-sm font-semibold text-[#F4EFE6] border border-white/10 transition-colors whitespace-nowrap"
                  >
                    Join Match
                  </button>
                </div>
              </div>

              <div className="h-px bg-white/8" />

              {/* Live Open Lobby Rooms */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#F4EFE6]">Open Tables on Server</h3>
                  <button
                    type="button"
                    onClick={onRefreshRooms}
                    className="flex items-center gap-1.5 text-xs text-[#9BA4B4] hover:text-[#D4A853] transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                  </button>
                </div>

                {openRooms.length === 0 ? (
                  <div className="py-6 text-center rounded-xl bg-[#0A0D14] border border-white/6 text-xs text-[#8B95A6]">
                    No open tables right now. Create a room above or open a second browser tab to test live multiplayer.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {openRooms.map((r) => (
                      <div
                        key={r.code}
                        className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#0A0D14] border border-white/8"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#F4EFE6]">{r.hostName}</div>
                          <div className="text-xs text-[#9BA4B4] font-mono-num">
                            {r.hostElo} ELO · {r.timeControlSec / 60} min · Play as{' '}
                            {r.openColor === 'w' ? 'White' : 'Black'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onJoinRoom(r.code)}
                          className="px-4 py-2 rounded-lg bg-[#D4A853]/18 hover:bg-[#D4A853]/30 text-[#F5DC93] text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          Join {r.code}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
