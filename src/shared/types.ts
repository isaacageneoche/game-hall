export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // 11=J, 12=Q, 13=K, 14=A

export interface Card {
  rank: Rank;
  suit: Suit;
}

export type HandCategory =
  | 0 // High Card
  | 1 // One Pair
  | 2 // Two Pair
  | 3 // Three of a Kind
  | 4 // Straight
  | 5 // Flush
  | 6 // Full House
  | 7 // Four of a Kind
  | 8 // Straight Flush
  | 9; // Royal Flush

export interface EvaluatedHand {
  category: HandCategory;
  categoryName: string;
  description: string;
  score: number;
  bestCards: Card[];
}

export type GamePhase =
  | 'WAITING'
  | 'PREFLOP'
  | 'FLOP'
  | 'TURN'
  | 'RIVER'
  | 'SHOWDOWN';

export type PlayerActionType = 'fold' | 'check' | 'call' | 'raise';

export interface PotSlice {
  amount: number;
  eligiblePlayerIds: string[];
}

export interface PotWinner {
  playerId: string;
  playerName: string;
  amount: number;
  handDescription: string;
  bestCards: Card[];
  isSplit: boolean;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface HandLogEntry {
  id: string;
  text: string;
  timestamp: number;
}

export interface TableConfig {
  tableName: string;
  smallBlind: number;
  bigBlind: number;
  startingStack: number;
  maxSeats: number;
  turnTimerSeconds: number; // 0 = no timer
}

export interface PublicPlayer {
  id: string;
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
  hasHoleCards: boolean;
  revealedCards: Card[] | null;
  lastAction: string | null;
  evaluatedHand: EvaluatedHand | null;
  consecutiveTimeouts: number;
}

export interface RebuyVoteRequest {
  requesterToken: string;
  requesterName: string;
  amount: number;
  requiredVoterIds: string[];
  approvedVoterIds: string[];
  declinedVoterIds: string[];
  createdAt: number;
}

export interface PublicTableState {
  roomCode: string;
  hostId: string;
  config: TableConfig;
  phase: GamePhase;
  handNumber: number;
  players: PublicPlayer[];
  communityCards: Card[];
  pots: PotSlice[];
  totalPot: number;
  dealerSeatIndex: number;
  smallBlindSeatIndex: number;
  bigBlindSeatIndex: number;
  activeTurnSeatIndex: number | null;
  turnDeadline: number | null; // epoch ms
  currentBet: number;
  minRaiseIncrement: number;
  winners: PotWinner[];
  isAutoRunout: boolean;
  nextHandAt: number | null; // epoch ms when auto-dealing next hand
  rebuyRequest: RebuyVoteRequest | null;
  actionLog: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface PrivatePlayerState {
  playerId: string;
  holeCards: Card[];
  currentBestHand: EvaluatedHand | null;
}

export interface RoomSnapshot {
  table: PublicTableState;
  self: PrivatePlayerState | null;
  isEliminated: boolean;
  rebuyDenied: boolean;
}

// Client -> Server WebSocket messages
export type ClientMessage =
  | {
      type: 'join_room';
      roomCode: string;
      playerName: string;
      playerToken: string;
      preferredSeat?: number;
    }
  | { type: 'take_seat'; seatIndex: number }
  | { type: 'leave_seat' }
  | { type: 'toggle_sit_out' }
  | { type: 'start_hand' }
  | { type: 'player_action'; action: PlayerActionType; amount?: number }
  | { type: 'show_cards' }
  | { type: 'request_rebuy' }
  | { type: 'vote_rebuy'; approve: boolean }
  | { type: 'add_bot'; seatIndex?: number }
  | { type: 'remove_bot'; playerId: string }
  | { type: 'update_config'; config: Partial<TableConfig> }
  | { type: 'send_chat'; text: string };

// Server -> Client WebSocket messages
export type ServerMessage =
  | { type: 'room_state'; snapshot: RoomSnapshot }
  | { type: 'chat_message'; message: ChatMessage }
  | { type: 'error'; message: string }
  | { type: 'kicked'; message: string }
  | { type: 'sound_cue'; cue: 'deal' | 'chip' | 'check' | 'fold' | 'turn' | 'win' };
