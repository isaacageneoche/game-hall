import { useEffect, useState } from 'react';
import { Bot, Plus, UserPlus, X } from 'lucide-react';
import { cardKey } from '../shared/handEvaluator';
import type { Card, PublicPlayer } from '../shared/types';
import { formatChips } from '../utils/session';
import { PlayingCard } from './PlayingCard';

interface PlayerSeatProps {
  seatIndex: number;
  player: PublicPlayer | null;
  isSelf: boolean;
  isSelfSeated: boolean;
  isHostViewer: boolean;
  isDealer: boolean;
  isSmallBlind: boolean;
  isBigBlind: boolean;
  isActiveTurn: boolean;
  isWinner: boolean;
  winningCardKeys: Set<string>;
  turnDeadline: number | null;
  turnTimerSeconds: number;
  selfHoleCards: Card[];
  isEliminated?: boolean;
  onTakeSeat: (seatIndex: number) => void;
  onAddBot: (seatIndex: number) => void;
  onRemoveBot: (playerId: string) => void;
}

export function PlayerSeat({
  seatIndex,
  player,
  isSelf,
  isSelfSeated,
  isHostViewer,
  isDealer,
  isSmallBlind,
  isBigBlind,
  isActiveTurn,
  isWinner,
  winningCardKeys,
  turnDeadline,
  turnTimerSeconds,
  selfHoleCards,
  isEliminated = false,
  onTakeSeat,
  onAddBot,
  onRemoveBot,
}: PlayerSeatProps) {
  const [remainingPct, setRemainingPct] = useState(100);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  useEffect(() => {
    if (!isActiveTurn || !turnDeadline || turnTimerSeconds <= 0) {
      setRemainingPct(100);
      setRemainingSec(null);
      return;
    }

    const update = () => {
      const msLeft = Math.max(0, turnDeadline - Date.now());
      const pct = Math.min(100, Math.max(0, (msLeft / (turnTimerSeconds * 1000)) * 100));
      setRemainingPct(pct);
      setRemainingSec(Math.ceil(msLeft / 1000));
    };

    update();
    const id = setInterval(update, 120);
    return () => clearInterval(id);
  }, [isActiveTurn, turnDeadline, turnTimerSeconds]);

  // Empty seat slot
  if (!player) {
    return (
      <div className="flex flex-col items-center justify-center gap-1.5">
        {!isSelfSeated && !isEliminated ? (
          <button
            type="button"
            onClick={() => onTakeSeat(seatIndex)}
            className="min-h-[40px] rounded-xl border border-dashed border-white/25 bg-[#121816]/85 px-3.5 py-2 text-xs font-medium text-[#c8d0cc] hover:border-amber-400/70 hover:text-amber-300 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-md"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Sit Here</span>
          </button>
        ) : isHostViewer && isSelfSeated ? (
          <button
            type="button"
            onClick={() => onAddBot(seatIndex)}
            className="min-h-[36px] rounded-xl border border-dashed border-white/15 bg-[#121816]/65 px-3 py-1.5 text-[11px] font-medium text-[#8c9691] hover:border-amber-400/50 hover:text-amber-200 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="Add a practice bot to this seat"
          >
            <Plus className="h-3 w-3" />
            <span>Add Bot</span>
          </button>
        ) : (
          <div className="rounded-xl border border-dashed border-white/10 bg-[#121816]/45 px-3.5 py-2 text-[11px] text-[#6d7772] whitespace-nowrap">
            Open Seat {seatIndex + 1}
          </div>
        )}
      </div>
    );
  }

  // Determine cards to display
  const cardsToShow: Card[] | null = isSelf
    ? selfHoleCards.length === 2
      ? selfHoleCards
      : null
    : player.revealedCards;

  const showFaceDown = !cardsToShow && player.hasHoleCards;

  const roleMarkers: string[] = [];
  if (isDealer) roleMarkers.push('D');
  if (isSmallBlind) roleMarkers.push('SB');
  if (isBigBlind) roleMarkers.push('BB');

  return (
    <div className="relative flex flex-col items-center select-none">
      {/* Hole Cards */}
      <div className="flex items-center justify-center gap-1 -mb-2.5 z-10 min-h-[56px]">
        {cardsToShow ? (
          cardsToShow.map((c) => (
            <PlayingCard
              key={cardKey(c)}
              card={c}
              size={isSelf ? 'md' : 'sm'}
              dimmed={player.folded}
              highlighted={isWinner && winningCardKeys.has(cardKey(c))}
            />
          ))
        ) : showFaceDown ? (
          <>
            <PlayingCard faceDown size="sm" dimmed={player.folded} />
            <PlayingCard faceDown size="sm" dimmed={player.folded} />
          </>
        ) : null}
      </div>

      {/* Seat Nameplate */}
      <div
        className={`relative w-[144px] sm:w-[164px] rounded-xl border px-3 py-2 transition-colors shadow-[0_10px_24px_rgba(0,0,0,0.55)] ${
          isWinner
            ? 'border-amber-400 bg-[#1c231e] ring-2 ring-amber-400/50'
            : isActiveTurn
            ? 'border-amber-400/90 bg-[#18211d] ring-1 ring-amber-400/40'
            : player.folded
            ? 'border-white/[0.06] bg-[#121715]/85 opacity-60'
            : 'border-white/12 bg-[#141a18]/95'
        }`}
      >
        {/* Host remove bot control */}
        {isHostViewer && player.isBot && (
          <button
            type="button"
            onClick={() => onRemoveBot(player.id)}
            aria-label={`Remove ${player.name}`}
            className="absolute -right-2 -top-2 h-5 w-5 rounded-full bg-[#242c29] border border-white/15 text-[#b8c0bc] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}

        {/* Dealer / Blind Markers */}
        {roleMarkers.length > 0 && (
          <div className="absolute -left-2 -top-2 flex items-center gap-1">
            {roleMarkers.map((marker) => (
              <span
                key={marker}
                className={`inline-flex h-5 min-w-5 px-1 items-center justify-center rounded-full text-[10px] font-bold font-mono shadow-sm ${
                  marker === 'D'
                    ? 'bg-amber-400 text-[#111513]'
                    : 'bg-[#2a332f] text-[#e2e0da] border border-white/15'
                }`}
              >
                {marker}
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate text-xs font-semibold text-[#f3f1ec] flex items-center gap-1">
            {player.isBot && <Bot className="h-3 w-3 text-[#8c9691] shrink-0" />}
            <span className="truncate">{player.name}</span>
          </span>
          {!player.isConnected && !player.isBot ? (
            <span className="text-[10px] text-amber-300/80 shrink-0">Away</span>
          ) : !player.isBot && player.consecutiveTimeouts > 0 ? (
            <span
              className="text-[10px] font-mono text-rose-300/90 shrink-0 tabular-nums"
              title="3 consecutive timeouts removes player from table"
            >
              {player.consecutiveTimeouts}/3
            </span>
          ) : null}
        </div>

        <div className="mt-0.5 flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-semibold text-amber-300 tabular-nums">
            {formatChips(player.chips)}
          </span>
          <span className="text-[11px] font-medium truncate text-[#a3ada8]">
            {player.isSittingOut
              ? 'Sitting Out'
              : player.isAllIn
              ? 'All-In'
              : player.lastAction || (isSelf ? 'You' : '')}
          </span>
        </div>

        {/* Turn Timer Bar + Seconds Countdown */}
        {isActiveTurn && turnDeadline && turnTimerSeconds > 0 && (
          <div className="mt-1.5 flex items-center gap-2">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full transition-all duration-100 ${
                  remainingPct < 30 ? 'bg-rose-500' : 'bg-amber-400'
                }`}
                style={{ width: `${remainingPct}%` }}
              />
            </div>
            {remainingSec !== null && (
              <span
                className={`font-mono text-[10px] font-semibold tabular-nums shrink-0 ${
                  remainingSec <= 7 ? 'text-rose-400' : 'text-amber-300'
                }`}
              >
                {remainingSec}s
              </span>
            )}
          </div>
        )}
      </div>

      {/* Current Street Bet */}
      {player.betThisStreet > 0 && (
        <div className="mt-1.5 flex items-center gap-1.5 rounded-md bg-[#0c100f]/90 border border-amber-400/30 px-2 py-0.5 shadow-sm">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400 border border-amber-200/70 shrink-0" />
          <span className="font-mono text-[11px] font-semibold text-amber-200 tabular-nums">
            {formatChips(player.betThisStreet)}
          </span>
        </div>
      )}
    </div>
  );
}
