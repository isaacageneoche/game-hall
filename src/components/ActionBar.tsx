import { useEffect, useState } from 'react';
import { Bot, Clock, Eye, Play, RefreshCw } from 'lucide-react';
import type {
  EvaluatedHand,
  GamePhase,
  PlayerActionType,
  PublicPlayer,
  RebuyVoteRequest,
  TableConfig,
} from '../shared/types';
import { formatChips } from '../utils/session';

interface ActionBarProps {
  phase: GamePhase;
  config: TableConfig;
  totalPot: number;
  currentBet: number;
  minRaiseIncrement: number;
  selfPlayer: PublicPlayer | null;
  selfBestHand: EvaluatedHand | null;
  isMyTurn: boolean;
  isHost: boolean;
  isAutoRunout: boolean;
  eligibleCount: number;
  openSeatCount: number;
  liveHumanCount: number;
  botCount: number;
  nextHandAt: number | null;
  turnDeadline: number | null;
  turnTimerSeconds: number;
  playerToken: string;
  isEliminated: boolean;
  rebuyDenied: boolean;
  rebuyRequest: RebuyVoteRequest | null;
  onAction: (action: PlayerActionType, amount?: number) => void;
  onStartHand: () => void;
  onAddBot: () => void;
  onRequestRebuy: () => void;
  onShowCards: () => void;
  onToggleSitOut: () => void;
}

