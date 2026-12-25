export const winterEvents = [
  {slug:'christmas',date:'2026-12-23',name:'聖誕同樂會',start:'18:00',image:'christmas.webp',color:'#b63124',description:'聖誕節前的週三提早到 18:00 開始。下班、下課順路過來，一起熱鬧一下。'},
  {slug:'career-sharing',date:'2027-01-06',name:'職涯分享',start:'19:00',image:'career.webp',color:'#2658a5',description:'聽聽不同工作的人聊自己的工作經驗。對未來有疑問，當天可以直接問。'},
  {slug:'ai-talk',date:'2027-01-13',name:'AI 講座',start:'19:00',image:'ai.webp',color:'#293878',description:'AI 工具怎麼用在工作和生活裡？這場從實際例子聊起，當天可以帶著自己的問題來問。'},
  {slug:'human-library',date:'2027-01-27',name:'真人圖書館',start:'19:00',image:'human-library.webp',color:'#007782',description:'真人圖書館裡的「書」是真人。聽他們分享自己的經歷，有問題可以直接問。'},
  {slug:'career-cards',date:'2027-02-03',name:'職涯探索卡牌',start:'19:00',image:'cards.webp',color:'#674993',description:'用職涯探索卡牌整理自己喜歡什麼、擅長什麼、在意什麼，再跟同桌的人一起討論。'},
  {slug:'hotpot',date:'2027-02-17',name:'火鍋聚會',start:'18:00',image:'hotpot.webp',color:'#8c3662',description:'天氣冷，大家各自帶點食材來，一起煮火鍋、聊聊天。這次提早到 18:00 開始。'},
  {slug:'human-library-2',date:'2027-02-24',name:'真人圖書館 2',start:'19:00',image:'human-library-2.webp',color:'#00814d',description:'真人圖書館第二場。一樣是聽「真人書」分享自己的經歷，有問題可以直接問。'},
] as const;
export type WinterEvent = typeof winterEvents[number];
export const eventEnd = '21:30';
export const pausedDate = '2026-12-30';
export const winterAddress = '臺中市大甲區孟春里中山路二段 6 號';
export const eventPath = (event: WinterEvent) => '/activities/' + event.slug;
export const dateLabel = (date:string) => date.slice(0,4)+'/'+Number(date.slice(5,7))+'/'+Number(date.slice(8,10));
