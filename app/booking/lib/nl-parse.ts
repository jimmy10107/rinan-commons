// 一句話預約：把「下週六下午兩點到五點，室內讀書會 15 人」這類中文句子，拆成日期、時段、空間、人數、活動類型與名稱。
// 純規則解析、在瀏覽器執行，不送出任何資料。這個檔案不 import 其他模組，方便用 node --test 直接測試。

export type NlSpace = { id: string; name: string; short_name: string };
export type NlOptions = { today: string; spaces: NlSpace[]; categories: string[]; slotMinutes?: number; opens?: string; closes?: string };
export type NlResult = {
  date?: string;
  start?: string;
  end?: string;
  attendees?: number;
  spaceIds?: string[];
  category?: string;
  title?: string;
  hints: string[];
  found: number;
};

const pad2 = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${pad2(m)}-${pad2(d)}`;
function addDays(s: string, n: number) {
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
function dow(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
function validDate(y: number, m: number, d: number) {
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}
const fmt = (min: number) => `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`;
const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

const CN: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
export function cnToInt(s: string): number | null {
  if (/^\d+$/.test(s)) return Number(s);
  let section = 0, num = 0, seen = false;
  for (const ch of s) {
    if (ch in CN) { num = CN[ch]; seen = true; }
    else if (ch === '十') { section += (num || 1) * 10; num = 0; seen = true; }
    else if (ch === '百') { section += (num || 1) * 100; num = 0; seen = true; }
    else return null;
  }
  return seen ? section + num : null;
}

const WEEK_CHAR: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7 };

/** 全形轉半形、中文數字轉阿拉伯數字、星期統一成「週N」（N=1..7，7 為週日） */
export function normalize(input: string) {
  let t = input.normalize('NFKC');
  t = t.replace(/[～〜~－—–]/g, '-').replace(/[：]/g, ':').replace(/[／]/g, '/');
  t = t.replace(/(星期|禮拜|礼拜|週|周)\s*([一二三四五六日天1-7])/g, (_, __, c: string) => `週${WEEK_CHAR[c]}`);
  t = t.replace(/(週|周)末/g, '週6');
  t = t.replace(/[零〇一二兩两三四五六七八九十百]+/g, run => {
    const n = cnToInt(run);
    return n === null ? run : String(n);
  });
  return t;
}

const PERIOD = '(凌晨|清晨|早上|早晨|上午|中午|下午|午後|傍晚|晚上|晚間|夜間|夜晚|今晚|明晚|晚)';
const CLOCK = '(\\d{1,2})(?:\\s*:\\s*(\\d{2})|\\s*[點点時](?:\\s*(半|整|(\\d{1,2})\\s*分?))?)?';
const RANGE_RE = new RegExp(`${PERIOD}?\\s*${CLOCK}\\s*(?:-|到|至)\\s*${PERIOD}?\\s*${CLOCK}`, 'g');
const SINGLE_RE = new RegExp(`${PERIOD}?\\s*(\\d{1,2})(?:\\s*:\\s*(\\d{2})|\\s*[點点時](?:\\s*(半|整|(\\d{1,2})\\s*分?))?)`, 'g');

const PM = new Set(['下午', '午後', '傍晚', '晚上', '晚間', '夜間', '夜晚', '今晚', '明晚', '晚']);

function withPeriod(h: number, period: string | undefined) {
  if (h > 12 || !period) return h;
  if (PM.has(period)) return h === 12 ? (period === '下午' || period === '午後' ? 12 : 24) : h + 12;
  if (period === '中午') return h <= 4 ? h + 12 : h;
  if (period === '凌晨' && h === 12) return 0;
  return h;
}
function minutePart(mm?: string, half?: string, min?: string) {
  if (mm) return Number(mm);
  if (half === '半') return 30;
  if (min) return Number(min);
  return 0;
}
const hasMarker = (raw: string) => /[:點点時]/.test(raw);

const SPACE_ALIASES: Record<string, string[]> = {
  indoor: ['室內', '室内', '屋內', '屋裡', '裡面', '站房', '展間', '教室'],
  outdoor: ['戶外', '户外', '室外', '外面', '廣場', '草地', '休憩區'],
};
const WHOLE = ['包場', '全場', '整個稻站', '整間', '全部空間', '室內外', '室內和戶外', '室內跟戶外', '室內與戶外'];

const CATEGORY_KEYWORDS: [string, string[]][] = [
  ['講座／分享會', ['講座', '分享會', '演講', '座談', '對談', '說明會']],
  ['工作坊／課程', ['工作坊', '課程', '手作', '教學', '上課', '培訓', 'workshop']],
  ['放映／讀書會', ['放映', '電影', '讀書會', '共讀', '觀影', '看片', '映後']],
  ['會議／共同工作', ['會議', '開會', '討論', '共同工作', '辦公', '工作會']],
  ['團體參訪／導覽', ['參訪', '導覽', '走讀', '校外教學', '參觀', '來訪', '旅行團', '踩線']],
  ['拍攝／採訪', ['拍攝', '拍照', '攝影', '採訪', '錄影', '婚紗', '取景']],
  ['市集／展演', ['市集', '擺攤', '展覽', '演出', '表演', '音樂會', '展演', '快閃']],
  ['聚會／其他', ['聚會', '生日', '派對', '聚餐', '野餐', '同學會', '慶生']],
];

const PERIOD_DEFAULTS: [RegExp, string, string][] = [
  [/整天|全天/, '', ''],
  [/凌晨|清晨|早上|早晨|上午/, '09:00', '12:00'],
  [/中午/, '12:00', '14:00'],
  [/下午|午後/, '14:00', '17:00'],
  [/傍晚/, '17:00', '19:00'],
  [/晚上|晚間|夜間|夜晚|今晚|明晚/, '18:00', '21:00'],
];

export function parseBookingText(input: string, opts: NlOptions): NlResult {
  const result: NlResult = { hints: [], found: 0 };
  const raw = input.trim();
  if (!raw) return result;
  const t = normalize(raw);
  const slot = opts.slotMinutes ?? 60;
  const today = opts.today;
  const [ty, tm, td] = today.split('-').map(Number);

  // ── 日期 ──
  let m: RegExpMatchArray | null;
  const inferYear = (mo: number, d: number) => (ymd(ty, mo, d) < today ? ty + 1 : ty);
  if ((m = t.match(/(\d{4})\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})/))) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (validDate(y, mo, d)) result.date = ymd(y, mo, d);
  } else if ((m = t.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日號号]?/)) || (m = t.match(/(?:^|[^\d/:.])(\d{1,2})\/(\d{1,2})(?![\d/])/))) {
    const [mo, d] = [Number(m[1]), Number(m[2])];
    const y = inferYear(mo, d);
    if (validDate(y, mo, d)) result.date = ymd(y, mo, d);
  } else if (/大後天/.test(t)) result.date = addDays(today, 3);
  else if (/後天/.test(t)) result.date = addDays(today, 2);
  else if (/明天|明日|明晚|明早/.test(t)) result.date = addDays(today, 1);
  else if (/今天|今日|今晚/.test(t)) result.date = today;
  else if ((m = t.match(/(下下|下個|下|這個|這|本)?\s*週([1-7])/))) {
    const target = Number(m[2]);
    const todayDow = dow(today);
    const monday = addDays(today, -((todayDow + 6) % 7));
    const prefix = m[1] ?? '';
    if (prefix === '下下') result.date = addDays(monday, 14 + target - 1);
    else if (prefix.startsWith('下')) result.date = addDays(monday, 7 + target - 1);
    else if (prefix) result.date = addDays(monday, target - 1);
    else result.date = addDays(today, ((target % 7) - todayDow + 7) % 7);
    if (/週末/.test(raw) || /周末/.test(raw)) result.hints.push('「週末」先以週六計算');
  } else if ((m = t.match(/(?:^|[^\d/])(\d{1,2})\s*[號号]/))) {
    const d = Number(m[1]);
    let y = ty, mo = tm;
    if (d < td || /下個?月/.test(t)) { mo += 1; if (mo > 12) { mo = 1; y += 1; } }
    if (validDate(y, mo, d)) result.date = ymd(y, mo, d);
  }
  if (result.date && result.date < today) result.hints.push('這個日期已經過了');

  // ── 時間 ──
  let start: number | undefined;
  let end: number | undefined;
  let guessedPm = false;
  for (const r of t.matchAll(RANGE_RE)) {
    const before = t[(r.index ?? 0) - 1] ?? '';
    const after = t.slice((r.index ?? 0) + r[0].length).trimStart()[0] ?? '';
    const [whole, p1, h1s, mm1, half1, min1, p2raw, h2s, mm2, half2, min2] = r;
    const side1 = whole.split(/-|到|至/)[0];
    const side2 = whole.slice(side1.length);
    if ((/^\d/.test(whole) && /[\d/]/.test(before)) || /[人位名/月日號号]/.test(after)) continue;
    if (!(hasMarker(side1) || hasMarker(side2) || p1 || p2raw)) continue;
    let h1 = Number(h1s), h2 = Number(h2s);
    if (h1 > 24 || h2 > 24) continue;
    const p2 = p2raw ?? p1;
    h1 = withPeriod(h1, p1);
    h2 = withPeriod(h2, p2);
    if (!p1 && !p2raw && h1 >= 1 && h1 <= 7) { h1 += 12; guessedPm = true; }
    start = h1 * 60 + minutePart(mm1, half1, min1);
    end = h2 * 60 + minutePart(mm2, half2, min2);
    if (end <= start && end + 720 <= 1440) end += 720;
    break;
  }
  if (start === undefined) {
    for (const r of t.matchAll(SINGLE_RE)) {
      const before = t[(r.index ?? 0) - 1] ?? '';
      if (/^\d/.test(r[0]) && /[\d/]/.test(before)) continue;
      const [, p, hs, mm, half, min] = r;
      let h = Number(hs);
      if (h > 24) continue;
      h = withPeriod(h, p);
      if (!p && h >= 1 && h <= 7) { h += 12; guessedPm = true; }
      start = h * 60 + minutePart(mm, half, min);
      break;
    }
    if (start !== undefined) {
      let dur = 0;
      const hm = t.match(/(\d+(?:\.\d+)?)?\s*個?\s*(半)?\s*(?:小時|鐘頭|hours?|hrs?)/i);
      if (hm && (hm[1] || hm[2])) dur = (Number(hm[1] ?? 0) + (hm[2] ? 0.5 : 0)) * 60;
      const mm = t.match(/(\d+)\s*分鐘/);
      if (!dur && mm) dur = Number(mm[1]);
      if (dur) end = start + dur;
      else { end = start + 2 * 60; result.hints.push('沒寫結束時間，先抓 2 小時'); }
    }
  }
  if (start === undefined) {
    for (const [re, a, b] of PERIOD_DEFAULTS) {
      if (re.test(t)) {
        start = toMin(a || opts.opens || '09:00');
        end = toMin(b || opts.closes || '22:00');
        result.hints.push('只寫了時段，先抓常用的時間，可以再調整');
        break;
      }
    }
  }
  if (guessedPm) result.hints.push('沒寫上午或下午，先當作下午');
  if (start !== undefined && end !== undefined) {
    const s = Math.floor(start / slot) * slot;
    const e = Math.min(1440, Math.ceil(end / slot) * slot);
    if (e > s) {
      if (s !== start || e !== end) result.hints.push(`時段以 ${slot} 分鐘為單位，已調整為 ${fmt(s)}–${fmt(e)}`);
      result.start = fmt(s);
      result.end = fmt(e);
    } else {
      result.hints.push('結束時間要晚於開始時間');
    }
  }

  // ── 人數 ──
  const pm = t.match(/(\d{1,3})\s*(?:-|到|至)?\s*(\d{1,3})?\s*個?\s*(?:人|位|名)/);
  if (pm) {
    const n = Math.max(Number(pm[1]), Number(pm[2] ?? 0));
    if (n >= 1 && n <= 500) result.attendees = n;
  }

  // ── 空間 ──
  if (WHOLE.some(w => raw.includes(w))) result.spaceIds = opts.spaces.map(s => s.id);
  else {
    const hits = opts.spaces.filter(s => [s.name, s.short_name, ...(SPACE_ALIASES[s.id] ?? [])].some(a => a && raw.includes(a)));
    if (hits.length) result.spaceIds = hits.map(s => s.id);
  }

  // ── 類型 ──
  let best: { cat: string; at: number; word: string } | null = null;
  for (const [cat, words] of CATEGORY_KEYWORDS) {
    if (!opts.categories.includes(cat)) continue;
    for (const w of words) {
      const at = raw.toLowerCase().indexOf(w.toLowerCase());
      if (at >= 0 && (!best || at < best.at)) best = { cat, at, word: w };
    }
  }
  if (best) result.category = best.cat;

  // ── 活動名稱：去掉日期、時間、人數、空間與贅字後剩下的片語 ──
  const N = '[0-9零〇一二兩两三四五六七八九十百]+';
  let rest = raw.normalize('NFKC');
  const strip = [
    `(\\d{4}[年/.-])?${N}\\s*[月/.-]\\s*${N}\\s*[日號号]?`,
    '(今天|今日|明天|明日|後天|大後天|今晚|明晚|明早)',
    '(下下|下個|下|這個|這|本)?\\s*(星期|禮拜|礼拜|週|周)\\s*[一二三四五六日天末1-7]',
    `${PERIOD}?\\s*${N}\\s*([:：]\\s*${N}|[點点時](\\s*(半|整|${N}\\s*分?))?)?\\s*(-|到|至|~|～)\\s*${PERIOD}?\\s*${N}\\s*([:：]\\s*${N}|[點点時](\\s*(半|整|${N}\\s*分?))?)?`,
    `${PERIOD}?\\s*${N}\\s*([:：]\\s*${N}|[點点時](\\s*(半|整|${N}\\s*分?))?)`,
    `${N}?\\s*個?\\s*半?\\s*(小時|鐘頭|分鐘)`,
    `(約|大約|大概|預計|共|一共)?\\s*${N}\\s*(-|到|至)?\\s*(${N})?\\s*個?\\s*(人|位|名)(左右)?`,
    `${N}\\s*[號号]`,
    PERIOD, '整天', '全天',
    ...WHOLE, ...Object.values(SPACE_ALIASES).flat(), ...opts.spaces.flatMap(s => [s.name, s.short_name]),
    '我們|我|想要|想|希望|打算|要|預約|預定|借用|租借|租用|借|使用|申請|在|於|左右|大約|大概|請問|可以嗎|可以|嗎|謝謝|場地|空間|日南稻站|稻站|的時候|時候',
  ];
  for (const p of strip) rest = rest.replace(new RegExp(p, 'g'), ' ');
  const pieces = rest.split(/[\s,，。.、;；:：!！?？()（）「」]+/)
    .map(s => s.replace(/^(來|辦一場|辦個|辦|舉辦|做|開|進行|帶|一場|一個|和|跟|與|及|然後)+/, '').replace(/(一下|一場)$/, '').trim())
    .filter(s => /[\p{Script=Han}A-Za-z]{2,}/u.test(s));
  const withWord = best ? pieces.find(s => s.toLowerCase().includes(best!.word.toLowerCase())) : undefined;
  const title = withWord ?? pieces.sort((a, b) => b.length - a.length)[0];
  if (title) result.title = title.slice(0, 40);

  result.found = [result.date, result.start, result.attendees, result.spaceIds, result.category, result.title].filter(Boolean).length;
  return result;
}
