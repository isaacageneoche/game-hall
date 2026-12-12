import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  addLog,
  advanceStreet,
  applyPlayerAction,
  buildSnapshot,
  chooseBotAction,
  createServerTable,
  findOpenSeat,
  getEligibleHandPlayers,
  removePlayerFromTable,
  startHand,
} from './src/shared/pokerEngine.ts';
import type { ServerPlayer, ServerTable } from './src/shared/pokerEngine.ts';
import type {
  ChatMessage,
  ClientMessage,
  ServerMessage,
  TableConfig,
} from './src/shared/types.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const ROOM_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

const NIGERIAN_BOT_NAMES = [
  'Musa',
  'Bayo',
  'Oyine',
  'Tomi',
  'Oche',
  'Chidi',
  'Amina',
  'Sadiq',
  'Kemi',
  'Ibrahim',
  'Adaeze',
  'Femi',
  'Zainab',
  'Tunde',
  'Ngozi',
  'Emeka',
  'Halima',
  'Segun',
  'Chiamaka',
  'Yusuf',
  'Damilola',
  'Funke',
  'Uche',
  'Kelechi',
];

interface RoomContext {
  table: ServerTable;
  sockets: Map<WebSocket, { playerId: string | null; playerToken: string; playerName: string }>;
  lastActivity: number;
  botTimeout: ReturnType<typeof setTimeout> | null;
  runoutTimeout: ReturnType<typeof setTimeout> | null;
  turnTimeout: ReturnType<typeof setTimeout> | null;
  nextHandTimeout: ReturnType<typeof setTimeout> | null;
}

