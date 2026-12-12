import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Check, Link2, Users } from 'lucide-react';
import type { TableConfig } from '../shared/types';
import { formatChips } from '../utils/session';
import { HandRankingsModal, HOUSE_TABLE_RULES } from './HandRankingsModal';

interface LobbyScreenProps {
  initialRoomCode: string;
  initialPlayerName: string;
  onEnterRoom: (roomCode: string, playerName: string) => void;
}

interface RoomPreview {
  exists: boolean;
  roomCode: string;
  tableName: string;
  playerCount: number;
  maxSeats: number;
  smallBlind: number;
  bigBlind: number;
  startingStack: number;
}

const STAKES_PRESETS = [
  { label: '$5 / $10', smallBlind: 5, bigBlind: 10 },
  { label: '$10 / $20', smallBlind: 10, bigBlind: 20 },
  { label: '$25 / $50', smallBlind: 25, bigBlind: 50 },
  { label: '$50 / $100', smallBlind: 50, bigBlind: 100 },
];

const STACK_PRESETS = [500, 1000, 2500, 5000];
const TIMER_OPTIONS = [
  { label: '15s', value: 15 },
  { label: '25s (Auto-Fold)', value: 25 },
];

export function LobbyScreen({
  initialRoomCode,
  initialPlayerName,
  onEnterRoom,
}: LobbyScreenProps) {
  const [mode, setMode] = useState<'create' | 'join'>(
    initialRoomCode ? 'join' : 'create'
  );
  const [playerName, setPlayerName] = useState(initialPlayerName);
  const [tableName, setTableName] = useState('Friday Night Table');
  const [stakesIdx, setStakesIdx] = useState(1); // $10/$20 default
  const [startingStack, setStartingStack] = useState(1000);
  const [maxSeats, setMaxSeats] = useState(8);
  const [turnTimerSeconds, setTurnTimerSeconds] = useState(25);

  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [roomPreview, setRoomPreview] = useState<RoomPreview | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [modalTab, setModalTab] = useState<'rankings' | 'rules'>('rankings');
  const [feltFailed, setFeltFailed] = useState(false);

  // Live lookup when a 6-character code is entered
  useEffect(() => {
    const clean = joinCode.trim().toUpperCase();
    if (clean.length !== 6) {
      setRoomPreview(null);
      setLookupError('');
      return;
    }

    const controller = new AbortController();
    fetch(`/api/rooms/${encodeURIComponent(clean)}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          setRoomPreview(null);
          setLookupError('No active table found with that code.');
          return;
        }
        const data = (await res.json()) as RoomPreview;
        setRoomPreview(data);
        setLookupError('');
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRoomPreview(null);
        }
      });

    return () => controller.abort();
  }, [joinCode]);

  async function handleCreateTable(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const cleanName = playerName.trim();
    if (!cleanName) {
      setFormError('Enter your display name to sit at the table.');
      return;
    }

    setSubmitting(true);
    try {
      const stake = STAKES_PRESETS[stakesIdx];
      const payload: TableConfig = {
        tableName: tableName.trim() || 'Friday Night Table',
        smallBlind: stake.smallBlind,
        bigBlind: stake.bigBlind,
        startingStack,
        maxSeats,
        turnTimerSeconds,
      };
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error('Could not create table.');
      }
      const data = (await res.json()) as { roomCode: string };
      onEnterRoom(data.roomCode, cleanName);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to start table.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoinTable(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const cleanName = playerName.trim();
    const cleanCode = joinCode.trim().toUpperCase();
    if (!cleanName) {
      setFormError('Enter your display name before joining.');
      return;
    }
    if (cleanCode.length !== 6) {
      setFormError('Enter the 6-character table code shared by your host.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(cleanCode)}`);
      if (!res.ok) {
        setFormError('No active table matches that code. Double-check with your host.');
        return;
      }
      onEnterRoom(cleanCode, cleanName);
    } catch {
      setFormError('Could not connect to server.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#0d1110] text-[#f3f1ec]">
      {/* Strict 3-Zone Top Bar */}
      <header className="border-b border-white/[0.08] bg-[#101513]">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-8 px-6 py-4">
          <a
            href="/"
            className="text-xl font-semibold tracking-tight text-[#f3f1ec] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Zikolo Poker House
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#a3ada8]">
            <button
              type="button"
              onClick={() => setMode('create')}
              className="hover:text-[#f3f1ec] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Host Table
            </button>
            <button
              type="button"
              onClick={() => setMode('join')}
              className="hover:text-[#f3f1ec] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Join Table
            </button>
            <a
              href="#table-rules"
              className="hover:text-[#f3f1ec] transition-colors whitespace-nowrap shrink-0"
            >
              Table Rules
            </a>
            <button
              type="button"
              onClick={() => {
                setModalTab('rankings');
                setShowRulesModal(true);
              }}
              className="hover:text-[#f3f1ec] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Hand Rankings
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setMode(mode === 'create' ? 'join' : 'create')}
              className="min-h-[40px] px-4 py-2 text-sm font-semibold rounded-lg bg-amber-500 text-[#111513] hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {mode === 'create' ? 'Join with Code' : 'Create Table'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-[1240px] px-6 py-10 lg:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left Column: Atmospheric Table Showcase & Rules */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <p className="text-xs font-medium tracking-wide text-amber-400/90">
                Private No-Limit Texas Hold&apos;em · Real-Time Multiplayer
              </p>
              <h1
                className="text-4xl sm:text-5xl font-semibold tracking-tight text-[#f3f1ec] leading-[1.08]"
                style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
              >
                Gather your friends around a private felt table.
              </h1>
              <p className="text-base text-[#a3ada8] leading-relaxed max-w-xl">
                Spin up a private room in seconds, share the six-character code, and deal live
                hands with full side-pot resolution, turn clocks, and table chat—no accounts or
                downloads required.
              </p>
            </div>

            {/* Table Preview Visual */}
            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#141a18] min-h-[260px] sm:min-h-[310px] flex items-end">
              {!feltFailed ? (
                <img
                  src="/src/assets/images/poker_felt_texture_1797071502142.jpg"
                  alt="Zikolo Poker House emerald felt poker table with mahogany rail"
                  referrerPolicy="no-referrer"
                  onError={() => setFeltFailed(true)}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_#165b3d_0%,_#0b2b1d_70%,_#1a120d_100%)]" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0d1110] via-[#0d1110]/35 to-transparent" />
              <div
                id="how-it-works"
                className="relative z-10 w-full p-6 grid grid-cols-1 sm:grid-cols-3 gap-5 border-t border-white/10 bg-[#0d1110]/70 backdrop-blur-xs"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
                    <Users className="h-3.5 w-3.5" />
                    <span>2 to 9 Seats</span>
                  </div>
                  <p className="mt-1 text-xs text-[#c8d0cc] leading-relaxed">
                    Automatic heads-up and full-ring blind rotation with knockout elimination.
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
                    <Link2 className="h-3.5 w-3.5" />
                    <span>Instant Room Link</span>
                  </div>
                  <p className="mt-1 text-xs text-[#c8d0cc] leading-relaxed">
                    Share a direct table URL so friends land straight in an open seat.
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Server-Dealt Deck</span>
                  </div>
                  <p className="mt-1 text-xs text-[#c8d0cc] leading-relaxed">
                    Hole cards stay private on the server until showdown.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Host or Join Form */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="flex-1 rounded-2xl border border-white/10 bg-[#141a18] p-6 sm:p-7 flex flex-col justify-between">
              <div>
                {/* Segmented Mode Switch */}
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0d1110] p-1 border border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('create');
                      setFormError('');
                    }}
                    className={`min-h-[40px] rounded-md text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      mode === 'create'
                        ? 'bg-[#1f2825] text-[#f3f1ec] shadow-xs'
                        : 'text-[#8c9691] hover:text-[#f3f1ec]'
                    }`}
                  >
                    Create Table
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('join');
                      setFormError('');
                    }}
                    className={`min-h-[40px] rounded-md text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      mode === 'join'
                        ? 'bg-[#1f2825] text-[#f3f1ec] shadow-xs'
                        : 'text-[#8c9691] hover:text-[#f3f1ec]'
                    }`}
                  >
                    Join with Code
                  </button>
                </div>

                {/* Display Name (Shared) */}
                <div className="mt-6">
                  <label
                    htmlFor="player-name-input"
                    className="block text-xs font-medium text-[#b8c0bc] mb-2"
                  >
                    Your Table Name
                  </label>
                  <input
                    id="player-name-input"
                    type="text"
                    maxLength={20}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="e.g. Alex"
                    className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0d1110] px-3.5 text-sm text-[#f3f1ec] placeholder-[#65706b] focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {mode === 'create' ? (
                  <form id="create-table-form" onSubmit={handleCreateTable} className="mt-5 space-y-5">
                    <div>
                      <label
                        htmlFor="table-name-input"
                        className="block text-xs font-medium text-[#b8c0bc] mb-2"
                      >
                        Table Name
                      </label>
                      <input
                        id="table-name-input"
                        type="text"
                        maxLength={36}
                        value={tableName}
                        onChange={(e) => setTableName(e.target.value)}
                        placeholder="Friday Night Table"
                        className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0d1110] px-3.5 text-sm text-[#f3f1ec] placeholder-[#65706b] focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[#b8c0bc] mb-2">
                        Blinds (Small / Big)
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {STAKES_PRESETS.map((preset, idx) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setStakesIdx(idx)}
                            className={`min-h-[40px] rounded-lg border text-xs font-mono tabular-nums font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              stakesIdx === idx
                                ? 'border-amber-400/80 bg-amber-500/15 text-amber-300'
                                : 'border-white/10 bg-[#0d1110] text-[#b8c0bc] hover:border-white/20'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[#b8c0bc] mb-2">
                        Starting Stack
                      </span>
                      <div className="grid grid-cols-4 gap-2">
                        {STACK_PRESETS.map((stack) => (
                          <button
                            key={stack}
                            type="button"
                            onClick={() => setStartingStack(stack)}
                            className={`min-h-[40px] rounded-lg border text-xs font-mono tabular-nums font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              startingStack === stack
                                ? 'border-amber-400/80 bg-amber-500/15 text-amber-300'
                                : 'border-white/10 bg-[#0d1110] text-[#b8c0bc] hover:border-white/20'
                            }`}
                          >
                            {formatChips(stack)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="max-seats-select"
                          className="block text-xs font-medium text-[#b8c0bc] mb-2"
                        >
                          Table Size
                        </label>
                        <select
                          id="max-seats-select"
                          value={maxSeats}
                          onChange={(e) => setMaxSeats(Number(e.target.value))}
                          className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0d1110] px-3 text-sm text-[#f3f1ec] focus:border-amber-400 focus:outline-none"
                        >
                          {[2, 4, 6, 8, 9].map((n) => (
                            <option key={n} value={n}>
                              {n} Players Max
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="turn-timer-select"
                          className="block text-xs font-medium text-[#b8c0bc] mb-2"
                        >
                          Turn Clock
                        </label>
                        <select
                          id="turn-timer-select"
                          value={turnTimerSeconds}
                          onChange={(e) => setTurnTimerSeconds(Number(e.target.value))}
                          className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0d1110] px-3 text-sm text-[#f3f1ec] focus:border-amber-400 focus:outline-none"
                        >
                          {TIMER_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </form>
                ) : (
                  <form id="join-table-form" onSubmit={handleJoinTable} className="mt-5 space-y-5">
                    <div>
                      <label
                        htmlFor="room-code-input"
                        className="block text-xs font-medium text-[#b8c0bc] mb-2"
                      >
                        6-Character Table Code
                      </label>
                      <input
                        id="room-code-input"
                        type="text"
                        maxLength={6}
                        value={joinCode}
                        onChange={(e) =>
                          setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                        }
                        placeholder="e.g. XK49MP"
                        className="w-full min-h-[48px] rounded-lg border border-white/12 bg-[#0d1110] px-4 font-mono text-lg tracking-[0.22em] uppercase text-[#f3f1ec] placeholder-[#65706b] focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    {roomPreview && (
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#f3f1ec] flex items-center gap-1.5">
                            <Check className="h-4 w-4 text-emerald-400" />
                            {roomPreview.tableName}
                          </span>
                          <span className="font-mono text-xs text-emerald-300 tabular-nums">
                            {roomPreview.playerCount}/{roomPreview.maxSeats} seated
                          </span>
                        </div>
                        <p className="text-xs text-[#b8c0bc] font-mono tabular-nums">
                          Blinds {formatChips(roomPreview.smallBlind)}/{formatChips(roomPreview.bigBlind)} ·{' '}
                          Stack {formatChips(roomPreview.startingStack)}
                        </p>
                      </div>
                    )}

                    {lookupError && (
                      <p className="text-xs text-rose-400">{lookupError}</p>
                    )}
                  </form>
                )}

                {formError && (
                  <p className="mt-4 text-xs text-rose-400" role="alert">
                    {formError}
                  </p>
                )}
              </div>

              <div className="mt-7 pt-5 border-t border-white/[0.08]">
                <button
                  type="submit"
                  form={mode === 'create' ? 'create-table-form' : 'join-table-form'}
                  disabled={submitting}
                  className="w-full min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#111513] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>
                    {submitting
                      ? 'Opening Table...'
                      : mode === 'create'
                      ? 'Open Private Table'
                      : 'Sit at Table'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Home Page Table Rules Section (Always visible before joining) */}
        <section
          id="table-rules"
          className="mt-14 pt-10 border-t border-white/[0.08]"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-medium tracking-wide text-amber-400/90">
                House Rules · Before You Sit
              </p>
              <h2
                className="text-2xl sm:text-3xl font-semibold text-[#f3f1ec] mt-1"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Zikolo Poker House Table Rules
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setModalTab('rankings');
                setShowRulesModal(true);
              }}
              className="self-start sm:self-auto min-h-[38px] px-4 py-1.5 rounded-lg border border-white/12 bg-[#141a18] hover:border-amber-400/50 text-xs font-medium text-[#e2e0da] transition-colors cursor-pointer whitespace-nowrap"
            >
              View Hand Rankings
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6">
            {HOUSE_TABLE_RULES.map((rule) => (
              <div
                key={rule.index}
                className="border-t border-white/[0.08] pt-4 space-y-1.5"
              >
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs text-amber-400 tabular-nums">
                    {rule.index}
                  </span>
                  <h3 className="text-base font-semibold text-[#f3f1ec]">
                    {rule.title}
                  </h3>
                </div>
                <p className="text-sm text-[#a3ada8] leading-relaxed pl-7">
                  {rule.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <HandRankingsModal
        open={showRulesModal}
        initialTab={modalTab}
        onClose={() => setShowRulesModal(false)}
      />
    </div>
  );
}
