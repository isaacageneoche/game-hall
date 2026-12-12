import crypto from 'node:crypto';
import { evaluateBestHand } from './handEvaluator.ts';
import type {
  Card,
  ChatMessage,
  EvaluatedHand,
  GamePhase,
  HandLogEntry,
  PlayerActionType,
  PotSlice,
  PotWinner,
  PublicPlayer,
  Rank,
  RebuyVoteRequest,
  RoomSnapshot,
  Suit,
  TableConfig,
} from './types.ts';

export interface ServerPlayer {
  id: string;
  token: string;
  name: string;
  seatIndex: number;
  chips: number;
  betThisStreet: number;
  totalCommitted: number;
  folded: boolean;
  isAllIn: boolean;
  isSittingOut: boolean;
  isBot: boolean;
  isConnected: boolean;
  inHand: boolean;
  needsToAct: boolean;
  canRaise: boolean;
  holeCards: Card[];
  revealedCards: Card[] | null;
  lastAction: string | null;
  evaluatedHand: EvaluatedHand | null;
  consecutiveTimeouts: number;
}

export interface ServerTable {
  roomCode: string;
  hostId: string;
  config: TableConfig;
  phase: GamePhase;
  handNumber: number;
  players: ServerPlayer[];
  deck: Card[];
  communityCards: Card[];
  pots: PotSlice[];
  deadPotContributions: number;
  dealerSeatIndex: number;
  smallBlindSeatIndex: number;
  bigBlindSeatIndex: number;
  activeTurnSeatIndex: number | null;
  turnDeadline: number | null;
  currentBet: number;
  minRaiseIncrement: number;
  winners: PotWinner[];
  isAutoRunout: boolean;
  nextHandAt: number | null;
  eliminatedTokens: Set<string>;
  declinedRebuyTokens: Set<string>;
  rebuyRequest: RebuyVoteRequest | null;
  actionLog: HandLogEntry[];
  chatMessages: ChatMessage[];
}

const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export function createShuffledDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

export function createServerTable(
  roomCode: string,
  hostId: string,
  config: TableConfig
): ServerTable {
  return {
    roomCode,
    hostId,
    config,
    phase: 'WAITING',
    handNumber: 0,
    players: [],
    deck: [],
    communityCards: [],
    pots: [],
    deadPotContributions: 0,
    dealerSeatIndex: 0,
    smallBlindSeatIndex: 0,
    bigBlindSeatIndex: 0,
    activeTurnSeatIndex: null,
    turnDeadline: null,
    currentBet: 0,
    minRaiseIncrement: config.bigBlind,
    winners: [],
    isAutoRunout: false,
    nextHandAt: null,
    eliminatedTokens: new Set<string>(),
    declinedRebuyTokens: new Set<string>(),
    rebuyRequest: null,
    actionLog: [],
    chatMessages: [],
  };
}

export function addLog(table: ServerTable, text: string): void {
  table.actionLog.push({
    id: crypto.randomUUID(),
    text,
    timestamp: Date.now(),
  });
  if (table.actionLog.length > 40) {
    table.actionLog = table.actionLog.slice(-40);
  }
}

export function findOpenSeat(table: ServerTable, preferredSeat?: number): number | null {
  const taken = new Set(table.players.map((p) => p.seatIndex));
  if (
    preferredSeat !== undefined &&
    preferredSeat >= 0 &&
    preferredSeat < table.config.maxSeats &&
    !taken.has(preferredSeat)
  ) {
    return preferredSeat;
  }
  for (let i = 0; i < table.config.maxSeats; i++) {
    if (!taken.has(i)) return i;
  }
  return null;
}

function getPlayersClockwiseFrom(
  players: ServerPlayer[],
  afterSeat: number,
  predicate: (p: ServerPlayer) => boolean
): ServerPlayer[] {
  const sorted = [...players].filter(predicate).sort((a, b) => a.seatIndex - b.seatIndex);
  if (sorted.length === 0) return [];
  const idx = sorted.findIndex((p) => p.seatIndex > afterSeat);
  if (idx === -1) return sorted;
  return [...sorted.slice(idx), ...sorted.slice(0, idx)];
}

