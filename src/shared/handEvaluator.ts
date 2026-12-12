import type { Card, EvaluatedHand, HandCategory, Rank, Suit } from './types.ts';

const RANK_PLURAL: Record<Rank, string> = {
  2: 'Twos',
  3: 'Threes',
  4: 'Fours',
  5: 'Fives',
  6: 'Sixes',
  7: 'Sevens',
  8: 'Eights',
  9: 'Nines',
  10: 'Tens',
  11: 'Jacks',
  12: 'Queens',
  13: 'Kings',
  14: 'Aces',
};

const RANK_SINGULAR: Record<Rank, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'Jack',
  12: 'Queen',
  13: 'King',
  14: 'Ace',
};

export const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export function formatRankShort(rank: Rank): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank);
}

export function cardKey(c: Card): string {
  return `${c.rank}-${c.suit}`;
}

function encodeScore(category: HandCategory, tiebreakers: number[]): number {
  // Base-15 encoding fits safely inside JS safe integer (max 10 * 15^5 < 10^7)
  let score = category * Math.pow(15, 5);
  for (let i = 0; i < 5; i++) {
    const val = tiebreakers[i] ?? 0;
    score += val * Math.pow(15, 4 - i);
  }
  return score;
}

export function evaluateFiveCards(cards: Card[]): EvaluatedHand {
  const sorted = [...cards].sort((a, b) => b.rank - a.rank);
  const ranks = sorted.map((c) => c.rank);

  const isFlush = sorted.every((c) => c.suit === sorted[0].suit);

  // Check Straight (including Ace-low wheel: A, 5, 4, 3, 2)
  let isStraight = false;
  let straightHigh = 0;

  const uniqueRanks = Array.from(new Set(ranks));
  if (uniqueRanks.length === 5) {
    if (uniqueRanks[0] - uniqueRanks[4] === 4) {
      isStraight = true;
      straightHigh = uniqueRanks[0];
    } else if (
      uniqueRanks[0] === 14 &&
      uniqueRanks[1] === 5 &&
      uniqueRanks[2] === 4 &&
      uniqueRanks[3] === 3 &&
      uniqueRanks[4] === 2
    ) {
      isStraight = true;
      straightHigh = 5;
    }
  }

  // Group counts
  const countsMap = new Map<Rank, number>();
  for (const r of ranks) {
    countsMap.set(r, (countsMap.get(r) ?? 0) + 1);
  }

  const groups = Array.from(countsMap.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1]; // higher frequency first
    return b[0] - a[0]; // higher rank first
  });

  if (isStraight && isFlush) {
    if (straightHigh === 14) {
      return {
        category: 9,
        categoryName: 'Royal Flush',
        description: 'Royal Flush',
        score: encodeScore(9, [14]),
        bestCards: sorted,
      };
    }
    return {
      category: 8,
      categoryName: 'Straight Flush',
      description: `Straight Flush, ${RANK_SINGULAR[straightHigh as Rank]} high`,
      score: encodeScore(8, [straightHigh]),
      bestCards: sorted,
    };
  }

  if (groups[0][1] === 4) {
    const quadRank = groups[0][0];
    const kicker = groups[1][0];
    return {
      category: 7,
      categoryName: 'Four of a Kind',
      description: `Four of a Kind, ${RANK_PLURAL[quadRank]}`,
      score: encodeScore(7, [quadRank, kicker]),
      bestCards: sorted,
    };
  }

  if (groups[0][1] === 3 && groups[1][1] === 2) {
    const trips = groups[0][0];
    const pair = groups[1][0];
    return {
      category: 6,
      categoryName: 'Full House',
      description: `Full House, ${RANK_PLURAL[trips]} full of ${RANK_PLURAL[pair]}`,
      score: encodeScore(6, [trips, pair]),
      bestCards: sorted,
    };
  }

  if (isFlush) {
    return {
      category: 5,
      categoryName: 'Flush',
      description: `Flush, ${RANK_SINGULAR[ranks[0]]} high`,
      score: encodeScore(5, ranks),
      bestCards: sorted,
    };
  }

  if (isStraight) {
    return {
      category: 4,
      categoryName: 'Straight',
      description: `Straight, ${RANK_SINGULAR[straightHigh as Rank]} high`,
      score: encodeScore(4, [straightHigh]),
      bestCards: sorted,
    };
  }

  if (groups[0][1] === 3) {
    const trips = groups[0][0];
    const k1 = groups[1][0];
    const k2 = groups[2][0];
    return {
      category: 3,
      categoryName: 'Three of a Kind',
      description: `Three of a Kind, ${RANK_PLURAL[trips]}`,
      score: encodeScore(3, [trips, k1, k2]),
      bestCards: sorted,
    };
  }

  if (groups[0][1] === 2 && groups[1][1] === 2) {
    const highPair = groups[0][0];
    const lowPair = groups[1][0];
    const kicker = groups[2][0];
    return {
      category: 2,
      categoryName: 'Two Pair',
      description: `Two Pair, ${RANK_PLURAL[highPair]} & ${RANK_PLURAL[lowPair]}`,
      score: encodeScore(2, [highPair, lowPair, kicker]),
      bestCards: sorted,
    };
  }

  if (groups[0][1] === 2) {
    const pair = groups[0][0];
    const kickers = groups.slice(1).map((g) => g[0]);
    return {
      category: 1,
      categoryName: 'One Pair',
      description: `Pair of ${RANK_PLURAL[pair]}`,
      score: encodeScore(1, [pair, ...kickers]),
      bestCards: sorted,
    };
  }

  return {
    category: 0,
    categoryName: 'High Card',
    description: `${RANK_SINGULAR[ranks[0]]} High`,
    score: encodeScore(0, ranks),
    bestCards: sorted,
  };
}

export function evaluateBestHand(cards: Card[]): EvaluatedHand | null {
  if (cards.length < 2) return null;

  if (cards.length < 5) {
    // Partial hand evaluation (e.g. Preflop 2 cards) for local HUD hint
    const sorted = [...cards].sort((a, b) => b.rank - a.rank);
    if (sorted.length === 2 && sorted[0].rank === sorted[1].rank) {
      return {
        category: 1,
        categoryName: 'Pocket Pair',
        description: `Pocket ${RANK_PLURAL[sorted[0].rank]}`,
        score: encodeScore(1, [sorted[0].rank]),
        bestCards: sorted,
      };
    }
    return {
      category: 0,
      categoryName: 'High Card',
      description: `${RANK_SINGULAR[sorted[0].rank]} High`,
      score: encodeScore(0, sorted.map((c) => c.rank)),
      bestCards: sorted,
    };
  }

  if (cards.length === 5) {
    return evaluateFiveCards(cards);
  }

  // Generate all C(n, 5) combinations (max C(7, 5) = 21 combinations)
  let best: EvaluatedHand | null = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const candidate = evaluateFiveCards([
              cards[a],
              cards[b],
              cards[c],
              cards[d],
              cards[e],
            ]);
            if (!best || candidate.score > best.score) {
              best = candidate;
            }
          }
        }
      }
    }
  }
  return best;
}
