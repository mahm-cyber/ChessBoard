// Real-time WebSocket multiplayer client with auto-reconnect and authoritative room sync

export interface RemoteMovePayload {
  from: string;
  to: string;
  san: string;
  piece: string;
  color: string;
  captured?: string;
  flags: string;
  promotion?: string;
}

export interface RemoteRoomState {
  code: string;
  fen: string;
  turn: 'w' | 'b';
  history: string[];
  status: 'waiting' | 'playing' | 'finished';
  winner: 'w' | 'b' | 'draw' | null;
  termination: string | null;
  drawOfferFrom: 'w' | 'b' | null;
  lastMove: RemoteMovePayload | null;
  timeControlSec: number;
  whiteTimeMs: number;
  blackTimeMs: number;
  white: { name: string; elo: number; connected: boolean } | null;
  black: { name: string; elo: number; connected: boolean } | null;
}

export interface OpenLobbyRoom {
  code: string;
  hostName: string;
  hostElo: number;
  timeControlSec: number;
  openColor: 'w' | 'b';
}

export interface MultiplayerCallbacks {
  onConnectionChange?: (connected: boolean) => void;
  onLobbyRooms?: (rooms: OpenLobbyRoom[]) => void;
  onJoined?: (color: 'w' | 'b', room: RemoteRoomState) => void;
  onState?: (room: RemoteRoomState) => void;
  onMove?: (room: RemoteRoomState, move: RemoteMovePayload) => void;
  onError?: (message: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks = {};
  private clientId: string;
  private reconnectTimer: number | null = null;
  private activeRoomCode: string | null = null;
  private lastJoinProfile: { name: string; elo: number } | null = null;
  private intentionallyClosed = false;

  constructor() {
    const stored = typeof window !== 'undefined' ? sessionStorage.getItem('sc3d_client_id') : null;
    if (stored) {
      this.clientId = stored;
    } else {
      this.clientId = `p_${Math.random().toString(36).slice(2, 11)}`;
      if (typeof window !== 'undefined') sessionStorage.setItem('sc3d_client_id', this.clientId);
    }
  }

  public setCallbacks(cb: MultiplayerCallbacks) {
    this.callbacks = cb;
  }

  public connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    this.intentionallyClosed = false;

    return new Promise((resolve) => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws/chess`;
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        this.callbacks.onConnectionChange?.(true);
        // Re-join room automatically on reconnect
        if (this.activeRoomCode && this.lastJoinProfile) {
          this.send({
            type: 'room:join',
            code: this.activeRoomCode,
            clientId: this.clientId,
            name: this.lastJoinProfile.name,
            elo: this.lastJoinProfile.elo,
          });
        }
        resolve();
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data));
          if (data.type === 'lobby:rooms') {
            this.callbacks.onLobbyRooms?.(data.rooms || []);
          } else if (data.type === 'room:joined') {
            this.activeRoomCode = data.room.code;
            this.callbacks.onJoined?.(data.color, data.room);
          } else if (data.type === 'room:state') {
            this.callbacks.onState?.(data.room);
          } else if (data.type === 'room:move') {
            this.callbacks.onMove?.(data.room, data.move);
          } else if (data.type === 'room:error') {
            this.callbacks.onError?.(data.message || 'Multiplayer error');
          }
        } catch {
          // Ignore malformed packets
        }
      };

      socket.onclose = () => {
        this.callbacks.onConnectionChange?.(false);
        this.ws = null;
        if (!this.intentionallyClosed && this.activeRoomCode) {
          this.reconnectTimer = window.setTimeout(() => {
            this.connect().catch(() => {});
          }, 2000);
        }
      };

      socket.onerror = () => {
        this.callbacks.onConnectionChange?.(false);
        resolve();
      };
    });
  }

  private send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public async requestLobbyRooms() {
    await this.connect();
    this.send({ type: 'lobby:list' });
  }

  public async createRoom(opts: { name: string; elo: number; color: 'w' | 'b'; timeControlSec: number }) {
    this.lastJoinProfile = { name: opts.name, elo: opts.elo };
    await this.connect();
    this.send({
      type: 'room:create',
      clientId: this.clientId,
      name: opts.name,
      elo: opts.elo,
      color: opts.color,
      timeControlSec: opts.timeControlSec,
    });
  }

  public async joinRoom(opts: { code: string; name: string; elo: number }) {
    this.lastJoinProfile = { name: opts.name, elo: opts.elo };
    await this.connect();
    this.send({
      type: 'room:join',
      code: opts.code.trim().toUpperCase(),
      clientId: this.clientId,
      name: opts.name,
      elo: opts.elo,
    });
  }

  public sendMove(from: string, to: string, promotion?: string) {
    this.send({ type: 'game:move', from, to, promotion });
  }

  public resign() {
    this.send({ type: 'game:resign' });
  }

  public offerOrAcceptDraw() {
    this.send({ type: 'game:offer_draw' });
  }

  public declineDraw() {
    this.send({ type: 'game:decline_draw' });
  }

  public disconnect() {
    this.intentionallyClosed = true;
    this.activeRoomCode = null;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}

export const multiplayerClient = new MultiplayerClient();
