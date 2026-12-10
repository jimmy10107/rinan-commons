"use client";

import type { CSSProperties } from "react";
import { paperStocks } from "./botanical-config";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const paperEdge = "M2 3L110 2L195 4L278 1L361 3L478 1L477 104L479 182L477 278L479 397L477 488L479 598L380 597L285 599L188 597L89 599L1 597L3 490L1 390L3 283L1 181Z";
const ink = "#334d4d";
export function validPaperStock(value: unknown): number { return Number.isInteger(value) && Number(value)>=0 && Number(value)<6 ? Number(value) : 0; }

export function PaperStockLayer({paper,texture=true}:{paper:number;texture?:boolean}) {
  const stock=paperStocks[validPaperStock(paper)];
  return <g data-paper-stock={stock.id}>
    <path d={paperEdge} fill={stock.color} />
    {texture && <image href={`${basePath}/library/art/botanical-paper-v1.webp`} x="0" y="0" width="480" height="600" preserveAspectRatio="xMidYMid slice" opacity={stock.id===1?.2:.32} style={{mixBlendMode:"multiply"}} pointerEvents="none" />}
    <g fill="none" stroke="#92866e" strokeWidth=".65" opacity=".17" pointerEvents="none">
      {stock.id===0 && Array.from({length:90},(_,i)=>{const x=14+i*67%450,y=14+i*137%570;return <path key={i} d={`M${x} ${y}q${6+i%6} ${-2-i%3} ${9+i%7} ${i%3}`} />;})}
      {stock.id===1 && Array.from({length:45},(_,i)=>{const x=19+i*71%431,y=18+i*109%562;return <path key={i} d={`M${x} ${y}q4-3 8 0q4 3 8 0`} strokeWidth=".45" />;})}
      {stock.id===2 && Array.from({length:34},(_,i)=><path key={i} d={`M10 ${15+i*17}Q210 ${3+i*17} 469 ${17+i*17}`} opacity=".55" />)}
      {stock.id===3 && Array.from({length:28},(_,i)=>{const x=25+i*101%429,y=23+i*157%545;return <path key={i} d={`M${x} ${y}q-6-8 1-13q8 4 5 11Z`} fill="#b77973" fillOpacity=".22" strokeOpacity=".25" />;})}
      {stock.id===4 && Array.from({length:70},(_,i)=>{const x=16+i*83%447,y=18+i*127%559;return <path key={i} d={`M${x} ${y}l${2+i%3} ${-5-i%4}`} stroke="#ac8756" strokeWidth={i%3?1:1.6} />;})}
      {stock.id===5 && <g opacity=".28">{Array.from({length:48},(_,i)=><path key={`v${i}`} d={`M${8+i*10} 3V597`} />)}{Array.from({length:60},(_,i)=><path key={`h${i}`} d={`M3 ${8+i*10}H477`} />)}</g>}
    </g>
    <path d="M26 51V29H48M432 29H454V51M454 549V571H432M48 571H26V549" fill="none" stroke="#94876e" opacity=".34" strokeWidth=".8" />
  </g>;
}

