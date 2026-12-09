import type { Space } from './api';

/** 平常坐得下的人數（沒有填 details.seats 就用最多人數） */
export const seatsOf = (s: Space) => s.details?.seats ?? s.capacity;

/** 「平常座位約 30–45 人」或「約 60 人」 */
export const seatsLine = (s: Space) => (s.details?.seats_text ? `平常座位約 ${s.details.seats_text} 人` : `約 ${s.capacity} 人`);

/** 選好的空間合起來：平常座位、最多人數，以及給人看的說明 */
export function peopleOf(spaces: Space[]) {
  const seats = spaces.reduce((n, s) => n + seatsOf(s), 0);
  const max = spaces.reduce((n, s) => n + s.capacity, 0);
  const seatsText = spaces.length === 1 && spaces[0].details?.seats_text ? spaces[0].details.seats_text : String(seats);
  const text = seats < max ? `平常座位約 ${seatsText} 人，加椅子最多約 ${max} 人。` : `這裡最多約 ${max} 人。`;
  return { seats, max, text };
}