export function calculatePots(
  players: ServerTable['players'],
  deadPotContributions = 0
): PotSlice[] {
  const contributors = players.filter((p) => p.totalCommitted > 0);
  const levels = Array.from(new Set(contributors.map((p) => p.totalCommitted))).sort(
    (a, b) => a - b
  );

  const rawSlices: PotSlice[] = [];
  let prevLevel = 0;

  for (const level of levels) {
    let sliceAmount = 0;
    for (const p of contributors) {
      if (p.totalCommitted > prevLevel) {
        sliceAmount += Math.min(p.totalCommitted, level) - prevLevel;
      }
    }
    const eligiblePlayerIds = players
      .filter((p) => p.inHand && !p.folded && p.totalCommitted >= level)
      .map((p) => p.id);

    if (sliceAmount > 0 && eligiblePlayerIds.length > 0) {
      const prevSlice = rawSlices[rawSlices.length - 1];
      const sameEligible =
        prevSlice &&
        prevSlice.eligiblePlayerIds.length === eligiblePlayerIds.length &&
        prevSlice.eligiblePlayerIds.every((id, i) => id === eligiblePlayerIds[i]);

      if (sameEligible && prevSlice) {
        prevSlice.amount += sliceAmount;
      } else {
        rawSlices.push({
          amount: sliceAmount,
          eligiblePlayerIds,
        });
      }
    } else if (sliceAmount > 0 && eligiblePlayerIds.length === 0 && rawSlices.length > 0) {
      // Uncalled excess when all contenders folded at higher tier -> fold back into last valid pot
      rawSlices[rawSlices.length - 1].amount += sliceAmount;
    }

    prevLevel = level;
  }

  if (deadPotContributions > 0) {
    if (rawSlices.length > 0) {
      rawSlices[0].amount += deadPotContributions;
    } else {
      const fallbackEligible = players
        .filter((p) => p.inHand && !p.folded)
        .map((p) => p.id);
      if (fallbackEligible.length > 0) {
        rawSlices.push({
          amount: deadPotContributions,
          eligiblePlayerIds: fallbackEligible,
        });
      }
    }
  }

  return rawSlices;
}

export function removePlayerFromTable(
  table: ServerTable,
  playerId: string
): ServerPlayer | null {
  const target = table.players.find((p) => p.id === playerId) ?? null;
  if (!target) return null;

  if (
    table.phase !== 'WAITING' &&
    table.phase !== 'SHOWDOWN' &&
    target.inHand &&
    target.totalCommitted > 0
  ) {
    table.deadPotContributions += target.totalCommitted;
  }

  table.players = table.players.filter((p) => p.id !== playerId);
  table.pots = calculatePots(table.players, table.deadPotContributions);
  return target;
}

export function eliminateBustedPlayers(table: ServerTable): ServerPlayer[] {
  const busted = table.players.filter((p) => p.chips <= 0);
  if (busted.length === 0) return [];

  for (const p of busted) {
    if (!p.isBot) {
      table.eliminatedTokens.add(p.token);
    }
    table.players = table.players.filter((pl) => pl.id !== p.id);
    addLog(table, `${p.name} lost all chips and was eliminated from the table`);
  }

  if (getEligibleHandPlayers(table).length < 2) {
    table.nextHandAt = null;
  }

  return busted;
}

export function getEligibleHandPlayers(table: ServerTable): ServerPlayer[] {
  return table.players
    .filter((p) => !p.isSittingOut && p.chips > 0)
    .sort((a, b) => a.seatIndex - b.seatIndex);
}