function glyphWeight(char:string):number {
  if(/[MW@%]/.test(char))return .9;
  if(/[A-Z0-9]/.test(char))return .67;
  if(/[ilI.,!' :;]/.test(char))return .3;
  return /[\x00-\x7f]/.test(char)?.54:1;
}
function titleLines(title:string):string[] {
  const words=Array.from(title.trim().replace(/\s+/g," "));
  if(!words.length)return ["書名待確認"];
  const sum=[0];for(const char of words)sum.push(sum[sum.length-1]+glyphWeight(char));
  const total=sum[sum.length-1];
  const boundary=(at:number)=>{
    if(at===0||at===words.length)return true;
    let before=at-1,after=at;
    while(before>0&&words[before]===" ")before--;
    while(after<words.length-1&&words[after]===" ")after++;
    return !/[（【《「『(\[]/.test(words[before])&&!/[，。！？、：；）】》」』:;,.!?)\]]/.test(words[after])&&
      !(/[A-Za-z0-9]/.test(words[at-1])&&/[A-Za-z0-9]/.test(words[at]));
  };
  // Balance line lengths, preserve English words, and keep punctuation attached.
  // A short final line otherwise makes a real book title look accidentally cut.
  for(let count=Math.max(1,Math.ceil(total/10.4));count<=Math.min(words.length,Math.ceil(total/10.4)+3);count++){
    const target=total/count;
    const memo=new Map<string,{cost:number;lines:string[]}|null>();
    const solve=(start:number,left:number):{cost:number;lines:string[]}|null=>{
      if(left===0)return start===words.length?{cost:0,lines:[]}:null;
      const key=start+":"+left;if(memo.has(key))return memo.get(key)!;
      let best:{cost:number;lines:string[]}|null=null;
      for(let end=start+1;end<=words.length;end++){
        const weight=sum[end]-sum[start];if(weight>11.1)break;
        if(!boundary(end)||(left===1&&end!==words.length)||(left>1&&end===words.length))continue;
        const line=words.slice(start,end).join("").trim();if(!line)continue;
        const next=solve(end,left-1);if(!next)continue;
        const cost=(weight-target)**2+(weight<3?12:0)-(/[：；，、]/.test(words[end-1])?1.7:0)+next.cost;
        if(!best||cost<best.cost)best={cost,lines:[line,...next.lines]};
      }
      memo.set(key,best);return best;
    };
    const solution=solve(0,count);if(solution)return solution.lines;
  }
  // An unusually long unbroken identifier still remains complete and wraps.
  const lines:string[]=[];let line="",weight=0;
  for(const char of words){const next=glyphWeight(char);if(weight+next>10.4&&line){lines.push(line);line="";weight=0;}line+=char;weight+=next;}
  if(line)lines.push(line);return lines;
}
export function bookTitleImprintTop(title:string):number {
  const lines=titleLines(title);
  return Math.max(70, 380-Math.max(0,lines.length-2)*42);
}

/** The same imprint is retained unchanged when the returned sheet is overprinted. */
export function BookTitleImprint({title,borrowedAt}:{title:string;borrowedAt:string}) {
  const lines=titleLines(title);
  const top=bookTitleImprintTop(title);
  const available=525-top-40;
  const widest=Math.max(...lines.map(line=>Array.from(line).reduce((total,char)=>total+glyphWeight(char),0)));
  const size=Math.min(37,available/Math.max(1,lines.length)/1.28,378/widest);
  const lineHeight=size*1.28;
  const textTop=top+36+(available-lines.length*lineHeight)/2+size;
  const validDate=Number.isFinite(Date.parse(borrowedAt));
  const borrowedDate=validDate?new Intl.DateTimeFormat("zh-TW",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(borrowedAt)):"日期待確認";
  return <g data-book-imprint="true" fill={ink}>
    <path d={`M43 ${top+11}V${top}H437V552H43V${top+11}`} fill="none" stroke={ink} strokeWidth="1.9" opacity=".88" />
    <path d={`M49 ${top+6}H431V546H49Z`} fill="none" stroke={ink} strokeWidth=".65" opacity=".45" />
    <text x="240" y={top+26} textAnchor="middle" fontFamily="'Noto Sans TC',sans-serif" fontSize="14" letterSpacing="3" opacity=".7">日南稻站 · 借書紀念</text>
    <text textAnchor="middle" fontFamily="'Noto Serif TC','Songti TC','PMingLiU',serif" fontSize={size} fontWeight="650" letterSpacing=".5" data-book-title="true">{lines.map((line,index)=><tspan key={index} x="240" y={textTop+index*lineHeight}>{line}</tspan>)}</text>
    <text x="240" y="535" textAnchor="middle" fontFamily="Georgia,'Noto Sans TC',serif" fontSize="18" letterSpacing="1">{borrowedDate} 借書</text>
  </g>;
}

export type PaperTitleArtworkProps={paper:number;title:string;borrowedAt:string;className?:string;style?:CSSProperties;pressed?:boolean;texture?:boolean;label?:string};
export function PaperTitleArtwork({paper,title,borrowedAt,className,style,pressed=true,texture=true,label}:PaperTitleArtworkProps) {
  const stock=validPaperStock(paper);
  return <svg xmlns="http://www.w3.org/2000/svg" width="480" height="600" viewBox="0 0 480 600" className={className} style={style} role="img" aria-label={label??(pressed?`${title}的借書紀念，${paperStocks[stock].name}`:`${paperStocks[stock].name}，還沒蓋上書名`)} data-paper-title-art="true" data-paper={stock} data-title-pressed={pressed}>
    <PaperStockLayer paper={stock} texture={texture} />
    {pressed&&<BookTitleImprint title={title} borrowedAt={borrowedAt} />}
  </svg>;
}
