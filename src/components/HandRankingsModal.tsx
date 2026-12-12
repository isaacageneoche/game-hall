import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface HandRankingsModalProps {
  open: boolean;
  initialTab?: 'rankings' | 'rules';
  onClose: () => void;
}

const RANKINGS = [
  {
    name: 'Royal Flush',
    example: 'A♠ K♠ Q♠ J♠ 10♠',
    note: 'Ten through Ace in the same suit.',
  },
  {
    name: 'Straight Flush',
    example: '9♥ 8♥ 7♥ 6♥ 5♥',
    note: 'Five consecutive cards of the same suit.',
  },
  {
    name: 'Four of a Kind',
    example: 'Q♠ Q♥ Q♦ Q♣ 7♠',
    note: 'All four cards of the same rank.',
  },
  {
    name: 'Full House',
    example: 'K♠ K♥ K♦ 10♣ 10♠',
    note: 'Three of a kind plus a pair.',
  },
  {
    name: 'Flush',
    example: 'A♦ J♦ 9♦ 6♦ 3♦',
    note: 'Any five cards of the same suit.',
  },
  {
    name: 'Straight',
    example: '10♣ 9♦ 8♥ 7♠ 6♣',
    note: 'Five consecutive ranks in mixed suits.',
  },
  {
    name: 'Three of a Kind',
    example: '8♠ 8♥ 8♦ K♣ 4♠',
    note: 'Three cards of the same rank.',
  },
  {
    name: 'Two Pair',
    example: 'J♠ J♦ 5♣ 5♥ A♠',
    note: 'Two different pairs plus one kicker.',
  },
  {
    name: 'One Pair',
    example: 'A♥ A♣ Q♦ 9♠ 4♣',
    note: 'Two cards of the same rank.',
  },
  {
    name: 'High Card',
    example: 'A♠ J♦ 8♣ 6♥ 2♠',
    note: 'Highest card plays when no hand is made.',
  },
];

export const HOUSE_TABLE_RULES = [
  {
    index: '01.',
    title: 'No-Limit Hold’em & Side Pots',
    body: 'Each player is dealt two private hole cards, with Small and Big Blinds rotating clockwise (in two-player heads-up play, the Dealer posts the Small Blind). Best 5 cards of 7 win, and all-in side pots are resolved automatically.',
  },
  {
    index: '02.',
    title: '25-Second Turn Clock & Auto-Fold',
    body: 'Active players have 25 seconds (or 15 seconds if selected by the host) to Fold, Check, Call, or Raise, with a live countdown on their dashboard. Failing to act before time expires automatically folds the hand.',
  },
  {
    index: '03.',
    title: '3-Strike Inactivity Removal',
    body: 'If a player times out three consecutive times, they are automatically removed from the table and their remaining chip stack becomes void. Any chips already committed to the current pot remain in play.',
  },
  {
    index: '04.',
    title: 'Knockout Elimination & Rebuy Rules',
    body: 'After each hand, the table pauses for 10 seconds before dealing the next hand. Any player who loses all their chips is immediately eliminated; at multiplayer tables, free rebuys are disabled and an eliminated player can only rebuy for half the entry stake if every live player unanimously agrees. When playing against bots with no other live users at the table, direct rebuy is available.',
  },
];

export function HandRankingsModal({
  open,
  initialTab = 'rankings',
  onClose,
}: HandRankingsModalProps) {
  const [tab, setTab] = useState<'rankings' | 'rules'>(initialTab);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hand-rankings-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-white/10 bg-[#151b19] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4 gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <h2
              id="hand-rankings-title"
              className="text-lg sm:text-xl font-semibold text-[#f3f1ec] truncate"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {tab === 'rankings' ? 'Hand Rankings' : 'Table Rules'}
            </h2>
            <div className="flex items-center gap-1 rounded-lg bg-[#0d1110] p-1 border border-white/[0.06] shrink-0">
              <button
                type="button"
                onClick={() => setTab('rules')}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'rules'
                    ? 'bg-[#1f2825] text-[#f3f1ec]'
                    : 'text-[#8c9691] hover:text-[#f3f1ec]'
                }`}
              >
                Table Rules
              </button>
              <button
                type="button"
                onClick={() => setTab('rankings')}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'rankings'
                    ? 'bg-[#1f2825] text-[#f3f1ec]'
                    : 'text-[#8c9691] hover:text-[#f3f1ec]'
                }`}
              >
                Hand Rankings
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#9ea8a3] hover:bg-white/5 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 shrink-0 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {tab === 'rankings' ? (
          <div className="max-h-[70vh] overflow-y-auto subtle-scroll divide-y divide-white/[0.06] px-6 py-2">
            {RANKINGS.map((item, idx) => (
              <div
                key={item.name}
                className="flex items-center justify-between gap-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-xs text-amber-400/90 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span className="font-semibold text-sm text-[#f3f1ec]">
                      {item.name}
                    </span>
                  </div>
                  <p className="text-xs text-[#9ea8a3] mt-0.5 pl-7">{item.note}</p>
                </div>
                <span className="font-mono text-xs sm:text-sm text-[#f3f1ec] whitespace-nowrap shrink-0 tracking-wide bg-white/[0.04] border border-white/[0.08] rounded-md px-2.5 py-1">
                  {item.example}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="max-h-[70vh] overflow-y-auto subtle-scroll divide-y divide-white/[0.06] px-6 py-3">
            {HOUSE_TABLE_RULES.map((rule) => (
              <div key={rule.index} className="py-3.5 space-y-1">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs text-amber-400/90 tabular-nums">
                    {rule.index}
                  </span>
                  <h3 className="text-sm font-semibold text-[#f3f1ec]">{rule.title}</h3>
                </div>
                <p className="text-xs text-[#b8c0bc] leading-relaxed pl-7">{rule.body}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