export function startHand(table: ServerTable): { ok: boolean; error?: string } {
  const eligible = getEligibleHandPlayers(table);
  if (eligible.length < 2) {
    table.phase = 'WAITING';
    table.activeTurnSeatIndex = null;
    table.turnDeadline = null;
    table.isAutoRunout = false;
    return { ok: false, error: 'Need at least 2 active players with chips to deal.' };
  }

  table.handNumber += 1;
  table.deck = createShuffledDeck();
  table.communityCards = [];
  table.pots = [];
  table.deadPotContributions = 0;
  table.winners = [];
  table.isAutoRunout = false;
  table.nextHandAt = null;
  table.currentBet = 0;
  table.minRaiseIncrement = table.config.bigBlind;

  // Reset all seated players
  for (const p of table.players) {
    p.betThisStreet = 0;
    p.totalCommitted = 0;
    p.folded = false;
    p.isAllIn = false;
    p.inHand = false;
    p.needsToAct = false;
    p.canRaise = false;
    p.holeCards = [];
    p.revealedCards = null;
    p.lastAction = null;
    p.evaluatedHand = null;
  }

  // Advance dealer clockwise
  const orderedFromDealer =
    table.handNumber === 1
      ? eligible
      : getPlayersClockwiseFrom(eligible, table.dealerSeatIndex, () => true);

  const dealer = orderedFromDealer[0];
  table.dealerSeatIndex = dealer.seatIndex;

  let sbPlayer: ServerPlayer;
  let bbPlayer: ServerPlayer;

  if (eligible.length === 2) {
    // Heads-Up: Dealer is Small Blind
    sbPlayer = dealer;
    bbPlayer = orderedFromDealer[1];
  } else {
    sbPlayer = orderedFromDealer[1];
    bbPlayer = orderedFromDealer[2];
  }

  table.smallBlindSeatIndex = sbPlayer.seatIndex;
  table.bigBlindSeatIndex = bbPlayer.seatIndex;

  // Deal 2 hole cards to each eligible player
  for (const p of eligible) {
    p.inHand = true;
    p.holeCards = [table.deck.pop()!, table.deck.pop()!];
  }

  // Post blinds
  const sbPost = Math.min(sbPlayer.chips, table.config.smallBlind);
  sbPlayer.chips -= sbPost;
  sbPlayer.betThisStreet = sbPost;
  sbPlayer.totalCommitted = sbPost;
  if (sbPlayer.chips === 0) sbPlayer.isAllIn = true;
  sbPlayer.lastAction = `SB $${sbPost}`;

  const bbPost = Math.min(bbPlayer.chips, table.config.bigBlind);
  bbPlayer.chips -= bbPost;
  bbPlayer.betThisStreet = bbPost;
  bbPlayer.totalCommitted = bbPost;
  if (bbPlayer.chips === 0) bbPlayer.isAllIn = true;
  bbPlayer.lastAction = `BB $${bbPost}`;

  table.currentBet = Math.max(sbPost, bbPost);
  table.pots = calculatePots(table.players, table.deadPotContributions);
  table.phase = 'PREFLOP';

  for (const p of eligible) {
    if (!p.isAllIn) {
      p.needsToAct = true;
      p.canRaise = true;
    }
  }

  addLog(
    table,
    `Hand #${table.handNumber} dealt · ${dealer.name} is Dealer · Blinds $${table.config.smallBlind}/$${table.config.bigBlind}`
  );

  // Determine first to act preflop
  const preflopStartAnchor =
    eligible.length === 2 ? sbPlayer.seatIndex - 1 : bbPlayer.seatIndex;
  const actionOrder = getPlayersClockwiseFrom(
    table.players,
    preflopStartAnchor,
    (p) => p.inHand && !p.folded && !p.isAllIn && p.needsToAct
  );

  const ableToBet = table.players.filter((p) => p.inHand && !p.folded && !p.isAllIn);
  if (ableToBet.length <= 1 || actionOrder.length === 0) {
    table.isAutoRunout = true;
    table.activeTurnSeatIndex = null;
    table.turnDeadline = null;
  } else {
    table.activeTurnSeatIndex = actionOrder[0].seatIndex;
    table.turnDeadline =
      table.config.turnTimerSeconds > 0
        ? Date.now() + table.config.turnTimerSeconds * 1000
        : null;
  }

  return { ok: true };
}