export function ActionBar({
  phase,
  config,
  totalPot,
  currentBet,
  minRaiseIncrement,
  selfPlayer,
  selfBestHand,
  isMyTurn,
  isHost,
  isAutoRunout,
  eligibleCount,
  openSeatCount,
  liveHumanCount,
  botCount,
  nextHandAt,
  turnDeadline,
  turnTimerSeconds,
  playerToken,
  isEliminated,
  rebuyDenied,
  rebuyRequest,
  onAction,
  onStartHand,
  onAddBot,
  onRequestRebuy,
  onShowCards,
  onToggleSitOut,
}: ActionBarProps) {
  const maxTotal = selfPlayer ? selfPlayer.betThisStreet + selfPlayer.chips : 0;
  const toCall = selfPlayer ? Math.max(0, currentBet - selfPlayer.betThisStreet) : 0;
  const canRaise = Boolean(selfPlayer && maxTotal > currentBet);
  const minRaiseTo = Math.min(
    maxTotal,
    currentBet === 0 ? config.bigBlind : currentBet + minRaiseIncrement
  );

  const [raiseAmount, setRaiseAmount] = useState<number>(minRaiseTo);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [turnSecLeft, setTurnSecLeft] = useState<number | null>(null);
  const [turnPctLeft, setTurnPctLeft] = useState<number>(100);

  useEffect(() => {
    setRaiseAmount(minRaiseTo);
  }, [minRaiseTo, phase, currentBet]);

  useEffect(() => {
    if (!isMyTurn || !turnDeadline || turnTimerSeconds <= 0) {
      setTurnSecLeft(null);
      setTurnPctLeft(100);
      return;
    }
    const tickTurn = () => {
      const ms = Math.max(0, turnDeadline - Date.now());
      setTurnSecLeft(Math.ceil(ms / 1000));
      setTurnPctLeft(Math.min(100, Math.max(0, (ms / (turnTimerSeconds * 1000)) * 100)));
    };
    tickTurn();
    const id = setInterval(tickTurn, 120);
    return () => clearInterval(id);
  }, [isMyTurn, turnDeadline, turnTimerSeconds]);

  useEffect(() => {
    if (!nextHandAt || phase !== 'SHOWDOWN') {
      setCountdownSec(null);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((nextHandAt - Date.now()) / 1000));
      setCountdownSec(left);
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [nextHandAt, phase]);

  // Keyboard shortcuts when it's your turn (skip if focused in an input)
  useEffect(() => {
    if (!isMyTurn) return;
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const key = e.key.toLowerCase();
      if (key === 'f' && toCall > 0) {
        onAction('fold');
      } else if (key === 'c') {
        onAction(toCall === 0 ? 'check' : 'call');
      } else if (key === 'r' && canRaise) {
        onAction('raise', raiseAmount);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isMyTurn, toCall, canRaise, raiseAmount, onAction]);

  const setPreset = (target: number) => {
    const clamped = Math.max(minRaiseTo, Math.min(maxTotal, Math.round(target)));
    setRaiseAmount(clamped);
  };

  if (!selfPlayer) {
    if (isEliminated) {
      const isBotsOnlyLive = liveHumanCount === 0 && botCount > 0;
      const halfStake = Math.max(config.bigBlind, Math.floor(config.startingStack / 2));
      const isPendingMyRequest = rebuyRequest?.requesterToken === playerToken;

      return (
        <div className="border-t border-white/10 bg-[#101513]/95 px-4 sm:px-6 py-3.5">
          <div className="mx-auto max-w-[1360px] flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
            <div className="text-center sm:text-left">
              <span className="font-semibold text-rose-300">Eliminated · Out of Chips</span>
              <span className="text-[#a3ada8] ml-2 text-xs sm:text-sm">
                {isBotsOnlyLive
                  ? 'No other live players are at the table — rebuy to keep playing against the bots.'
                  : rebuyDenied
                  ? 'Your half-stake rebuy request was declined by the table.'
                  : isPendingMyRequest
                  ? `Waiting for unanimous approval (${rebuyRequest.approvedVoterIds.length}/${rebuyRequest.requiredVoterIds.length}) for ${formatChips(rebuyRequest.amount)}.`
                  : liveHumanCount === 0
                  ? 'No players remain at the table.'
                  : `Rebuying requires unanimous approval from all live players and grants half the entry stake (${formatChips(halfStake)}).`}
              </span>
            </div>

            {isBotsOnlyLive ? (
              openSeatCount > 0 && (
                <button
                  type="button"
                  onClick={onRequestRebuy}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#111513] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Rebuy ({formatChips(config.startingStack)})</span>
                </button>
              )
            ) : (
              !rebuyDenied &&
              !rebuyRequest &&
              liveHumanCount >= 1 &&
              openSeatCount > 0 && (
                <button
                  type="button"
                  onClick={onRequestRebuy}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#111513] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Request Half-Stake Rebuy ({formatChips(halfStake)})</span>
                </button>
              )
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="border-t border-white/10 bg-[#101513]/95 px-6 py-3.5 text-center text-sm text-[#a3ada8]">
        Spectating table · Click any <span className="text-amber-300 font-medium">Sit Here</span>{' '}
        seat to join the next hand.
      </div>
    );
  }

  const canShowUncontested =
    phase === 'SHOWDOWN' &&
    selfPlayer.revealedCards === null &&
    selfPlayer.hasHoleCards &&
    !selfPlayer.folded;

  return (
    <div className="border-t border-white/10 bg-[#101513]/95 px-4 sm:px-6 py-3">
      <div className="mx-auto max-w-[1360px] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Left: Local Hand Strength & Status */}
        <div className="flex items-center justify-between lg:justify-start gap-4 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[#9ea8a3]">
              <span className="font-medium text-[#e2e0da] truncate">{selfPlayer.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-amber-300 font-semibold tabular-nums">
                {formatChips(selfPlayer.chips)}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-medium text-[#f3f1ec] truncate mt-0.5">
              {selfBestHand
                ? selfBestHand.description
                : phase === 'WAITING'
                ? eligibleCount < 2
                  ? 'Waiting for at least 2 players with chips'
                  : 'Ready to deal'
                : selfPlayer.folded
                ? 'Folded this hand'
                : 'Waiting for next hand'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">

            {canShowUncontested && (
              <button
                type="button"
                onClick={onShowCards}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-[#f3f1ec] text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Show Cards</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleSitOut}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selfPlayer.isSittingOut
                  ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                  : 'border-white/12 bg-white/[0.03] text-[#a3ada8] hover:text-white'
              }`}
            >
              {selfPlayer.isSittingOut ? 'Sit Back In' : 'Sit Out'}
            </button>
          </div>
        </div>

        {/* Right: Turn Betting Controls or Deal Controls */}
        {isMyTurn ? (
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-2.5">
            {turnSecLeft !== null && (
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 shrink-0 ${
                  turnSecLeft <= 7
                    ? 'border-rose-500/50 bg-rose-500/12 text-rose-200'
                    : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                }`}
                aria-live="polite"
              >
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <div className="flex flex-col gap-1 min-w-[54px]">
                  <span className="font-mono text-xs font-bold tabular-nums leading-none">
                    {turnSecLeft}s left
                  </span>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className={`h-full transition-all duration-100 ${
                        turnSecLeft <= 7 ? 'bg-rose-400' : 'bg-amber-400'
                      }`}
                      style={{ width: `${turnPctLeft}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Raise slider + presets */}
            {canRaise && (
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-xl border border-white/10 bg-[#161d1a] px-3 py-1.5 w-full sm:w-auto">
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreset(minRaiseTo)}
                    className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/12 text-[11px] font-mono text-[#d4dad7] cursor-pointer"
                  >
                    Min
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPreset(currentBet + Math.max(config.bigBlind, Math.round(totalPot * 0.5)))
                    }
                    className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/12 text-[11px] font-mono text-[#d4dad7] cursor-pointer"
                  >
                    1/2
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPreset(currentBet + Math.max(config.bigBlind, totalPot))
                    }
                    className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/12 text-[11px] font-mono text-[#d4dad7] cursor-pointer"
                  >
                    Pot
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreset(maxTotal)}
                    className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 text-[11px] font-mono text-amber-300 cursor-pointer"
                  >
                    Max
                  </button>
                </div>

                <input
                  type="range"
                  min={minRaiseTo}
                  max={maxTotal}
                  step={Math.max(1, config.smallBlind)}
                  value={raiseAmount}
                  onChange={(e) => setRaiseAmount(Number(e.target.value))}
                  aria-label="Bet or raise amount"
                  className="w-24 sm:w-28 accent-amber-400 cursor-pointer"
                />

                <input
                  type="number"
                  min={minRaiseTo}
                  max={maxTotal}
                  value={raiseAmount}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val)) setRaiseAmount(val);
                  }}
                  aria-label="Bet or raise exact amount"
                  className="w-20 rounded-md border border-white/15 bg-[#0d1110] px-2 py-1 text-right font-mono text-xs text-[#f3f1ec] tabular-nums focus:border-amber-400 focus:outline-none"
                />
              </div>
            )}

            {/* Primary Action Buttons */}
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={() => onAction('fold')}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-rose-500/35 bg-rose-500/12 hover:bg-rose-500/22 text-rose-200 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Fold
              </button>

              {toCall === 0 ? (
                <button
                  type="button"
                  onClick={() => onAction('check')}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0c1411] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Check
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onAction('call')}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0c1411] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap font-mono tabular-nums"
                >
                  {selfPlayer.chips <= toCall
                    ? `All-In ${formatChips(selfPlayer.chips)}`
                    : `Call ${formatChips(toCall)}`}
                </button>
              )}

              {canRaise && (
                <button
                  type="button"
                  onClick={() => onAction('raise', raiseAmount)}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#111513] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap font-mono tabular-nums"
                >
                  {raiseAmount >= maxTotal
                    ? `All-In ${formatChips(maxTotal)}`
                    : currentBet === 0
                    ? `Bet ${formatChips(raiseAmount)}`
                    : `Raise ${formatChips(raiseAmount)}`}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-2.5 flex-wrap">
            {isHost && (phase === 'WAITING' || phase === 'SHOWDOWN') && openSeatCount > 0 && (
              <button
                type="button"
                onClick={onAddBot}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/10 text-[#e2e0da] text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Bot className="h-4 w-4 text-amber-400" />
                <span>Add Practice Bot</span>
              </button>
            )}

            {isHost && (phase === 'WAITING' || phase === 'SHOWDOWN') && (
              <button
                type="button"
                onClick={onStartHand}
                disabled={eligibleCount < 2}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed text-[#111513] text-sm font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>
                  {phase === 'SHOWDOWN'
                    ? countdownSec !== null
                      ? `Deal Next Hand (${countdownSec}s)`
                      : 'Deal Next Hand'
                    : 'Deal First Hand'}
                </span>
              </button>
            )}

            {!isHost && phase === 'SHOWDOWN' && countdownSec !== null && (
              <span className="text-xs font-mono text-[#a3ada8] tabular-nums">
                Next hand in {countdownSec}s
              </span>
            )}

            {isAutoRunout && (
              <span className="text-xs font-medium text-amber-300">
                All-in runout in progress...
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
