import type { DietaryType } from '../types';

export function DietaryMark({ type, size = 'sm' }: { type: DietaryType; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'h-4 w-4 rounded-[3px]' : 'h-[18px] w-[18px] rounded-[4px]';
  const dot = size === 'sm' ? 'h-2 w-2' : 'h-2.5 w-2.5';

  if (type === 'veg') {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center border-[1.7px] border-[#15803D] bg-white ${box}`}
        title="Vegetarian"
        aria-label="Vegetarian"
      >
        <span className={`rounded-full bg-[#15803D] ${dot}`} />
      </span>
    );
  }
  if (type === 'egg') {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center border-[1.7px] border-[#B45309] bg-white ${box}`}
        title="Egg"
        aria-label="Contains Egg"
      >
        <span className={`rounded-full bg-[#D97706] ${dot}`} />
      </span>
    );
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border-[1.7px] border-[#B91C1C] bg-white ${box}`}
      title="Non-Vegetarian"
      aria-label="Non-Vegetarian"
    >
      <span className={`rounded-full bg-[#B91C1C] ${dot}`} />
    </span>
  );
}
