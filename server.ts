import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { Chess } from 'chess.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface PlayerSlot {
  ws: WebSocket | null;
  clientId: string;
  name: string;
  elo: number;
  connected: boolean;
}

interface ChessRoom {
  code: string;
  chess: Chess;
  white: PlayerSlot | null;
  black: PlayerSlot | null;
  timeControlSec: number;
  whiteTimeMs: number;
  blackTimeMs: number;
  lastMoveTimestamp: number;
  status: 'waiting' | 'playing' | 'finished';
  winner: 'w' | 'b' | 'draw' | null;
  termination: string | null;
  drawOfferFrom: 'w' | 'b' | null;
  lastMove: { from: string; to: string; san: string; piece: string; color: string; captured?: string; flags: string; promotion?: string } | null;
  createdAt: number;
}

const rooms = new Map<string, ChessRoom>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function serializeRoom(room: ChessRoom) {
  // Compute up-to-the-millisecond remaining clocks if game is live
  let wTime = room.whiteTimeMs;
  let bTime = room.blackTimeMs;
  if (room.status === 'playing' && room.chess.history().length > 0) {
    const elapsed = Date.now() - room.lastMoveTimestamp;
    if (room.chess.turn() === 'w') wTime = Math.max(0, wTime - elapsed);
    else bTime = Math.max(0, bTime - elapsed);
  }

  return {
    code: room.code,
    fen: room.chess.fen(),
    turn: room.chess.turn(),
    history: room.chess.history(),
    status: room.status,
    winner: room.winner,
    termination: room.termination,
    drawOfferFrom: room.drawOfferFrom,
    lastMove: room.lastMove,
    timeControlSec: room.timeControlSec,
    whiteTimeMs: Math.round(wTime),
    blackTimeMs: Math.round(bTime),
    white: room.white
      ? { name: room.white.name, elo: room.white.elo, connected: room.white.connected }
      : null,
    black: room.black
      ? { name: room.black.name, elo: room.black.elo, connected: room.black.connected }
      : null,
  };
}

function sendJson(ws: WebSocket | null, payload: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: ChessRoom, eventType: string, extra?: Record<string, unknown>) {
  const payload = {
    type: eventType,
    room: serializeRoom(room),
    ...extra,
  };
  sendJson(room.white?.ws ?? null, payload);
  sendJson(room.black?.ws ?? null, payload);
}

function getOpenRoomsList() {
  const list: { code: string; hostName: string; hostElo: number; timeControlSec: number; openColor: 'w' | 'b' }[] = [];
  for (const room of rooms.values()) {
    if (room.status === 'waiting') {
      const host = room.white || room.black;
      if (host) {
        list.push({
          code: room.code,
          hostName: host.name,
          hostElo: host.elo,
          timeControlSec: room.timeControlSec,
          openColor: room.white ? 'b' : 'w',
        });
      }
    }
  }
  return list.slice(0, 12);
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Grandmaster Guest';
  const cleaned = raw.trim().slice(0, 28);
  return cleaned.length > 0 ? cleaned : 'Grandmaster Guest';
}

