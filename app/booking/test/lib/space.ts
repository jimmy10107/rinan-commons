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

/** 空間與活動類型的圖示、白話名稱（借場地頁與管理後台共用） */
export const SPACE_ICON: Record<string, string> = { indoor: '🏠', outdoor: '🌳' };
export const CATEGORY_LOOK: Record<string, { icon: string; label: string }> = {
  '講座／分享會': { icon: '🎤', label: '講座、分享' },
  '工作坊／課程': { icon: '✂️', label: '上課、手作' },
  '放映／讀書會': { icon: '📚', label: '讀書會、看影片' },
  '會議／共同工作': { icon: '💬', label: '開會、一起工作' },
  '團體參訪／導覽': { icon: '🚶', label: '參觀、導覽' },
  '拍攝／採訪': { icon: '📷', label: '拍照、採訪' },
  '市集／展演': { icon: '🎪', label: '市集、表演' },
  '聚會／其他': { icon: '🎉', label: '聚會、其他' },
  '休館／保留': { icon: '🔒', label: '休館、保留' },
};
export const look = (c: string) => CATEGORY_LOOK[c] ?? { icon: '📌', label: c };