function awardUncontestedPot(table: ServerTable, winner: ServerPlayer): void {
  const totalAmount =
    table.deadPotContributions +
    table.players.reduce((sum, p) => sum + p.totalCommitted, 0);
  winner.chips += totalAmount;
  table.pots = [{ amount: totalAmount, eligiblePlayerIds: [winner.id] }];
  table.winners = [
    {
      playerId: winner.id,
      playerName: winner.name,
      amount: totalAmount,
      handDescription: 'Opponents folded',
      bestCards: [],
      isSplit: false,
    },
  ];
  table.phase = 'SHOWDOWN';
  table.activeTurnSeatIndex = null;
  table.turnDeadline = null;
  table.isAutoRunout = false;
  table.nextHandAt = Date.now() + 10000;
  addLog(table, `${winner.name} won $${totalAmount} (opponents folded)`);
  eliminateBustedPlayers(table);
}

export function resolveShowdown(table: ServerTable): void {
  table.pots = calculatePots(table.players, table.deadPotContributions);
  table.phase = 'SHOWDOWN';
  table.activeTurnSeatIndex = null;
  table.turnDeadline = null;
  table.isAutoRunout = false;

  const contenders = table.players.filter((p) => p.inHand && !p.folded);
  for (const p of contenders) {
    p.revealedCards = [...p.holeCards];
    p.evaluatedHand = evaluateBestHand([...p.holeCards, ...table.communityCards]);
  }

  const winnerTotals = new Map<
    string,
    { amount: number; description: string; bestCards: Card[]; isSplit: boolean }
  >();

  for (const pot of table.pots) {
    const eligible = pot.eligiblePlayerIds
      .map((id) => contenders.find((p) => p.id === id))
      .filter((p): p is ServerPlayer => Boolean(p && p.evaluatedHand));

    if (eligible.length === 0) continue;

    let bestScore = -1;
    for (const p of eligible) {
      if (p.evaluatedHand!.score > bestScore) {
        bestScore = p.evaluatedHand!.score;
      }
    }

    const potWinners = eligible.filter((p) => p.evaluatedHand!.score === bestScore);
    const orderedWinners = getPlayersClockwiseFrom(
      potWinners,
      table.dealerSeatIndex,
      () => true
    );

    const share = Math.floor(pot.amount / orderedWinners.length);
    let remainder = pot.amount % orderedWinners.length;

    for (const w of orderedWinners) {
      const bonus = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      const wonAmount = share + bonus;
      w.chips += wonAmount;

      const existing = winnerTotals.get(w.id);
      winnerTotals.set(w.id, {
        amount: (existing?.amount ?? 0) + wonAmount,
        description: w.evaluatedHand!.description,
        bestCards: w.evaluatedHand!.bestCards,
        isSplit: (existing?.isSplit ?? false) || orderedWinners.length > 1,
      });
    }
  }

  table.winners = Array.from(winnerTotals.entries()).map(([playerId, info]) => {
    const player = table.players.find((p) => p.id === playerId)!;
    return {
      playerId,
      playerName: player.name,
      amount: info.amount,
      handDescription: info.description,
      bestCards: info.bestCards,
      isSplit: info.isSplit,
    };
  });

  for (const w of table.winners) {
    addLog(table, `${w.playerName} won $${w.amount} with ${w.handDescription}`);
  }

  table.nextHandAt = Date.now() + 10000;
  eliminateBustedPlayers(table);
}