function sanitizeElo(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 1200;
  return Math.max(400, Math.min(3200, Math.round(num)));
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getOpenRoomsList() });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/chess' });

  wss.on('connection', (ws) => {
    let attachedRoomCode: string | null = null;
    let attachedColor: 'w' | 'b' | null = null;

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawBuf));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'lobby:list') {
        sendJson(ws, { type: 'lobby:rooms', rooms: getOpenRoomsList() });
        return;
      }

      if (type === 'room:create') {
        const clientId = String(msg.clientId || Math.random().toString(36).slice(2));
        const name = sanitizeName(msg.name);
        const elo = sanitizeElo(msg.elo);
        const preferredColor = msg.color === 'b' ? 'b' : 'w';
        const timeSec = [180, 300, 600, 900].includes(Number(msg.timeControlSec))
          ? Number(msg.timeControlSec)
          : 600;

        const code = generateRoomCode();
        const slot: PlayerSlot = { ws, clientId, name, elo, connected: true };
        const room: ChessRoom = {
          code,
          chess: new Chess(),
          white: preferredColor === 'w' ? slot : null,
          black: preferredColor === 'b' ? slot : null,
          timeControlSec: timeSec,
          whiteTimeMs: timeSec * 1000,
          blackTimeMs: timeSec * 1000,
          lastMoveTimestamp: Date.now(),
          status: 'waiting',
          winner: null,
          termination: null,
          drawOfferFrom: null,
          lastMove: null,
          createdAt: Date.now(),
        };

        rooms.set(code, room);
        attachedRoomCode = code;
        attachedColor = preferredColor;

        sendJson(ws, {
          type: 'room:joined',
          color: preferredColor,
          room: serializeRoom(room),
        });
        return;
      }

      if (type === 'room:join') {
        const code = String(msg.code || '').trim().toUpperCase();
        const clientId = String(msg.clientId || Math.random().toString(36).slice(2));
        const name = sanitizeName(msg.name);
        const elo = sanitizeElo(msg.elo);

        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: `Room "${code}" was not found.` });
          return;
        }

        // Reconnect existing player if matching clientId
        if (room.white && room.white.clientId === clientId) {
          room.white.ws = ws;
          room.white.connected = true;
          attachedRoomCode = code;
          attachedColor = 'w';
          sendJson(ws, { type: 'room:joined', color: 'w', room: serializeRoom(room) });
          broadcastRoom(room, 'room:state');
          return;
        }
        if (room.black && room.black.clientId === clientId) {
          room.black.ws = ws;
          room.black.connected = true;
          attachedRoomCode = code;
          attachedColor = 'b';
          sendJson(ws, { type: 'room:joined', color: 'b', room: serializeRoom(room) });
          broadcastRoom(room, 'room:state');
          return;
        }

        if (room.white && room.black) {
          sendJson(ws, { type: 'room:error', message: 'This match room is already full.' });
          return;
        }

        const assignedColor: 'w' | 'b' = room.white ? 'b' : 'w';
        const slot: PlayerSlot = { ws, clientId, name, elo, connected: true };
        if (assignedColor === 'w') room.white = slot;
        else room.black = slot;

        room.status = 'playing';
        room.lastMoveTimestamp = Date.now();
        attachedRoomCode = code;
        attachedColor = assignedColor;

        sendJson(ws, { type: 'room:joined', color: assignedColor, room: serializeRoom(room) });
        broadcastRoom(room, 'room:state');
        return;
      }

      if (type === 'game:move') {
        if (!attachedRoomCode || !attachedColor) return;
        const room = rooms.get(attachedRoomCode);
        if (!room || room.status !== 'playing') return;

        // Authoritative turn enforcement
        if (room.chess.turn() !== attachedColor) {
          sendJson(ws, { type: 'room:error', message: 'It is not your turn.' });
          return;
        }

        // Update elapsed clock for active side
        const now = Date.now();
        if (room.chess.history().length > 0) {
          const elapsed = now - room.lastMoveTimestamp;
          if (attachedColor === 'w') {
            room.whiteTimeMs = Math.max(0, room.whiteTimeMs - elapsed);
            if (room.whiteTimeMs <= 0) {
              room.status = 'finished';
              room.winner = 'b';
              room.termination = 'Time expired';
              broadcastRoom(room, 'room:state');
              return;
            }
          } else {
            room.blackTimeMs = Math.max(0, room.blackTimeMs - elapsed);
            if (room.blackTimeMs <= 0) {
              room.status = 'finished';
              room.winner = 'w';
              room.termination = 'Time expired';
              broadcastRoom(room, 'room:state');
              return;
            }
          }
        }

        const from = String(msg.from || '');
        const to = String(msg.to || '');
        const promotion = typeof msg.promotion === 'string' ? msg.promotion : undefined;

        let result;
        try {
          result = room.chess.move({ from, to, promotion });
        } catch {
          sendJson(ws, { type: 'room:error', message: 'Illegal move rejected by server.' });
          return;
        }

        if (!result) {
          sendJson(ws, { type: 'room:error', message: 'Illegal move rejected by server.' });
          return;
        }

        room.lastMoveTimestamp = now;
        room.drawOfferFrom = null;
        room.lastMove = {
          from: result.from,
          to: result.to,
          san: result.san,
          piece: result.piece,
          color: result.color,
          captured: result.captured,
          flags: result.flags,
          promotion: result.promotion,
        };

        if (room.chess.isCheckmate()) {
          room.status = 'finished';
          room.winner = attachedColor;
          room.termination = 'Checkmate';
        } else if (room.chess.isStalemate()) {
          room.status = 'finished';
          room.winner = 'draw';
          room.termination = 'Stalemate';
        } else if (room.chess.isThreefoldRepetition()) {
          room.status = 'finished';
          room.winner = 'draw';
          room.termination = 'Threefold repetition';
        } else if (room.chess.isInsufficientMaterial()) {
          room.status = 'finished';
          room.winner = 'draw';
          room.termination = 'Insufficient material';
        } else if (room.chess.isDraw()) {
          room.status = 'finished';
          room.winner = 'draw';
          room.termination = '50-move rule draw';
        }

        broadcastRoom(room, 'room:move', { move: room.lastMove });
        return;
      }

      if (type === 'game:resign') {
        if (!attachedRoomCode || !attachedColor) return;
        const room = rooms.get(attachedRoomCode);
        if (!room || room.status !== 'playing') return;
        room.status = 'finished';
        room.winner = attachedColor === 'w' ? 'b' : 'w';
        room.termination = 'Resignation';
        broadcastRoom(room, 'room:state');
        return;
      }

      if (type === 'game:offer_draw') {
        if (!attachedRoomCode || !attachedColor) return;
        const room = rooms.get(attachedRoomCode);
        if (!room || room.status !== 'playing') return;
        if (room.drawOfferFrom && room.drawOfferFrom !== attachedColor) {
          room.status = 'finished';
          room.winner = 'draw';
          room.termination = 'Draw by agreement';
          room.drawOfferFrom = null;
        } else {
          room.drawOfferFrom = attachedColor;
        }
        broadcastRoom(room, 'room:state');
        return;
      }

      if (type === 'game:decline_draw') {
        if (!attachedRoomCode) return;
        const room = rooms.get(attachedRoomCode);
        if (!room || room.status !== 'playing') return;
        room.drawOfferFrom = null;
        broadcastRoom(room, 'room:state');
        return;
      }
    });

    ws.on('close', () => {
      if (!attachedRoomCode || !attachedColor) return;
      const room = rooms.get(attachedRoomCode);
      if (!room) return;
      if (attachedColor === 'w' && room.white) {
        room.white.connected = false;
        room.white.ws = null;
      } else if (attachedColor === 'b' && room.black) {
        room.black.connected = false;
        room.black.ws = null;
      }
      broadcastRoom(room, 'room:state');
    });
  });

  // Periodically prune stale rooms older than 2 hours with nobody connected
  setInterval(() => {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const [code, room] of rooms.entries()) {
      const anyConnected = Boolean(room.white?.connected || room.black?.connected);
      if (!anyConnected && room.createdAt < cutoff) {
        rooms.delete(code);
      }
    }
  }, 60_000);

  // Mount Vite middleware in dev or serve dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Sovereign Chess 3D server listening on http://localhost:${PORT}`);
  });
}

startServer();