const rooms = new Map<string, RoomContext>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_CHARS[crypto.randomInt(0, ROOM_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomUUID().slice(0, 6).toUpperCase();
}

function sanitizeConfig(raw: Partial<TableConfig> | undefined): TableConfig {
  const smallBlind = Math.max(1, Math.min(5000, Math.round(Number(raw?.smallBlind) || 10)));
  const bigBlind = Math.max(smallBlind * 2, Math.min(10000, Math.round(Number(raw?.bigBlind) || smallBlind * 2)));
  const startingStack = Math.max(
    bigBlind * 10,
    Math.min(500000, Math.round(Number(raw?.startingStack) || bigBlind * 50))
  );
  const maxSeats = Math.max(2, Math.min(9, Math.round(Number(raw?.maxSeats) || 8)));
  const requestedTimer = Number(raw?.turnTimerSeconds);
  const turnTimerSeconds = requestedTimer === 15 ? 15 : 25;
  const tableName =
    typeof raw?.tableName === 'string' && raw.tableName.trim().length > 0
      ? raw.tableName.trim().slice(0, 36)
      : 'Friday Night Table';

  return {
    tableName,
    smallBlind,
    bigBlind,
    startingStack,
    maxSeats,
    turnTimerSeconds,
  };
}

function clearRoomTimers(ctx: RoomContext): void {
  if (ctx.botTimeout) {
    clearTimeout(ctx.botTimeout);
    ctx.botTimeout = null;
  }
  if (ctx.runoutTimeout) {
    clearTimeout(ctx.runoutTimeout);
    ctx.runoutTimeout = null;
  }
  if (ctx.turnTimeout) {
    clearTimeout(ctx.turnTimeout);
    ctx.turnTimeout = null;
  }
  if (ctx.nextHandTimeout) {
    clearTimeout(ctx.nextHandTimeout);
    ctx.nextHandTimeout = null;
  }
}

function sendJson(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastCue(ctx: RoomContext, cue: 'deal' | 'chip' | 'check' | 'fold' | 'turn' | 'win'): void {
  for (const ws of ctx.sockets.keys()) {
    sendJson(ws, { type: 'sound_cue', cue });
  }
}

function broadcastRoomState(ctx: RoomContext): void {
  ctx.lastActivity = Date.now();
  for (const [ws, meta] of ctx.sockets.entries()) {
    const snapshot = buildSnapshot(ctx.table, meta.playerId, meta.playerToken);
    sendJson(ws, { type: 'room_state', snapshot });
  }
  scheduleRoomAutomation(ctx);
}

function reassignHostIfNeeded(table: ServerTable): void {
  const currentHost = table.players.find((p) => p.id === table.hostId && !p.isBot && p.isConnected);
  if (currentHost) return;
  const nextHuman =
    table.players.find((p) => !p.isBot && p.isConnected) ??
    table.players.find((p) => !p.isBot);
  table.hostId = nextHuman ? nextHuman.id : '';
}

function syncEliminatedSockets(ctx: RoomContext, prevPlayers: ServerPlayer[]): void {
  const { table } = ctx;
  const remainingIds = new Set(table.players.map((p) => p.id));
  for (const prev of prevPlayers) {
    if (!remainingIds.has(prev.id) && table.eliminatedTokens.has(prev.token)) {
      for (const [sock, meta] of ctx.sockets.entries()) {
        if (meta.playerId === prev.id) {
          meta.playerId = null;
          sendJson(sock, {
            type: 'kicked',
            message: 'You lost all your chips and were eliminated from the game.',
          });
        }
      }
      pruneRebuyVoter(ctx, prev.id);
    }
  }
  reassignHostIfNeeded(table);
}

function completeRebuyIfUnanimous(ctx: RoomContext): void {
  const { table } = ctx;
  const req = table.rebuyRequest;
  if (!req || req.requiredVoterIds.length === 0) return;
  const approvedSet = new Set(req.approvedVoterIds);
  const allApproved = req.requiredVoterIds.every((id) => approvedSet.has(id));
  if (!allApproved) return;

  table.eliminatedTokens.delete(req.requesterToken);
  table.declinedRebuyTokens.delete(req.requesterToken);

  const reSeated = getOrCreatePlayerInSeat(
    table,
    req.requesterToken,
    req.requesterName,
    undefined,
    req.amount
  );

  if (reSeated) {
    for (const meta of ctx.sockets.values()) {
      if (meta.playerToken === req.requesterToken) {
        meta.playerId = reSeated.id;
      }
    }
    addLog(
      table,
      `Unanimous vote passed: ${req.requesterName} rebought for $${req.amount} (half entry stake)`
    );
  }
  table.rebuyRequest = null;
}

function pruneRebuyVoter(ctx: RoomContext, voterId: string): void {
  const req = ctx.table.rebuyRequest;
  if (!req) return;
  req.requiredVoterIds = req.requiredVoterIds.filter((id) => id !== voterId);
  req.approvedVoterIds = req.approvedVoterIds.filter((id) => id !== voterId);
  if (req.requiredVoterIds.length === 0) {
    ctx.table.rebuyRequest = null;
    return;
  }
  completeRebuyIfUnanimous(ctx);
}

function scheduleRoomAutomation(ctx: RoomContext): void {
  clearRoomTimers(ctx);
  const { table } = ctx;

  // 1. Auto-runout when all players are all-in (or <= 1 can bet)
  if (table.isAutoRunout && table.phase !== 'SHOWDOWN' && table.phase !== 'WAITING') {
    ctx.runoutTimeout = setTimeout(() => {
      const prevPlayers = [...table.players];
      advanceStreet(table);
      syncEliminatedSockets(ctx, prevPlayers);
      broadcastCue(ctx, table.phase === 'SHOWDOWN' ? 'win' : 'deal');
      broadcastRoomState(ctx);
    }, 950);
    return;
  }

  // 2. Auto-deal next hand after showdown pause
  if (table.phase === 'SHOWDOWN' && table.nextHandAt) {
    const delay = Math.max(1200, table.nextHandAt - Date.now());
    ctx.nextHandTimeout = setTimeout(() => {
      const eligible = getEligibleHandPlayers(table);
      if (eligible.length >= 2) {
        const res = startHand(table);
        if (res.ok) {
          broadcastCue(ctx, 'deal');
        }
      } else {
        table.phase = 'WAITING';
        table.nextHandAt = null;
      }
      broadcastRoomState(ctx);
    }, delay);
    return;
  }

  // 3. Active turn: bot move or human turn deadline
  if (
    (table.phase === 'PREFLOP' ||
      table.phase === 'FLOP' ||
      table.phase === 'TURN' ||
      table.phase === 'RIVER') &&
    table.activeTurnSeatIndex !== null
  ) {
    const activePlayer = table.players.find(
      (p) => p.seatIndex === table.activeTurnSeatIndex
    );
    if (!activePlayer) return;

    if (activePlayer.isBot) {
      const delay = 750 + crypto.randomInt(0, 500);
      ctx.botTimeout = setTimeout(() => {
        if (table.activeTurnSeatIndex !== activePlayer.seatIndex) return;
        const prevPlayers = [...table.players];
        const decision = chooseBotAction(table, activePlayer);
        const res = applyPlayerAction(
          table,
          activePlayer.id,
          decision.action,
          decision.amount
        );
        syncEliminatedSockets(ctx, prevPlayers);
        if (res.ok && res.cue) {
          broadcastCue(ctx, res.cue);
        }
        broadcastRoomState(ctx);
      }, delay);
      return;
    }

    if (table.turnDeadline) {
      const remainingMs = Math.max(200, table.turnDeadline - Date.now());
      ctx.turnTimeout = setTimeout(() => {
        if (table.activeTurnSeatIndex !== activePlayer.seatIndex) return;

        const prevPlayers = [...table.players];
        activePlayer.consecutiveTimeouts += 1;
        const res = applyPlayerAction(table, activePlayer.id, 'fold');

        if (activePlayer.consecutiveTimeouts >= 3) {
          removePlayerFromTable(table, activePlayer.id);
          pruneRebuyVoter(ctx, activePlayer.id);
          for (const [sock, meta] of ctx.sockets.entries()) {
            if (meta.playerId === activePlayer.id) {
              meta.playerId = null;
              sendJson(sock, {
                type: 'kicked',
                message:
                  'You were removed from the table after 3 consecutive inactive turns. Your remaining stack is voided; any chips already in the pot remain.',
              });
            }
          }
          addLog(
            table,
            `${activePlayer.name} was kicked after 3 consecutive inactive turns (pot chips retained)`
          );
          reassignHostIfNeeded(table);
          if (table.players.length < 2 && table.phase === 'SHOWDOWN') {
            table.nextHandAt = null;
          }
        } else {
          addLog(
            table,
            `${activePlayer.name} timed out after 25s and folded (${activePlayer.consecutiveTimeouts}/3)`
          );
        }

        syncEliminatedSockets(ctx, prevPlayers);
        if (res.ok && res.cue) {
          broadcastCue(ctx, res.cue);
        }
        broadcastRoomState(ctx);
      }, remainingMs);
    }
  }
}

function getOrCreatePlayerInSeat(
  table: ServerTable,
  playerToken: string,
  playerName: string,
  preferredSeat?: number,
  startingChipsOverride?: number
): ServerPlayer | null {
  if (table.eliminatedTokens.has(playerToken)) {
    return null;
  }

  const existing = table.players.find((p) => p.token === playerToken);
  if (existing) {
    existing.name = playerName;
    existing.isConnected = true;
    return existing;
  }

  const openSeat = findOpenSeat(table, preferredSeat);
  if (openSeat === null) {
    return null;
  }

  const player: ServerPlayer = {
    id: crypto.randomUUID(),
    token: playerToken,
    name: playerName,
    seatIndex: openSeat,
    chips: startingChipsOverride ?? table.config.startingStack,
    betThisStreet: 0,
    totalCommitted: 0,
    folded: false,
    isAllIn: false,
    isSittingOut: false,
    isBot: false,
    isConnected: true,
    inHand: false,
    needsToAct: false,
    canRaise: false,
    holeCards: [],
    revealedCards: null,
    lastAction: null,
    evaluatedHand: null,
    consecutiveTimeouts: 0,
  };

  table.players.push(player);
  if (!table.hostId) {
    table.hostId = player.id;
  }
  addLog(table, `${player.name} joined seat ${openSeat + 1}`);
  return player;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.post('/api/rooms', (req, res) => {
    const roomCode = generateRoomCode();
    const config = sanitizeConfig(req.body);
    const table = createServerTable(roomCode, '', config);
    rooms.set(roomCode, {
      table,
      sockets: new Map(),
      lastActivity: Date.now(),
      botTimeout: null,
      runoutTimeout: null,
      turnTimeout: null,
      nextHandTimeout: null,
    });
    res.status(201).json({ roomCode, config });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const ctx = rooms.get(code);
    if (!ctx) {
      res.status(404).json({ exists: false, message: 'Table not found.' });
      return;
    }
    res.json({
      exists: true,
      roomCode: ctx.table.roomCode,
      tableName: ctx.table.config.tableName,
      playerCount: ctx.table.players.length,
      maxSeats: ctx.table.config.maxSeats,
      smallBlind: ctx.table.config.smallBlind,
      bigBlind: ctx.table.config.bigBlind,
      startingStack: ctx.table.config.startingStack,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let joinedRoomCode: string | null = null;

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        sendJson(ws, { type: 'error', message: 'Invalid message format.' });
        return;
      }

      if (msg.type === 'join_room') {
        const roomCode = String(msg.roomCode || '').trim().toUpperCase();
        const ctx = rooms.get(roomCode);
        if (!ctx) {
          sendJson(ws, { type: 'error', message: 'Table not found. Check the room code or create a new table.' });
          return;
        }

        const cleanName =
          typeof msg.playerName === 'string' && msg.playerName.trim().length > 0
            ? msg.playerName.trim().slice(0, 20)
            : 'Player';
        const cleanToken =
          typeof msg.playerToken === 'string' && msg.playerToken.trim().length > 0
            ? msg.playerToken.trim().slice(0, 64)
            : crypto.randomUUID();

        // Remove socket from any previous room if reusing connection
        if (joinedRoomCode && joinedRoomCode !== roomCode) {
          const prevCtx = rooms.get(joinedRoomCode);
          prevCtx?.sockets.delete(ws);
        }

        joinedRoomCode = roomCode;
        const seatedPlayer = getOrCreatePlayerInSeat(
          ctx.table,
          cleanToken,
          cleanName,
          msg.preferredSeat
        );

        ctx.sockets.set(ws, {
          playerId: seatedPlayer ? seatedPlayer.id : null,
          playerToken: cleanToken,
          playerName: cleanName,
        });

        reassignHostIfNeeded(ctx.table);
        broadcastRoomState(ctx);
        return;
      }

      if (!joinedRoomCode) {
        sendJson(ws, { type: 'error', message: 'Join a table first.' });
        return;
      }

      const ctx = rooms.get(joinedRoomCode);
      if (!ctx) {
        sendJson(ws, { type: 'error', message: 'Table no longer exists.' });
        return;
      }

      const socketMeta = ctx.sockets.get(ws);
      if (!socketMeta) return;
      const { table } = ctx;
      const player = socketMeta.playerId
        ? table.players.find((p) => p.id === socketMeta.playerId) ?? null
        : null;

      if (msg.type === 'take_seat') {
        if (player) {
          sendJson(ws, { type: 'error', message: 'You already have a seat.' });
          return;
        }
        if (table.eliminatedTokens.has(socketMeta.playerToken)) {
          sendJson(ws, {
            type: 'error',
            message:
              'You lost all your chips and were eliminated. A unanimous rebuy vote is required to rejoin for half the entry stake.',
          });
          return;
        }
        const newPlayer = getOrCreatePlayerInSeat(
          table,
          socketMeta.playerToken,
          socketMeta.playerName,
          msg.seatIndex
        );
        if (!newPlayer) {
          sendJson(ws, { type: 'error', message: 'That seat is unavailable.' });
          return;
        }
        socketMeta.playerId = newPlayer.id;
        reassignHostIfNeeded(table);
        broadcastRoomState(ctx);
        return;
      }

      if (msg.type === 'request_rebuy') {
        if (player) {
          sendJson(ws, { type: 'error', message: 'You are still seated at the table.' });
          return;
        }
        if (!table.eliminatedTokens.has(socketMeta.playerToken)) {
          sendJson(ws, { type: 'error', message: 'Only eliminated players can request a rebuy.' });
          return;
        }
        if (findOpenSeat(table) === null) {
          sendJson(ws, { type: 'error', message: 'No open seats available for rebuy.' });
          return;
        }

        const liveOtherHumans = table.players.filter((p) => !p.isBot && p.isConnected);
        const hasBots = table.players.some((p) => p.isBot);

        // Bots-only table (no other live human users): allow direct rebuy without voting
        if (liveOtherHumans.length === 0 && hasBots) {
          table.rebuyRequest = null;
          table.eliminatedTokens.delete(socketMeta.playerToken);
          table.declinedRebuyTokens.delete(socketMeta.playerToken);

          const reSeated = getOrCreatePlayerInSeat(
            table,
            socketMeta.playerToken,
            socketMeta.playerName
          );
          if (!reSeated) {
            sendJson(ws, { type: 'error', message: 'Could not seat rebuy player.' });
            return;
          }
          for (const meta of ctx.sockets.values()) {
            if (meta.playerToken === socketMeta.playerToken) {
              meta.playerId = reSeated.id;
            }
          }
          reassignHostIfNeeded(table);
          addLog(
            table,
            `${reSeated.name} rebought for $${table.config.startingStack} (bots-only table)`
          );
          broadcastRoomState(ctx);
          return;
        }

        if (table.declinedRebuyTokens.has(socketMeta.playerToken)) {
          sendJson(ws, {
            type: 'error',
            message: 'Your rebuy request was already declined by the table.',
          });
          return;
        }
        if (table.rebuyRequest) {
          sendJson(ws, {
            type: 'error',
            message: 'A rebuy vote is already in progress at this table.',
          });
          return;
        }
        if (liveOtherHumans.length === 0) {
          sendJson(ws, {
            type: 'error',
            message: 'No live players remain to approve a rebuy.',
          });
          return;
        }

        const halfStake = Math.max(
          table.config.bigBlind,
          Math.floor(table.config.startingStack / 2)
        );
        table.rebuyRequest = {
          requesterToken: socketMeta.playerToken,
          requesterName: socketMeta.playerName,
          amount: halfStake,
          requiredVoterIds: liveOtherHumans.map((p) => p.id),
          approvedVoterIds: [],
          declinedVoterIds: [],
          createdAt: Date.now(),
        };
        addLog(
          table,
          `${socketMeta.playerName} requested a half-stake rebuy ($${halfStake}) — awaiting unanimous vote`
        );
        broadcastRoomState(ctx);
        return;
      }

      if (msg.type === 'leave_seat') {
        if (!player) return;
        const prevPlayers = [...table.players];
        const wasTurn = table.activeTurnSeatIndex === player.seatIndex;
        if (wasTurn && player.inHand && !player.folded) {
          applyPlayerAction(table, player.id, 'fold');
        }
        removePlayerFromTable(table, player.id);
        pruneRebuyVoter(ctx, player.id);
        socketMeta.playerId = null;
        addLog(table, `${player.name} left the table`);
        syncEliminatedSockets(ctx, prevPlayers);
        if (table.players.length < 2 && table.phase === 'SHOWDOWN') {
          table.nextHandAt = null;
        }
        broadcastRoomState(ctx);
        return;
      }

      if (!player) {
        sendJson(ws, { type: 'error', message: 'Take an open seat to play.' });
        return;
      }

      if (msg.type === 'vote_rebuy') {
        const req = table.rebuyRequest;
        if (!req || !req.requiredVoterIds.includes(player.id)) {
          sendJson(ws, { type: 'error', message: 'No active rebuy vote requires your vote.' });
          return;
        }

        if (!msg.approve) {
          table.declinedRebuyTokens.add(req.requesterToken);
          table.rebuyRequest = null;
          addLog(table, `${player.name} declined ${req.requesterName}'s rebuy request`);
          for (const [sock, m] of ctx.sockets.entries()) {
            if (m.playerToken === req.requesterToken) {
              sendJson(sock, {
                type: 'error',
                message: `${player.name} declined your rebuy request.`,
              });
            }
          }
          broadcastRoomState(ctx);
          return;
        }

        if (!req.approvedVoterIds.includes(player.id)) {
          req.approvedVoterIds.push(player.id);
        }
        addLog(
          table,
          `${player.name} approved ${req.requesterName}'s rebuy (${req.approvedVoterIds.length}/${req.requiredVoterIds.length})`
        );
        completeRebuyIfUnanimous(ctx);
        broadcastRoomState(ctx);
        return;
      }

      if (msg.type === 'toggle_sit_out') {
        player.isSittingOut = !player.isSittingOut;
        addLog(
          table,
          player.isSittingOut ? `${player.name} is sitting out` : `${player.name} is back in`
        );
        broadcastRoomState(ctx);
        return;
      }

      if (msg.type === 'start_hand') {
        if (table.hostId !== player.id) {
          sendJson(ws, { type: 'error', message: 'Only the table host can deal the hand.' });
          return;
        }
        if (table.phase !== 'WAITING' && table.phase !== 'SHOWDOWN') {
          sendJson(ws, { type: 'error', message: 'A hand is already in progress.' });
          return;
        }
        const res = startHand(table);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error ?? 'Cannot start hand.' });
          return;
        }
        broadcastCue(ctx, 'deal');
        broadcastRoomState(ctx);
        return;
      }

      if (msg.type === 'player_action') {
        const prevPlayers = [...table.players];
        const prevTurnSeat = table.activeTurnSeatIndex;
        const res = applyPlayerAction(table, player.id, msg.action, msg.amount);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error ?? 'Invalid action.' });
          return;
        }
        player.consecutiveTimeouts = 0;
        syncEliminatedSockets(ctx, prevPlayers);
        if (res.cue) {
          broadcastCue(ctx, res.cue);
        }
        // Notify next human player with a subtle turn cue if turn moved
        if (
          table.activeTurnSeatIndex !== null &&
          table.activeTurnSeatIndex !== prevTurnSeat
        ) {
          const nextHuman = table.players.find(
            (p) => p.seatIndex === table.activeTurnSeatIndex && !p.isBot
          );
          if (nextHuman) {
            for (const [sock, m] of ctx.sockets.entries()) {
              if (m.playerId === nextHuman.id) {
                sendJson(sock, { type: 'sound_cue', cue: 'turn' });
              }
            }
          }
        }
        broadcastRoomState(ctx);
        return;
      }

      if (msg.type === 'show_cards') {
        if (table.phase === 'SHOWDOWN' && player.holeCards.length === 2) {
          player.revealedCards = [...player.holeCards];
          addLog(table, `${player.name} showed their hand`);
          broadcastRoomState(ctx);
        }
        return;
      }

      if (msg.type === 'add_bot') {
        if (table.hostId !== player.id) {
          sendJson(ws, { type: 'error', message: 'Only the host can add a practice player.' });
          return;
        }
        const seat = findOpenSeat(table, msg.seatIndex);
        if (seat === null) {
          sendJson(ws, { type: 'error', message: 'Table is full.' });
          return;
        }
        const usedNames = new Set(table.players.map((p) => p.name.toLowerCase()));
        const availableNames = NIGERIAN_BOT_NAMES.filter(
          (n) => !usedNames.has(n.toLowerCase())
        );
        const botName =
          availableNames.length > 0
            ? availableNames[crypto.randomInt(0, availableNames.length)]
            : `NaijaBot ${seat + 1}`;
        const bot: ServerPlayer = {
          id: `bot-${crypto.randomUUID()}`,
          token: `bot-token-${crypto.randomUUID()}`,
          name: botName,
          seatIndex: seat,
          chips: table.config.startingStack,
          betThisStreet: 0,
          totalCommitted: 0,
          folded: false,
          isAllIn: false,
          isSittingOut: false,
          isBot: true,
          isConnected: true,
          inHand: false,
          needsToAct: false,
          canRaise: false,
          holeCards: [],
          revealedCards: null,
          lastAction: null,
          evaluatedHand: null,
          consecutiveTimeouts: 0,
        };
        table.players.push(bot);
        addLog(table, `${bot.name} joined seat ${seat + 1}`);
        broadcastRoomState(ctx);
        return;
      }

      if (msg.type === 'remove_bot') {
        if (table.hostId !== player.id) {
          sendJson(ws, { type: 'error', message: 'Only the host can remove a practice player.' });
          return;
        }
        const bot = table.players.find((p) => p.id === msg.playerId && p.isBot);
        if (!bot) return;
        if (table.activeTurnSeatIndex === bot.seatIndex && bot.inHand && !bot.folded) {
          applyPlayerAction(table, bot.id, 'fold');
        }
        removePlayerFromTable(table, bot.id);
        addLog(table, `${bot.name} left the table`);
        broadcastRoomState(ctx);
        return;
      }

      if (msg.type === 'update_config') {
        if (table.hostId !== player.id) {
          sendJson(ws, { type: 'error', message: 'Only the host can update table settings.' });
          return;
        }
        if (table.phase !== 'WAITING' && table.phase !== 'SHOWDOWN') {
          sendJson(ws, { type: 'error', message: 'Finish the current hand before changing stakes.' });
          return;
        }
        table.config = sanitizeConfig({ ...table.config, ...msg.config });
        addLog(
          table,
          `Stakes updated to $${table.config.smallBlind}/$${table.config.bigBlind}`
        );
        broadcastRoomState(ctx);
        return;
      }

      if (msg.type === 'send_chat') {
        const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 220) : '';
        if (!text) return;
        const chatMsg: ChatMessage = {
          id: crypto.randomUUID(),
          playerId: player.id,
          playerName: player.name,
          text,
          timestamp: Date.now(),
        };
        table.chatMessages.push(chatMsg);
        if (table.chatMessages.length > 60) {
          table.chatMessages = table.chatMessages.slice(-60);
        }
        for (const sock of ctx.sockets.keys()) {
          sendJson(sock, { type: 'chat_message', message: chatMsg });
        }
      }
    });

    ws.on('close', () => {
      if (!joinedRoomCode) return;
      const ctx = rooms.get(joinedRoomCode);
      if (!ctx) return;

      const meta = ctx.sockets.get(ws);
      ctx.sockets.delete(ws);

      if (meta?.playerId) {
        // Only mark disconnected if no other socket holds same playerId
        const stillOpen = Array.from(ctx.sockets.values()).some(
          (m) => m.playerId === meta.playerId
        );
        if (!stillOpen) {
          const p = ctx.table.players.find((pl) => pl.id === meta.playerId);
          if (p) {
            p.isConnected = false;
            reassignHostIfNeeded(ctx.table);
            broadcastRoomState(ctx);
          }
        }
      }
    });
  });

  // Periodic cleanup for abandoned rooms (> 45 mins with 0 sockets)
  setInterval(() => {
    const cutoff = Date.now() - 45 * 60 * 1000;
    for (const [code, ctx] of rooms.entries()) {
      if (ctx.sockets.size === 0 && ctx.lastActivity < cutoff) {
        clearRoomTimers(ctx);
        rooms.delete(code);
      }
    }
  }, 5 * 60 * 1000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Zikolo Poker House server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