export function advanceStreet(table: ServerTable): void {
  for (const p of table.players) {
    p.betThisStreet = 0;
    if (p.inHand && !p.folded && !p.isAllIn) {
      p.lastAction = null;
      p.needsToAct = true;
      p.canRaise = true;
    } else if (p.inHand && !p.folded && p.isAllIn) {
      p.needsToAct = false;
      p.canRaise = false;
    }
  }

  table.currentBet = 0;
  table.minRaiseIncrement = table.config.bigBlind;

  if (table.phase === 'PREFLOP') {
    table.deck.pop(); // burn card
    table.communityCards.push(table.deck.pop()!, table.deck.pop()!, table.deck.pop()!);
    table.phase = 'FLOP';
    addLog(table, 'Flop dealt');
  } else if (table.phase === 'FLOP') {
    table.deck.pop(); // burn card
    table.communityCards.push(table.deck.pop()!);
    table.phase = 'TURN';
    addLog(table, 'Turn dealt');
  } else if (table.phase === 'TURN') {
    table.deck.pop(); // burn card
    table.communityCards.push(table.deck.pop()!);
    table.phase = 'RIVER';
    addLog(table, 'River dealt');
  } else if (table.phase === 'RIVER') {
    resolveShowdown(table);
    return;
  }

  if (table.isAutoRunout) {
    table.activeTurnSeatIndex = null;
    table.turnDeadline = null;
    return;
  }

  const order = getPlayersClockwiseFrom(
    table.players,
    table.dealerSeatIndex,
    (p) => p.inHand && !p.folded && !p.isAllIn
  );

  if (order.length <= 1) {
    table.isAutoRunout = true;
    table.activeTurnSeatIndex = null;
    table.turnDeadline = null;
  } else {
    table.activeTurnSeatIndex = order[0].seatIndex;
    table.turnDeadline =
      table.config.turnTimerSeconds > 0
        ? Date.now() + table.config.turnTimerSeconds * 1000
        : null;
  }
}

