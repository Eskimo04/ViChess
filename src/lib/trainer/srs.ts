/**
 * Spaced repetition (SM-2 style) for opening drills. Each card is one
 * position where it is your move in a repertoire.
 */
export type Grade = 'again' | 'hard' | 'good' | 'easy';

export interface CardState {
  dueAt: number;
  intervalDays: number;
  ease: number;
  reps: number;
  lapses: number;
  lastReviewedAt?: number;
}

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
export const MIN_EASE = 1.3;
export const MAX_INTERVAL_DAYS = 365;

export const newCard = (now: number): CardState => ({
  dueAt: now,
  intervalDays: 0,
  ease: 2.5,
  reps: 0,
  lapses: 0,
});

export function review(card: CardState, grade: Grade, now: number): CardState {
  let { intervalDays, ease, reps, lapses } = card;

  if (grade === 'again') {
    lapses += card.reps > 0 ? 1 : 0;
    reps = 0;
    ease = Math.max(MIN_EASE, ease - 0.2);
    intervalDays = 0;
    return { dueAt: now + 10 * MINUTE, intervalDays, ease, reps, lapses, lastReviewedAt: now };
  }

  if (reps === 0) {
    intervalDays = grade === 'easy' ? 3 : grade === 'hard' ? 0.5 : 1;
  } else if (reps === 1) {
    intervalDays = grade === 'easy' ? 6 : grade === 'hard' ? 2 : 3;
  } else if (grade === 'hard') {
    intervalDays = intervalDays * 1.2;
  } else if (grade === 'easy') {
    intervalDays = intervalDays * ease * 1.3;
  } else {
    intervalDays = intervalDays * ease;
  }

  if (grade === 'hard') ease = Math.max(MIN_EASE, ease - 0.15);
  if (grade === 'easy') ease = ease + 0.15;

  intervalDays = Math.min(MAX_INTERVAL_DAYS, intervalDays);
  reps += 1;
  return {
    dueAt: now + intervalDays * DAY,
    intervalDays,
    ease,
    reps,
    lapses,
    lastReviewedAt: now,
  };
}

/** "in 3 days", "in 10 min", "now" */
export const formatDue = (dueAt: number, now: number): string => {
  const diff = dueAt - now;
  if (diff <= 0) return 'now';
  if (diff < 60 * MINUTE) return `in ${Math.max(1, Math.round(diff / MINUTE))} min`;
  if (diff < DAY) return `in ${Math.round(diff / (60 * MINUTE))} h`;
  const days = Math.round(diff / DAY);
  return `in ${days} day${days === 1 ? '' : 's'}`;
};

export const startOfDay = (now: number): number => {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};
