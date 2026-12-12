import { useState } from 'react';
import { motion } from 'motion/react';
import { formatRankShort, SUIT_SYMBOL } from '../shared/handEvaluator';
import type { Card } from '../shared/types';

interface PlayingCardProps {
  card?: Card | null;
  faceDown?: boolean;
  size?: 'sm' | 'md' | 'lg';
  highlighted?: boolean;
  dimmed?: boolean;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-10 h-14 rounded-md',
  md: 'w-14 h-20 rounded-lg',
  lg: 'w-[68px] h-24 sm:w-[76px] sm:h-[108px] rounded-xl',
};

export function PlayingCard({
  card,
  faceDown = false,
  size = 'md',
  highlighted = false,
  dimmed = false,
}: PlayingCardProps) {
  const [backImgFailed, setBackImgFailed] = useState(false);

  if (faceDown || !card) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -6, scale: 0.94 }}
        animate={{ opacity: dimmed ? 0.45 : 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className={`${SIZE_CLASSES[size]} relative overflow-hidden border border-[#d7ccb4]/40 bg-[#123828] shadow-md select-none shrink-0`}
      >
        {!backImgFailed ? (
          <img
            src="/src/assets/images/poker_card_back_1797071502739.jpg"
            alt="Face-down playing card"
            referrerPolicy="no-referrer"
            onError={() => setBackImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="h-full w-full p-1">
            <div className="h-full w-full rounded-[4px] border border-amber-300/40 bg-[radial-gradient(circle_at_center,_#1b4d38_0%,_#0d2a1d_100%)] flex items-center justify-center">
              <div className="h-3 w-3 rotate-45 border border-amber-300/50" />
            </div>
          </div>
        )}
      </motion.div>
    );
  }

  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const suitSymbol = SUIT_SYMBOL[card.suit];
  const rankText = formatRankShort(card.rank);
  const textColor = isRed ? 'text-[#c8232c]' : 'text-[#161a1d]';

  return (
    <motion.div
      initial={{ opacity: 0, y: -8, scale: 0.94 }}
      animate={{
        opacity: dimmed ? 0.5 : 1,
        y: highlighted ? -4 : 0,
        scale: 1,
      }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={`${SIZE_CLASSES[size]} relative flex flex-col justify-between bg-[#faf8f4] border select-none shrink-0 shadow-[0_6px_16px_rgba(0,0,0,0.45)] ${
        highlighted
          ? 'border-amber-400 ring-2 ring-amber-400/90 shadow-[0_0_22px_rgba(245,158,11,0.45)]'
          : 'border-[#ddd6c7]'
      }`}
    >
      {/* Top-left corner index */}
      <div
        className={`flex flex-col items-center leading-none pl-1.5 pt-1.5 self-start ${textColor}`}
      >
        <span
          className={`font-bold tracking-tight font-mono tabular-nums ${
            size === 'sm' ? 'text-[11px]' : size === 'md' ? 'text-sm' : 'text-base sm:text-lg'
          }`}
        >
          {rankText}
        </span>
        <span
          className={`${
            size === 'sm' ? 'text-[10px]' : size === 'md' ? 'text-xs' : 'text-sm'
          }`}
        >
          {suitSymbol}
        </span>
      </div>

      {/* Center suit watermark */}
      <div
        className={`absolute inset-0 flex items-center justify-center pointer-events-none ${textColor}`}
      >
        <span
          className={`${
            size === 'sm'
              ? 'text-lg opacity-85'
              : size === 'md'
              ? 'text-2xl opacity-90'
              : 'text-3xl sm:text-4xl opacity-90'
          }`}
        >
          {suitSymbol}
        </span>
      </div>

      {/* Bottom-right inverted corner index (hidden on sm for clarity) */}
      {size !== 'sm' && (
        <div
          className={`flex flex-col items-center leading-none pr-1.5 pb-1.5 self-end rotate-180 ${textColor}`}
        >
          <span
            className={`font-bold tracking-tight font-mono tabular-nums ${
              size === 'md' ? 'text-sm' : 'text-base sm:text-lg'
            }`}
          >
            {rankText}
          </span>
          <span className={size === 'md' ? 'text-xs' : 'text-sm'}>{suitSymbol}</span>
        </div>
      )}
    </motion.div>
  );
}