export function applyPlayerAction(
  table: ServerTable,
  playerId: string,
  action: PlayerActionType,
  amount?: number
): { ok: boolean; error?: string; cue?: 'chip' | 'check' | 'fold' | 'win' } {
  if (
    table.phase !== 'PREFLOP' &&
    table.phase !== 'FLOP' &&
    table.phase !== 'TURN' &&
    table.phase !== 'RIVER'
  ) {
    return { ok: false, error: 'No active betting round.' };
  }
  if (table.isAutoRunout) {
    return { ok: false, error: 'Hand is running out to showdown.' };
  }

  const player = table.players.find((p) => p.id === playerId);
  if (!player || player.seatIndex !== table.activeTurnSeatIndex) {
    return { ok: false, error: 'It is not your turn.' };
  }

  const toCall = Math.max(0, table.currentBet - player.betThisStreet);
  let cue: 'chip' | 'check' | 'fold' | 'win' = 'chip';

  if (action === 'fold') {
    player.folded = true;
    player.needsToAct = false;
    player.canRaise = false;
    player.lastAction = 'Fold';
    cue = 'fold';
    addLog(table, `${player.name} folded`);

    const remaining = table.players.filter((p) => p.inHand && !p.folded);
    if (remaining.length === 1) {
      awardUncontestedPot(table, remaining[0]);
      return { ok: true, cue: 'win' };
    }
  } else if (action === 'check') {
    if (toCall > 0) {
      return { ok: false, error: 'Cannot check when facing a bet.' };
    }
    player.needsToAct = false;
    player.canRaise = false;
    player.lastAction = 'Check';
    cue = 'check';
    addLog(table, `${player.name} checked`);
  } else if (action === 'call') {
    if (toCall === 0) {
      player.needsToAct = false;
      player.canRaise = false;
      player.lastAction = 'Check';
      cue = 'check';
      addLog(table, `${player.name} checked`);
    } else {
      const paid = Math.min(player.chips, toCall);
      player.chips -= paid;
      player.betThisStreet += paid;
      player.totalCommitted += paid;
      player.needsToAct = false;
      player.canRaise = false;
      if (player.chips === 0) {
        player.isAllIn = true;
        player.lastAction = `All-In $${player.betThisStreet}`;
        addLog(table, `${player.name} called all-in ($${player.betThisStreet})`);
      } else {
        player.lastAction = `Call $${paid}`;
        addLog(table, `${player.name} called $${paid}`);
      }
      cue = 'chip';
    }
  } else if (action === 'raise') {
    const maxTotal = player.betThisStreet + player.chips;
    if (maxTotal <= table.currentBet) {
      // Player doesn't have enough chips to raise; treat as call all-in
      const paid = player.chips;
      player.chips = 0;
      player.betThisStreet += paid;
      player.totalCommitted += paid;
      player.isAllIn = true;
      player.needsToAct = false;
      player.canRaise = false;
      player.lastAction = `All-In $${player.betThisStreet}`;
      addLog(table, `${player.name} went all-in ($${player.betThisStreet})`);
      cue = 'chip';
    } else {
      if (!player.canRaise) {
        return { ok: false, error: 'Raising is not reopened on this action.' };
      }
      const wasZeroBet = table.currentBet === 0;
      const minRaiseTo = Math.min(
        maxTotal,
        wasZeroBet ? table.config.bigBlind : table.currentBet + table.minRaiseIncrement
      );
      const requested = typeof amount === 'number' && Number.isFinite(amount) ? Math.round(amount) : minRaiseTo;
      const targetTotal = Math.max(minRaiseTo, Math.min(maxTotal, requested));
      const added = targetTotal - player.betThisStreet;
      const raiseDelta = targetTotal - table.currentBet;
      const isFullRaise =
        raiseDelta >= (wasZeroBet ? table.config.bigBlind : table.minRaiseIncrement);

      player.chips -= added;
      player.betThisStreet = targetTotal;
      player.totalCommitted += added;
      if (player.chips === 0) {
        player.isAllIn = true;
      }

      table.currentBet = targetTotal;
      if (isFullRaise) {
        table.minRaiseIncrement = Math.max(table.config.bigBlind, raiseDelta);
        for (const other of table.players) {
          if (other.id !== player.id && other.inHand && !other.folded && !other.isAllIn) {
            other.needsToAct = true;
            other.canRaise = true;
          }
        }
      } else {
        for (const other of table.players) {
          if (other.id !== player.id && other.inHand && !other.folded && !other.isAllIn) {
            other.needsToAct = true;
          }
        }
      }

      player.needsToAct = false;
      player.canRaise = false;

      if (player.isAllIn) {
        player.lastAction = `All-In $${targetTotal}`;
        addLog(table, `${player.name} moved all-in to $${targetTotal}`);
      } else if (wasZeroBet) {
        player.lastAction = `Bet $${targetTotal}`;
        addLog(table, `${player.name} bet $${targetTotal}`);
      } else {
        player.lastAction = `Raise $${targetTotal}`;
        addLog(table, `${player.name} raised to $${targetTotal}`);
      }
      cue = 'chip';
    }
  }

  table.pots = calculatePots(table.players, table.deadPotContributions);

  // Move turn or finish street
  const nextPlayers = getPlayersClockwiseFrom(
    table.players,
    player.seatIndex,
    (p) => p.inHand && !p.folded && !p.isAllIn && p.needsToAct
  );

  if (nextPlayers.length > 0) {
    table.activeTurnSeatIndex = nextPlayers[0].seatIndex;
    table.turnDeadline =
      table.config.turnTimerSeconds > 0
        ? Date.now() + table.config.turnTimerSeconds * 1000
        : null;
    return { ok: true, cue };
  }

  // Betting round is over
  const ableToBet = table.players.filter((p) => p.inHand && !p.folded && !p.isAllIn);
  if (ableToBet.length <= 1) {
    if (table.phase === 'RIVER') {
      resolveShowdown(table);
      return { ok: true, cue: 'win' };
    }
    table.isAutoRunout = true;
    table.activeTurnSeatIndex = null;
    table.turnDeadline = null;
    return { ok: true, cue };
  }

  advanceStreet(table);
  return { ok: true, cue: table.winners.length > 0 ? 'win' : cue };
}

