import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  LogOut,
  MessageSquare,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { cardKey } from '../shared/handEvaluator';
import type {
  ChatMessage,
  ClientMessage,
  PlayerActionType,
  PublicPlayer,
  RoomSnapshot,
  ServerMessage,
} from '../shared/types';
import { formatChips } from '../utils/session';
import {
  loadSavedMutePreference,
  playCue,
  setSoundMuted,
} from '../utils/sound';
import { ActionBar } from './ActionBar';
import { HandRankingsModal } from './HandRankingsModal';
import { PlayerSeat } from './PlayerSeat';
import { PlayingCard } from './PlayingCard';

interface PokerTableRoomProps {
  roomCode: string;
  playerName: string;
  playerToken: string;
  onLeaveRoom: () => void;
}

const SEAT_COORDS: Record<number, Array<{ x: number; y: number }>> = {
  2: [
    { x: 50, y: 90 },
    { x: 50, y: 10 },
  ],
  4: [
    { x: 50, y: 90 },
    { x: 10, y: 50 },
    { x: 50, y: 10 },
    { x: 90, y: 50 },
  ],
  6: [
    { x: 50, y: 90 },
    { x: 12, y: 72 },
    { x: 12, y: 26 },
    { x: 50, y: 10 },
    { x: 88, y: 26 },
    { x: 88, y: 72 },
  ],
  8: [
    { x: 50, y: 90 },
    { x: 18, y: 82 },
    { x: 8, y: 49 },
    { x: 18, y: 16 },
    { x: 50, y: 10 },
    { x: 82, y: 16 },
    { x: 92, y: 49 },
    { x: 82, y: 82 },
  ],
  9: [
    { x: 50, y: 90 },
    { x: 20, y: 83 },
    { x: 8, y: 53 },
    { x: 16, y: 19 },
    { x: 39, y: 10 },
    { x: 61, y: 10 },
    { x: 84, y: 19 },
    { x: 92, y: 53 },
    { x: 80, y: 83 },
  ],
};

function getSeatPosition(relIdx: number, maxSeats: number): { x: number; y: number } {
  const preset = SEAT_COORDS[maxSeats];
  if (preset && preset[relIdx]) {
    return preset[relIdx];
  }
  const angle = Math.PI / 2 + (2 * Math.PI * relIdx) / maxSeats;
  return {
    x: 50 + 41 * Math.cos(angle),
    y: 50 + 40 * Math.sin(angle),
  };
}