export function chooseBotAction(
  table: ServerTable,
  bot: ServerPlayer
): { action: PlayerActionType; amount?: number } {
  const toCall = Math.max(0, table.currentBet - bot.betThisStreet);
  const evalHand = evaluateBestHand([...bot.holeCards, ...table.communityCards]);
  const category = evalHand?.category ?? 0;
  const highCard = Math.max(bot.holeCards[0]?.rank ?? 2, bot.holeCards[1]?.rank ?? 2);
  const isPocketPair =
    bot.holeCards.length === 2 && bot.holeCards[0].rank === bot.holeCards[1].rank;

  const roll = Math.random();

  // Facing no bet: check or occasionally bet with strength/bluff
  if (toCall === 0) {
    if (bot.canRaise && (category >= 2 || (isPocketPair && highCard >= 9) || roll < 0.16)) {
      const potSize = Math.max(
        table.config.bigBlind * 2,
        table.deadPotContributions +
          table.players.reduce((s, p) => s + p.totalCommitted, 0)
      );
      const betAmount = Math.min(
        bot.betThisStreet + bot.chips,
        Math.max(table.config.bigBlind, Math.round(potSize * 0.55))
      );
      if (betAmount > table.currentBet) {
        return { action: 'raise', amount: betAmount };
      }
    }
    return { action: 'check' };
  }

  // Facing a bet
  const callRatio = toCall / Math.max(1, bot.chips + bot.betThisStreet);
  const strongHand = category >= 2 || (table.phase === 'PREFLOP' && (isPocketPair || highCard >= 12));
  const mediumHand = category >= 1 || (table.phase === 'PREFLOP' && highCard >= 10);

  if (strongHand && bot.canRaise && roll < 0.45 && bot.chips > toCall) {
    const raiseTo = Math.min(
      bot.betThisStreet + bot.chips,
      table.currentBet + Math.max(table.minRaiseIncrement, table.config.bigBlind * 2)
    );
    return { action: 'raise', amount: raiseTo };
  }

  if (strongHand || (mediumHand && callRatio < 0.35) || toCall <= table.config.bigBlind) {
    return { action: 'call' };
  }

  if (callRatio < 0.15 && roll < 0.4) {
    return { action: 'call' };
  }

  return { action: 'fold' };
}

export function buildSnapshot(
  table: ServerTable,
  viewerPlayerId: string | null,
  viewerToken?: string
): RoomSnapshot {
  const totalPot =
    table.deadPotContributions +
    table.players.reduce((sum, p) => sum + p.totalCommitted, 0);

  const publicPlayers: PublicPlayer[] = [...table.players]
    .sort((a, b) => a.seatIndex - b.seatIndex)
    .map((p) => ({
      id: p.id,
      name: p.name,
      seatIndex: p.seatIndex,
      chips: p.chips,
      betThisStreet: p.betThisStreet,
      totalCommitted: p.totalCommitted,
      folded: p.folded,
      isAllIn: p.isAllIn,
      isSittingOut: p.isSittingOut,
      isBot: p.isBot,
      isConnected: p.isConnected,
      hasHoleCards: p.holeCards.length === 2,
      revealedCards: p.revealedCards,
      lastAction: p.lastAction,
      evaluatedHand: p.evaluatedHand,
      consecutiveTimeouts: p.consecutiveTimeouts,
    }));

  const viewer = viewerPlayerId
    ? table.players.find((p) => p.id === viewerPlayerId) ?? null
    : null;

  return {
    table: {
      roomCode: table.roomCode,
      hostId: table.hostId,
      config: table.config,
      phase: table.phase,
      handNumber: table.handNumber,
      players: publicPlayers,
      communityCards: table.communityCards,
      pots: table.pots,
      totalPot,
      dealerSeatIndex: table.dealerSeatIndex,
      smallBlindSeatIndex: table.smallBlindSeatIndex,
      bigBlindSeatIndex: table.bigBlindSeatIndex,
      activeTurnSeatIndex: table.activeTurnSeatIndex,
      turnDeadline: table.turnDeadline,
      currentBet: table.currentBet,
      minRaiseIncrement: table.minRaiseIncrement,
      winners: table.winners,
      isAutoRunout: table.isAutoRunout,
      nextHandAt: table.nextHandAt,
      rebuyRequest: table.rebuyRequest,
      actionLog: table.actionLog,
      chatMessages: table.chatMessages,
    },
    self: viewer
      ? {
          playerId: viewer.id,
          holeCards: viewer.holeCards,
          currentBestHand:
            viewer.holeCards.length === 2 && !viewer.folded
              ? evaluateBestHand([...viewer.holeCards, ...table.communityCards])
              : null,
        }
      : null,
    isEliminated: Boolean(viewerToken && table.eliminatedTokens.has(viewerToken)),
    rebuyDenied: Boolean(viewerToken && table.declinedRebuyTokens.has(viewerToken)),
  };
}