export function PokerTableRoom({
  roomCode,
  playerName,
  playerToken,
  onLeaveRoom,
}: PokerTableRoomProps) {
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [errorBanner, setErrorBanner] = useState<string>('');
  const [connStatus, setConnStatus] = useState<'connecting' | 'connected' | 'reconnecting'>(
    'connecting'
  );
  const [muted, setMuted] = useState<boolean>(() => loadSavedMutePreference());
  const [showRankings, setShowRankings] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'log'>('chat');
  const [unreadChat, setUnreadChat] = useState(0);
  const [chatDraft, setChatDraft] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [feltImgFailed, setFeltImgFailed] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const drawerOpenRef = useRef(drawerOpen);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    drawerOpenRef.current = drawerOpen;
    if (drawerOpen && drawerTab === 'chat') {
      setUnreadChat(0);
    }
  }, [drawerOpen, drawerTab]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length, drawerOpen]);

  useEffect(() => {
    let closedByUser = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnStatus('connected');
        setErrorBanner('');
        const joinMsg: ClientMessage = {
          type: 'join_room',
          roomCode,
          playerName,
          playerToken,
        };
        ws.send(JSON.stringify(joinMsg));
      };

      ws.onmessage = (event) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }

        if (msg.type === 'room_state') {
          setSnapshot(msg.snapshot);
          setChatMessages(msg.snapshot.table.chatMessages);
        } else if (msg.type === 'chat_message') {
          setChatMessages((prev) => {
            if (prev.some((m) => m.id === msg.message.id)) return prev;
            return [...prev, msg.message];
          });
          if (!drawerOpenRef.current) {
            setUnreadChat((c) => c + 1);
          }
        } else if (msg.type === 'error') {
          setErrorBanner(msg.message);
          setTimeout(() => {
            setErrorBanner((curr) => (curr === msg.message ? '' : curr));
          }, 4500);
        } else if (msg.type === 'kicked') {
          setErrorBanner(msg.message);
        } else if (msg.type === 'sound_cue') {
          playCue(msg.cue);
        }
      };

      ws.onclose = () => {
        if (closedByUser) return;
        setConnStatus('reconnecting');
        reconnectTimer = setTimeout(connect, 1500);
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [roomCode, playerName, playerToken]);

  const sendMessage = (msg: ClientMessage) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}/?room=${encodeURIComponent(roomCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setErrorBanner(`Share code ${roomCode} with your friends.`);
    }
  };

  const handleLeave = () => {
    sendMessage({ type: 'leave_seat' });
    onLeaveRoom();
  };

  const table = snapshot?.table ?? null;
  const self = snapshot?.self ?? null;

  const selfPlayer: PublicPlayer | null = useMemo(() => {
    if (!table || !self) return null;
    return table.players.find((p) => p.id === self.playerId) ?? null;
  }, [table, self]);

  const isHost = Boolean(table && selfPlayer && table.hostId === selfPlayer.id);
  const isMyTurn = Boolean(
    table &&
      selfPlayer &&
      table.activeTurnSeatIndex !== null &&
      table.activeTurnSeatIndex === selfPlayer.seatIndex &&
      !table.isAutoRunout
  );

  const winnerIds = useMemo(() => {
    return new Set((table?.winners ?? []).map((w) => w.playerId));
  }, [table?.winners]);

  const winningCardKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const w of table?.winners ?? []) {
      for (const c of w.bestCards) {
        keys.add(cardKey(c));
      }
    }
    return keys;
  }, [table?.winners]);

  const eligibleCount = useMemo(() => {
    if (!table) return 0;
    return table.players.filter((p) => !p.isSittingOut && p.chips > 0).length;
  }, [table]);

  // Rotate seats so selfPlayer is anchored at bottom center (relIdx === 0)
  const orderedSeats = useMemo(() => {
    if (!table) return [];
    const anchor = selfPlayer ? selfPlayer.seatIndex : 0;
    const seatMap = new Map<number, PublicPlayer>();
    for (const p of table.players) {
      seatMap.set(p.seatIndex, p);
    }

    const list: Array<{
      seatIndex: number;
      relIdx: number;
      player: PublicPlayer | null;
      coords: { x: number; y: number };
    }> = [];

    for (let relIdx = 0; relIdx < table.config.maxSeats; relIdx++) {
      const seatIndex = (anchor + relIdx) % table.config.maxSeats;
      list.push({
        seatIndex,
        relIdx,
        player: seatMap.get(seatIndex) ?? null,
        coords: getSeatPosition(relIdx, table.config.maxSeats),
      });
    }
    return list;
  }, [table, selfPlayer]);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatDraft.trim();
    if (!text) return;
    sendMessage({ type: 'send_chat', text });
    setChatDraft('');
  };

  if (!table) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0d1110] text-[#f3f1ec] p-6">
        <div className="rounded-2xl border border-white/10 bg-[#141a18] p-8 max-w-md w-full text-center space-y-4">
          <h1
            className="text-2xl font-semibold"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {errorBanner ? 'Could not enter table' : `Joining table ${roomCode}...`}
          </h1>
          <p className="text-sm text-[#a3ada8]">
            {errorBanner || 'Connecting to the live card room server.'}
          </p>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="min-h-[42px] px-5 py-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-sm font-medium cursor-pointer"
          >
            Back to Lobby
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#0d1110] text-[#f3f1ec] overflow-hidden">
      {/* Compact Table Top Bar */}
      <header className="border-b border-white/[0.08] bg-[#101513] px-4 sm:px-6 py-2.5 shrink-0">
        <div className="mx-auto max-w-[1440px] flex items-center justify-between gap-4">
          {/* Left: Brand & Table Info */}
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="text-lg font-semibold tracking-tight text-[#f3f1ec] whitespace-nowrap shrink-0"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Zikolo Poker House
            </span>
            <span className="hidden sm:inline text-white/20" aria-hidden="true">
              /
            </span>
            <div className="hidden sm:flex items-center gap-2 text-xs text-[#9ea8a3] truncate">
              <span className="font-medium text-[#e2e0da] truncate">{table.config.tableName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap">
                {formatChips(table.config.smallBlind)}/{formatChips(table.config.bigBlind)}
              </span>
              {table.handNumber > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums whitespace-nowrap">
                    Hand #{table.handNumber}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Center/Right: Room Code + Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {connStatus === 'reconnecting' && (
              <span className="text-xs text-amber-300 font-medium mr-1">Reconnecting...</span>
            )}

            <button
              type="button"
              onClick={handleCopyInvite}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-white/12 bg-[#161c1a] hover:border-amber-400/50 text-xs font-medium text-[#f3f1ec] flex items-center gap-2 cursor-pointer whitespace-nowrap"
              title="Copy shareable invite link"
            >
              <span className="font-mono tracking-wider text-amber-300">{table.roomCode}</span>
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="hidden sm:inline text-emerald-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#9ea8a3]" />
                  <span className="hidden sm:inline text-[#c8d0cc]">Invite</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowRankings(true)}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] text-xs font-medium text-[#c8d0cc] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="View table rules and hand rankings"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Rules</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              className="min-h-[36px] w-9 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] text-[#c8d0cc] flex items-center justify-center cursor-pointer"
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
              title={muted ? 'Unmute sounds' : 'Mute sounds'}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className={`relative min-h-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                drawerOpen
                  ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                  : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.08] text-[#c8d0cc]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Chat</span>
              {unreadChat > 0 && (
                <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 font-mono text-[10px] font-bold text-[#111513]">
                  {unreadChat}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleLeave}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-rose-500/15 hover:border-rose-500/40 hover:text-rose-200 text-xs font-medium text-[#c8d0cc] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="Leave table"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Leave</span>
            </button>
          </div>
        </div>
      </header>

      {/* Error Toast */}
      {errorBanner && (
        <div className="mx-auto mt-2 px-4 py-1.5 rounded-lg border border-rose-500/40 bg-rose-950/80 text-xs text-rose-200 shadow-lg z-30">
          {errorBanner}
        </div>
      )}

      {/* Unanimous Rebuy Vote Banner */}
      {table.rebuyRequest &&
        selfPlayer &&
        table.rebuyRequest.requiredVoterIds.includes(selfPlayer.id) && (
          <div className="mx-auto mt-2 px-4 py-2 rounded-xl border border-amber-400/50 bg-[#181f1c] text-xs sm:text-sm text-[#f3f1ec] shadow-xl z-30 flex flex-wrap items-center justify-center gap-3">
            <span>
              <strong className="text-amber-300">{table.rebuyRequest.requesterName}</strong>{' '}
              requests a half-stake rebuy ({formatChips(table.rebuyRequest.amount)}). Unanimous
              agreement required ({table.rebuyRequest.approvedVoterIds.length}/
              {table.rebuyRequest.requiredVoterIds.length}).
            </span>
            {table.rebuyRequest.approvedVoterIds.includes(selfPlayer.id) ? (
              <span className="font-mono text-xs text-emerald-300">
                Approved · Waiting for others
              </span>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => sendMessage({ type: 'vote_rebuy', approve: true })}
                  className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0c1411] text-xs font-semibold cursor-pointer"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => sendMessage({ type: 'vote_rebuy', approve: false })}
                  className="px-3 py-1 rounded-lg border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-xs font-semibold cursor-pointer"
                >
                  Decline
                </button>
              </div>
            )}
          </div>
        )}

      {/* Main Arena + Optional Side Drawer */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Table Viewport */}
        <main className="flex-1 flex flex-col justify-center items-center p-3 sm:p-6 min-w-0 overflow-y-auto md:overflow-hidden">
          {/* Desktop Oval Felt Table */}
          <div className="hidden md:block relative w-full max-w-[1060px] h-full max-h-[600px] min-h-[450px]">
            {/* Felt Surface */}
            <div className="absolute inset-x-[9%] inset-y-[12%] rounded-[999px] border-[10px] border-[#352218] shadow-[0_28px_70px_rgba(0,0,0,0.85),inset_0_0_50px_rgba(0,0,0,0.6)] overflow-hidden">
              {!feltImgFailed ? (
                <img
                  src="/src/assets/images/poker_felt_texture_1797071502142.jpg"
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  onError={() => setFeltImgFailed(true)}
                  className="h-full w-full object-cover scale-125 opacity-95"
                />
              ) : (
                <div className="h-full w-full bg-[radial-gradient(ellipse_at_center,_#165b3d_0%,_#0d3a26_70%,_#072417_100%)]" />
              )}
              <div className="absolute inset-4 rounded-[999px] border border-amber-200/15 pointer-events-none" />
              <div className="absolute inset-0 bg-black/15 pointer-events-none" />
            </div>

            {/* Center Pot, Community Cards & Showdown Callout */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-24">
              {/* Pot Display */}
              {table.totalPot > 0 && (
                <div className="mb-3 flex flex-col items-center gap-1">
                  <div className="rounded-lg bg-[#0d1210]/85 border border-amber-400/35 px-4 py-1 shadow-md">
                    <span className="text-[11px] uppercase tracking-wider text-[#9ea8a3] mr-2">
                      Pot
                    </span>
                    <span className="font-mono text-base font-bold text-amber-300 tabular-nums">
                      {formatChips(table.totalPot)}
                    </span>
                  </div>
                  {table.pots.length > 1 && (
                    <div className="flex items-center gap-2 text-[11px] font-mono text-[#c8d0cc] tabular-nums">
                      {table.pots.map((pot, idx) => (
                        <span key={idx} className="bg-black/50 px-2 py-0.5 rounded">
                          {idx === 0 ? 'Main' : `Side ${idx}`}: {formatChips(pot.amount)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Community Cards (5 slots) */}
              {table.phase !== 'WAITING' ? (
                <div className="flex items-center justify-center gap-2 sm:gap-2.5">
                  {[0, 1, 2, 3, 4].map((slotIdx) => {
                    const card = table.communityCards[slotIdx];
                    if (!card) {
                      return (
                        <div
                          key={slotIdx}
                          className="w-[68px] h-24 sm:w-[76px] sm:h-[108px] rounded-xl border border-dashed border-white/15 bg-black/15"
                        />
                      );
                    }
                    return (
                      <PlayingCard
                        key={cardKey(card)}
                        card={card}
                        size="lg"
                        highlighted={
                          table.phase === 'SHOWDOWN' && winningCardKeys.has(cardKey(card))
                        }
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="text-center max-w-sm pointer-events-auto space-y-2 rounded-2xl bg-[#0d1210]/70 border border-white/10 px-6 py-4 backdrop-blur-xs">
                  <p
                    className="text-lg font-semibold text-[#f3f1ec]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {table.config.tableName}
                  </p>
                  <p className="text-xs text-[#b8c0bc]">
                    Share code <span className="font-mono text-amber-300">{table.roomCode}</span> or
                    click <span className="text-[#f3f1ec] font-medium">Invite</span> to bring friends
                    to the table.
                  </p>
                </div>
              )}

              {/* Showdown Winners Banner */}
              {table.phase === 'SHOWDOWN' && table.winners.length > 0 && (
                <div className="mt-3 rounded-xl border border-amber-400/50 bg-[#0d1210]/90 px-4 py-2 text-center shadow-xl max-w-md">
                  {table.winners.map((w) => (
                    <p key={w.playerId} className="text-xs sm:text-sm text-[#f3f1ec]">
                      <span className="font-semibold text-amber-300">{w.playerName}</span> won{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {formatChips(w.amount)}
                      </span>{' '}
                      <span className="text-[#b8c0bc]">· {w.handDescription}</span>
                    </p>
                  ))}
                </div>
              )}
            </div>

            {/* Seated Players Around Oval */}
            {orderedSeats.map(({ seatIndex, player, coords }) => (
              <div
                key={seatIndex}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20"
                style={{ left: `${coords.x}%`, top: `${coords.y}%` }}
              >
                <PlayerSeat
                  seatIndex={seatIndex}
                  player={player}
                  isSelf={Boolean(player && selfPlayer && player.id === selfPlayer.id)}
                  isSelfSeated={Boolean(selfPlayer)}
                  isHostViewer={isHost}
                  isDealer={table.phase !== 'WAITING' && table.dealerSeatIndex === seatIndex}
                  isSmallBlind={
                    table.phase !== 'WAITING' && table.smallBlindSeatIndex === seatIndex
                  }
                  isBigBlind={table.phase !== 'WAITING' && table.bigBlindSeatIndex === seatIndex}
                  isActiveTurn={table.activeTurnSeatIndex === seatIndex && !table.isAutoRunout}
                  isWinner={Boolean(player && winnerIds.has(player.id))}
                  winningCardKeys={winningCardKeys}
                  turnDeadline={table.turnDeadline}
                  turnTimerSeconds={table.config.turnTimerSeconds}
                  selfHoleCards={self?.holeCards ?? []}
                  isEliminated={Boolean(snapshot?.isEliminated)}
                  onTakeSeat={(idx) => sendMessage({ type: 'take_seat', seatIndex: idx })}
                  onAddBot={(idx) => sendMessage({ type: 'add_bot', seatIndex: idx })}
                  onRemoveBot={(pid) => sendMessage({ type: 'remove_bot', playerId: pid })}
                />
              </div>
            ))}
          </div>

          {/* Mobile Responsive Table View */}
          <div className="md:hidden w-full flex flex-col gap-4 my-auto">
            {/* Opponents Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              {orderedSeats
                .filter((s) => !selfPlayer || s.seatIndex !== selfPlayer.seatIndex)
                .map(({ seatIndex, player }) => (
                  <div
                    key={seatIndex}
                    className="flex justify-center py-1"
                  >
                    <PlayerSeat
                      seatIndex={seatIndex}
                      player={player}
                      isSelf={false}
                      isSelfSeated={Boolean(selfPlayer)}
                      isHostViewer={isHost}
                      isDealer={table.phase !== 'WAITING' && table.dealerSeatIndex === seatIndex}
                      isSmallBlind={
                        table.phase !== 'WAITING' && table.smallBlindSeatIndex === seatIndex
                      }
                      isBigBlind={table.phase !== 'WAITING' && table.bigBlindSeatIndex === seatIndex}
                      isActiveTurn={
                        table.activeTurnSeatIndex === seatIndex && !table.isAutoRunout
                      }
                      isWinner={Boolean(player && winnerIds.has(player.id))}
                      winningCardKeys={winningCardKeys}
                      turnDeadline={table.turnDeadline}
                      turnTimerSeconds={table.config.turnTimerSeconds}
                      selfHoleCards={[]}
                      isEliminated={Boolean(snapshot?.isEliminated)}
                      onTakeSeat={(idx) => sendMessage({ type: 'take_seat', seatIndex: idx })}
                      onAddBot={(idx) => sendMessage({ type: 'add_bot', seatIndex: idx })}
                      onRemoveBot={(pid) => sendMessage({ type: 'remove_bot', playerId: pid })}
                    />
                  </div>
                ))}
            </div>

            {/* Mobile Felt Board */}
            <div className="rounded-2xl border-4 border-[#352218] bg-[radial-gradient(ellipse_at_center,_#165b3d_0%,_#0b2b1d_100%)] p-4 flex flex-col items-center gap-3 shadow-xl">
              {table.totalPot > 0 && (
                <div className="rounded-md bg-black/50 border border-amber-400/35 px-3 py-1 font-mono text-sm font-bold text-amber-300 tabular-nums">
                  Pot {formatChips(table.totalPot)}
                </div>
              )}

              {table.phase !== 'WAITING' ? (
                <div className="flex items-center justify-center gap-1.5">
                  {[0, 1, 2, 3, 4].map((slotIdx) => {
                    const card = table.communityCards[slotIdx];
                    return card ? (
                      <PlayingCard
                        key={cardKey(card)}
                        card={card}
                        size="sm"
                        highlighted={
                          table.phase === 'SHOWDOWN' && winningCardKeys.has(cardKey(card))
                        }
                      />
                    ) : (
                      <div
                        key={slotIdx}
                        className="w-10 h-14 rounded-md border border-dashed border-white/20 bg-black/15"
                      />
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-center text-[#d4dad7]">
                  Share room code <span className="font-mono text-amber-300">{table.roomCode}</span>
                </p>
              )}

              {table.phase === 'SHOWDOWN' && table.winners.length > 0 && (
                <div className="text-center text-xs text-amber-200 bg-black/55 rounded-lg px-3 py-1.5">
                  {table.winners.map((w) => (
                    <div key={w.playerId}>
                      <span className="font-semibold">{w.playerName}</span> won{' '}
                      {formatChips(w.amount)} ({w.handDescription})
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile Self Seat */}
            {selfPlayer && (
              <div className="flex justify-center py-1">
                <PlayerSeat
                  seatIndex={selfPlayer.seatIndex}
                  player={selfPlayer}
                  isSelf={true}
                  isSelfSeated={true}
                  isHostViewer={isHost}
                  isDealer={
                    table.phase !== 'WAITING' && table.dealerSeatIndex === selfPlayer.seatIndex
                  }
                  isSmallBlind={
                    table.phase !== 'WAITING' &&
                    table.smallBlindSeatIndex === selfPlayer.seatIndex
                  }
                  isBigBlind={
                    table.phase !== 'WAITING' && table.bigBlindSeatIndex === selfPlayer.seatIndex
                  }
                  isActiveTurn={
                    table.activeTurnSeatIndex === selfPlayer.seatIndex && !table.isAutoRunout
                  }
                  isWinner={winnerIds.has(selfPlayer.id)}
                  winningCardKeys={winningCardKeys}
                  turnDeadline={table.turnDeadline}
                  turnTimerSeconds={table.config.turnTimerSeconds}
                  selfHoleCards={self?.holeCards ?? []}
                  onTakeSeat={() => {}}
                  onAddBot={() => {}}
                  onRemoveBot={() => {}}
                />
              </div>
            )}
          </div>
        </main>

        {/* Collapsible Chat & Hand Log Drawer */}
        {drawerOpen && (
          <aside className="w-80 max-w-full border-l border-white/10 bg-[#121715] flex flex-col shrink-0 z-30 absolute right-0 inset-y-0 lg:static shadow-2xl lg:shadow-none">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
              <div className="flex items-center gap-1 rounded-lg bg-[#0d1110] p-1 border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerTab('chat');
                    setUnreadChat(0);
                  }}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                    drawerTab === 'chat'
                      ? 'bg-[#1f2825] text-[#f3f1ec]'
                      : 'text-[#8c9691] hover:text-white'
                  }`}
                >
                  Table Chat
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('log')}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                    drawerTab === 'log'
                      ? 'bg-[#1f2825] text-[#f3f1ec]'
                      : 'text-[#8c9691] hover:text-white'
                  }`}
                >
                  Hand Log
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="text-xs text-[#9ea8a3] hover:text-white px-2 py-1 cursor-pointer"
              >
                Close
              </button>
            </div>

            {drawerTab === 'chat' ? (
              <>
                <div className="flex-1 overflow-y-auto subtle-scroll p-4 space-y-3">
                  {chatMessages.length === 0 ? (
                    <p className="text-xs text-[#7c8782] text-center mt-8">
                      No messages yet. Say hello to the table.
                    </p>
                  ) : (
                    chatMessages.map((m) => (
                      <div key={m.id} className="text-xs leading-relaxed">
                        <span className="font-semibold text-amber-300 mr-1.5">
                          {m.playerName}:
                        </span>
                        <span className="text-[#e2e0da] break-words">{m.text}</span>
                      </div>
                    ))
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form
                  onSubmit={handleSendChat}
                  className="border-t border-white/10 p-3 flex items-center gap-2"
                >
                  <input
                    type="text"
                    maxLength={220}
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder={selfPlayer ? 'Message table...' : 'Sit to chat...'}
                    disabled={!selfPlayer}
                    className="flex-1 min-h-[38px] rounded-lg border border-white/12 bg-[#0d1110] px-3 text-xs text-[#f3f1ec] placeholder-[#65706b] focus:border-amber-400 focus:outline-none disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={!selfPlayer || !chatDraft.trim()}
                    aria-label="Send message"
                    className="h-[38px] w-[38px] rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#111513] flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto subtle-scroll p-4 space-y-2">
                {table.actionLog.length === 0 ? (
                  <p className="text-xs text-[#7c8782] text-center mt-8">
                    Actions and pot results will appear here.
                  </p>
                ) : (
                  [...table.actionLog].reverse().map((entry) => (
                    <p
                      key={entry.id}
                      className="text-xs text-[#c8d0cc] border-b border-white/[0.05] pb-1.5"
                    >
                      {entry.text}
                    </p>
                  ))
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Action Console */}
      <ActionBar
        phase={table.phase}
        config={table.config}
        totalPot={table.totalPot}
        currentBet={table.currentBet}
        minRaiseIncrement={table.minRaiseIncrement}
        selfPlayer={selfPlayer}
        selfBestHand={self?.currentBestHand ?? null}
        isMyTurn={isMyTurn}
        isHost={isHost}
        isAutoRunout={table.isAutoRunout}
        eligibleCount={eligibleCount}
        openSeatCount={table.config.maxSeats - table.players.length}
        liveHumanCount={table.players.filter((p) => !p.isBot && p.isConnected).length}
        botCount={table.players.filter((p) => p.isBot).length}
        nextHandAt={table.nextHandAt}
        turnDeadline={table.turnDeadline}
        turnTimerSeconds={table.config.turnTimerSeconds}
        playerToken={playerToken}
        isEliminated={Boolean(snapshot?.isEliminated)}
        rebuyDenied={Boolean(snapshot?.rebuyDenied)}
        rebuyRequest={table.rebuyRequest}
        onAction={(action: PlayerActionType, amount?: number) =>
          sendMessage({ type: 'player_action', action, amount })
        }
        onStartHand={() => sendMessage({ type: 'start_hand' })}
        onAddBot={() => sendMessage({ type: 'add_bot' })}
        onRequestRebuy={() => sendMessage({ type: 'request_rebuy' })}
        onShowCards={() => sendMessage({ type: 'show_cards' })}
        onToggleSitOut={() => sendMessage({ type: 'toggle_sit_out' })}
      />

      <HandRankingsModal open={showRankings} onClose={() => setShowRankings(false)} />
    </div>
  );
}
