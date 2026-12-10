"use client";

import { useId, type CSSProperties } from "react";
import type { InkId } from "./woodblock-art";
import { botanicalPlants, botanicalPalettes, botanicalRecipeCode, defaultBotanicalRecipe, isBotanicalRecipe, type BotanicalRecipe } from "./botanical-config";
import { PaperStockLayer, BookTitleImprint, bookTitleImprintTop } from "./paper-title-art";

export type BotanicalArtworkProps = {
  recipe: BotanicalRecipe;
  printed?: readonly InkId[];
  className?: string;
  style?: CSSProperties;
  label?: string;
  texture?: boolean;
  transparentPaper?: boolean;
  paper?: number;
  title?: string;
  borrowedAt?: string;
};

const paper = "#f6f0e4";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const layers: readonly InkId[] = ["ochre", "sage", "blue", "key"];
type Plate = "silhouette" | "wash" | "veins";

function Rice({ plate }: { plate: Plate }) {
  if (plate === "veins") return <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    <path d="M-5 0C-7-65 6-122 7-185S32-254 60-246C85-238 82-214 95-205M-7-3C-39-66-54-106-68-130M4-110C32-155 52-180 69-196M4-70C-1-117-7-165-14-198" strokeWidth="2" />
    <path d="M13-211C30-217 38-219 46-217M21-230C33-233 45-237 54-233M32-243C48-244 57-250 67-241M50-246C61-236 68-232 76-226M67-239C73-227 82-218 85-216" strokeWidth="1.1" />
    {Array.from({ length: 8 }, (_, i) => <g key={i} transform={`translate(${18 + i * 9} ${-215 - Math.sin(i / 7 * Math.PI) * 26}) rotate(${-25 + i * 8})`}><path d="M0 0C-6-6-5-13-1-15C5-11 6-4 0 0ZM5 4C6-5 11-9 15-7C17-1 12 5 5 4Z" strokeWidth=".75" /></g>)}
  </g>;
  if (plate === "wash") return <g fill="currentColor" opacity=".8">
    <path d="M-7-8C-29-50-45-88-52-119C-22-92-7-48-7-8ZM4-113C28-158 49-182 70-198C54-159 32-133 4-113Z" />
    {Array.from({ length: 8 }, (_, i) => <ellipse key={i} cx={24 + i * 9} cy={-223 - Math.sin(i / 7 * Math.PI) * 25} rx="3.6" ry="8" transform={`rotate(${i * 7},${24 + i * 9},${-223 - Math.sin(i / 7 * Math.PI) * 25})`} />)}
  </g>;
  return <g fill="currentColor">
    <path d="M-6-4C-36-46-62-93-68-132C-35-108-10-54-6-4ZM6-111C17-152 42-191 71-201C61-166 35-128 6-111ZM6-77C-7-126-15-176-13-205C5-180 16-129 6-77Z" opacity=".9" />
    {Array.from({ length: 8 }, (_, i) => <g key={i} transform={`translate(${18 + i * 9} ${-215 - Math.sin(i / 7 * Math.PI) * 26}) rotate(${-25 + i * 8})`}><path d="M0 0C-6-6-5-13-1-15C5-11 6-4 0 0ZM5 4C6-5 11-9 15-7C17-1 12 5 5 4Z" /></g>)}
  </g>;
}

const taroLeaf = "M0 65C-20 45-53 31-63 6C-79-29-52-73-23-82C-9-87-4-66 0-55C5-73 15-89 30-85C67-72 85-39 76-10C68 22 29 46 0 65Z";
function Taro({ plate }: { plate: Plate }) {
  const leaves = [[-32,-180,-21,1.03],[56,-125,31,.73]];
  return <g>{plate === "veins" && <path d="M-4 0C-19-66-32-142-45-214M-3-22C8-72 45-121 69-147" fill="none" stroke="currentColor" strokeWidth="2.4" />}
    {leaves.map(([x,y,r,s],i)=><g key={i} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      {plate === "silhouette" && <path d={taroLeaf} fill="currentColor" opacity={i ? .72 : .9} />}
      {plate === "wash" && <path d="M-2-35C17-16 25 16 0 63C29 45 65 23 75-11C57-15 33-26-2-35Z" fill="currentColor" opacity=".45" />}
      {plate === "veins" && <g fill="none" stroke="currentColor" strokeWidth=".9" strokeLinecap="round"><path d={taroLeaf} opacity=".56" /><path d="M0-35V60M0-35L-23-77M0-35L27-79M0-35L-61-12M0-35L71-12M0-35L-46 28M0-35L46 28M-2-4L-32-7M-1 19L-24 13M1 20L24 13M1-2L37-4" strokeWidth="1.3" /><path d="M-30-21L-43-43M-21 2L-45-1M22-20L43-48M24 1L51-2M-12 35L-24 27M13 35L27 25" opacity=".65" /></g>}
    </g>)}
  </g>;
}

function Silvergrass({ plate }: { plate: Plate }) {
  const heads = [[-33,-188,-12,.72],[17,-245,9,1],[64,-174,26,.65]];
  return <g>
    {plate === "silhouette" && <g fill="currentColor"><path d="M0 1C-21-79-30-127-25-166C-2-124 9-49 0 1ZM0-16C20-90 40-123 72-147C50-104 21-54 0-16ZM-1-3C-50-60-76-88-103-106C-59-99-26-63-1-3Z" opacity=".83" />{heads.map(([x,y,r,s],i)=><path key={i} d="M0 39C-28 16-22-29 0-62C21-30 27 12 0 39Z" transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} opacity=".36" />)}</g>}
    {plate === "wash" && heads.map(([x,y,r,s],i)=><g key={i} transform={`translate(${x+3} ${y+2}) rotate(${r}) scale(${s})`} fill="none" stroke="currentColor" strokeWidth="2.2" opacity=".7">{Array.from({length:15},(_,n)=><path key={n} d={`M0 ${34-n*6}Q${n%2?-19:19} ${10-n*5} ${n%2?-12:12} ${-12-n*3}`} />)}</g>)}
    {plate === "veins" && <g fill="none" stroke="currentColor" strokeLinecap="round"><path d="M-1 0C-12-74-26-130-33-182M0 0C10-105 19-176 17-241M0 0C21-65 48-112 64-172M-2-7L-86-96M2-22L64-137" strokeWidth="1.45" />{heads.map(([x,y,r,s],i)=><g key={i} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} opacity=".78">{Array.from({length:18},(_,n)=><path key={n} d={`M0 ${36-n*5}Q${n%2?-23:23} ${18-n*4} ${n%2?-10:10} ${-4-n*3.2}`} strokeWidth=".72" />)}<path d="M0 38V-63" strokeWidth="1.3" /></g>)}</g>}
  </g>;
}

const mulberryLeaf = "M0 62L-13 49L-20 53L-21 37L-37 40L-36 27L-53 22L-45 8L-59 0L-44-9L-49-25L-31-26L-30-48L-13-41L-2-74L10-44L29-54L30-30L49-27L43-10L58-1L44 11L49 26L34 29L30 43L16 39L13 56Z";
function Mulberry({ plate }: { plate: Plate }) {
  const leaves=[[-35,-162,-34,.91],[42,-217,28,.74],[59,-100,55,.62]];
  return <g>{plate === "veins" && <path d="M-2 0C-2-63 8-142 33-229M10-99L-35-160M7-79L57-99" fill="none" stroke="currentColor" strokeWidth="2.6" />}
    {leaves.map(([x,y,r,s],i)=><g key={i} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      {plate === "silhouette" && <path d={mulberryLeaf} fill="currentColor" opacity={.8-i*.08} />}
      {plate === "wash" && <path d="M0 56L0-67L12-40L29-49L30-28L47-24L42-9L55 0L42 10L47 24L33 27L29 40L14 37L12 53Z" fill="currentColor" opacity=".5" />}
      {plate === "veins" && <g fill="none" stroke="currentColor" strokeWidth="1.05" strokeLinecap="round"><path d={mulberryLeaf} opacity=".64" /><path d="M0 57L-2-67M0 19L-47-1M0 19L46 0M-1-14L-28-43M-1-12L27-46M-1 35L-30 28M1 35L29 29M-22 9L-36-8M21 10L35-9" /></g>}
    </g>)}
    {plate !== "veins" ? <g fill="currentColor" opacity={plate === "wash" ? .65 : .85}><circle cx="-40" cy="-91" r="12" /><circle cx="-21" cy="-76" r="10" /></g> : <g fill="none" stroke="currentColor" strokeWidth=".8"><path d="M9-115L-39-91M6-102L-21-76" />{[-40,-21].map((x,i)=><g key={i}><circle cx={x} cy={i?-76:-91} r={i?10:12} />{Array.from({length:9},(_,n)=><circle key={n} cx={x+Math.cos(n*2.4)*7} cy={(i?-76:-91)+Math.sin(n*2.4)*7} r="1" />)}</g>)}</g>}
  </g>;
}

function Flamegold({ plate }: { plate: Plate }) {
  return <g>
    {plate === "veins" && <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M0 0C-8-75 6-148 14-245M4-115C-35-135-55-167-73-190M7-145C44-168 58-191 70-216M9-176L-28-221M14-216L51-250M13-229L-3-265" /></g>}
    {[[-35,-148,-40],[-55,-174,-45],[32,-170,30],[51,-195,32],[-10,-203,-35],[25,-236,26]].map(([x,y,r],i)=><g key={i} transform={`translate(${x} ${y}) rotate(${r})`}>
      {plate === "silhouette" && <path d="M0 17C-21 4-21-17 0-39C18-21 18 2 0 17Z" fill="currentColor" opacity=".86" />}
      {plate === "wash" && <path d="M0 16V-37C16-20 18 2 0 16Z" fill="currentColor" opacity=".5" />}
      {plate === "veins" && <g fill="none" stroke="currentColor" strokeWidth=".85"><path d="M0 17C-21 4-21-17 0-39C18-21 18 2 0 17ZM0 16V-35M0-4L-11-14M0-14L-9-24M0-3L11-14M0-15L8-24" /></g>}
    </g>)}
    {[[34,-118,15],[64,-135,-10],[-21,-88,-17]].map(([x,y,r],i)=><g key={i} transform={`translate(${x} ${y}) rotate(${r})`}>
      {plate === "silhouette" && <path d="M0-22C-16-13-22-4-18 9L0 25L19 8C22-6 14-15 0-22Z" fill="currentColor" opacity=".68" />}
      {plate === "wash" && <path d="M0-22L0 25L19 8C22-6 14-15 0-22Z" fill="currentColor" opacity=".8" />}
      {plate === "veins" && <g fill="none" stroke="currentColor" strokeWidth=".85"><path d="M0-22C-16-13-22-4-18 9L0 25L19 8C22-6 14-15 0-22ZM0-22V25M0-22C-7-10-6 5 0 25M0-22C8-9 7 7 0 25M0-22L-7-37" /></g>}
    </g>)}
  </g>;
}

function Casuarina({ plate }: { plate: Plate }) {
  const branches=[[-4,-40,-77,-163],[-2,-80,64,-216],[3,-125,-37,-263],[6,-180,34,-282]];
  return <g>
    {plate === "silhouette" && <g fill="none" stroke="currentColor" strokeWidth="4.5" opacity=".4" strokeLinecap="round">{branches.map(([x,y,ex,ey],i)=><path key={i} d={`M${x} ${y}Q${ex*.8} ${y-65} ${ex} ${ey}`} />)}</g>}
    {branches.map(([x,y,ex,ey],i)=><g key={i} fill="none" stroke="currentColor" strokeLinecap="round" opacity={plate === "wash" ? .64 : 1}>
      {plate === "veins" && <path d={`M${x} ${y}Q${ex*.8} ${y-65} ${ex} ${ey}`} strokeWidth="1.8" />}
      {Array.from({length:7},(_,n)=>{const t=(n+1)/9; const bx=x+(ex-x)*t,by=y+(ey-y)*t; return <g key={n} transform={`translate(${bx} ${by})`}><path d={`M0 0Q${-18-i*2} -19 ${-26-i*3} ${-48-n*2}M0 0Q${18+i*2} -15 ${25+i*3} ${-43-n*2}`} strokeWidth={plate === "veins" ? .85 : 2.1} />{plate === "veins" && <path d="M-11-16L-8-18M-18-32L-15-34M10-14L13-12M18-28L21-25" strokeWidth=".7" />}</g>;})}
    </g>)}
    {plate === "veins" && <path d="M0 0L6-179M-1-67L29-74M-2-86L-25-99" fill="none" stroke="currentColor" strokeWidth="2.1" />}
    {[[29,-66,-15],[-27,-92,20]].map(([x,y,r],i)=><g key={i} transform={`translate(${x} ${y}) rotate(${r})`}>
      {plate !== "veins" ? <ellipse rx="11" ry="16" fill="currentColor" opacity={plate === "wash" ? .4 : .9} /> : <g fill="none" stroke="currentColor" strokeWidth=".85"><ellipse rx="11" ry="16" />{Array.from({length:5},(_,n)=><path key={n} d={`M-8 ${-10+n*5}q4-5 8 0q4-5 8 0`} />)}<path d="M0-14V14" /></g>}
    </g>)}
  </g>;
}

function Plant({ plant, plate }: { plant: number; plate: Plate }) {
  const Component = [Rice,Taro,Silvergrass,Mulberry,Flamegold,Casuarina][plant] ?? Rice;
  return <Component plate={plate} />;
}

/** Each recipe uses a fixed, intentional composition; no random browser state. */
const placements: readonly (readonly [number,number,number,number,number])[][] = [
  [[241,472,-10,1.23,1]],
  [[152,482,-18,.93,1],[294,478,14,1.15,1],[237,508,3,.69,1]],
  [[161,430,-41,.83,1],[323,430,41,.83,-1],[244,484,4,.56,1]],
  [[160,477,-16,1.04,1],[321,477,16,1.04,-1]],
  [[128,296,-21,.55,1],[333,320,21,.55,-1],[163,505,12,.56,-1],[348,510,-16,.53,1]],
  [[298,473,18,.84,1]],
];

function Pattern({ variant, color, opacity = .35 }: { variant:number; color:string; opacity?:number }) {
  // Original landscape interpretations, not a map or an actual historical view.
  return <g fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" opacity={opacity} data-scenery={variant}>
    {variant === 0 && <>
      <path d="M38 251C138 225 279 243 442 225M38 280C166 252 296 279 442 258M37 322C191 279 315 326 444 294M39 378C172 332 314 390 442 342M38 447C188 389 308 451 441 410" />
      <path d="M190 245C161 295 121 359 57 463M230 245C230 312 246 393 278 478M278 239C329 304 371 365 431 434" />
      <path d="M39 323C191 280 315 327 444 295V342C315 390 172 332 39 378Z" fill={color} fillOpacity=".15" stroke="none" />
      <path d="M71 249V215M60 234l11-19 11 19M89 245V212M80 224l9-12 9 12" opacity=".6" />
    </>}
    {variant === 1 && <>
      <path d="M38 240C130 228 213 248 316 223C401 201 425 240 362 268C288 299 113 306 118 351C122 391 370 390 440 451M39 246C170 253 235 268 321 243C364 231 377 248 327 264C241 293 51 302 64 365C77 424 323 413 442 491" />
      <path d="M316 223C401 201 425 240 362 268C288 299 113 306 118 351C122 391 370 390 440 451V491C323 413 77 424 64 365C51 302 241 293 327 264C377 248 364 231 321 243Z" fill={color} fillOpacity=".17" stroke="none" />
      <path d="M117 334h41M95 349h31M183 389h55M299 410h42M331 256h26" opacity=".65" />
      <path d="M396 361l-2-46m2 46 16-33m-16 33-17-26M77 275l-5-33m5 33 10-25" />
    </>}
    {variant === 2 && <>
      <path d="M38 252H442M39 284C91 269 129 299 181 283S280 300 335 283S406 294 442 283M38 326C102 301 139 344 205 322S299 345 362 325S415 333 443 329M38 378C111 349 154 391 217 372S312 392 376 373S423 383 443 378M40 436C105 416 145 454 209 433S315 454 379 435S420 443 442 442" />
      <path d="M39 285C91 269 129 299 181 283S280 300 335 283S406 294 442 283V326C406 329 396 314 362 325S267 301 205 322S102 301 38 326Z" fill={color} fillOpacity=".1" stroke="none" />
      <path d="M69 175C117 159 159 181 206 167M279 194C327 173 373 199 418 182M298 139q10-10 20 0q10-10 20 0" opacity=".7" />
    </>}
    {variant === 3 && <>
      <path d="M38 260C165 235 310 252 442 229M194 497L264 252M268 497L279 252M206 497L268 252M256 497L276 252" strokeWidth="2.5" />
      {[0,1,2,3,4,5,6,7].map(i=><path key={i} d={`M${255-i*9} ${270+i*i*4.1}L${285-i*1.3} ${270+i*i*4.1}`} strokeWidth={1+i*.28} />)}
      <path d="M72 424V237M59 243H88M391 400V221M379 226H402M72 243Q220 275 391 226" opacity=".65" />
      <path d="M208 496L267 254L276 254L256 496Z" fill={color} fillOpacity=".1" stroke="none" />
    </>}
    {variant === 4 && <>
      <path d="M34 271L111 190L153 230L235 150L319 230L362 185L448 267M34 335L122 246L192 289L288 206L366 275L447 251M34 409L117 344L206 369L309 290L392 337L447 307M35 464C153 408 284 459 444 407" />
      <path d="M34 271L111 190L153 230L235 150L319 230L362 185L448 267V307L392 337L309 290L206 369L117 344L34 409Z" fill={color} fillOpacity=".12" stroke="none" />
      <path d="M211 172l24-22 25 24M93 209l18-19 14 13M345 204l17-19 17 16" opacity=".55" />
    </>}
    {variant === 5 && <>
      <path d="M35 378C156 351 295 385 445 352M35 434C150 402 301 446 445 406M40 480C183 439 286 489 439 458" />
      {[[58,301,57,39],[157,274,69,51],[278,298,60,39],[364,263,55,46]].map(([x,y,w,h],i)=><g key={i}><path d={`M${x} ${y}L${x+w/2} ${y-24}L${x+w} ${y}V${y+h}H${x}ZM${x-5} ${y}L${x+w/2} ${y-28}L${x+w+5} ${y}M${x+w/2-5} ${y+h}V${y+h-21}H${x+w/2+7}V${y+h}`} /><rect x={x+9} y={y+7} width="10" height="10" fill={color} fillOpacity=".16" /></g>)}
      <path d="M135 335V276M135 288C114 292 119 259 134 255C151 259 158 290 135 288M345 349V307M345 316C328 318 333 295 345 292C358 295 363 317 345 316" />
    </>}
  </g>;
}

export function BotanicalArtwork({ recipe: input, printed, className, style, label, texture = true, transparentPaper = false, paper: stock, title, borrowedAt }: BotanicalArtworkProps) {
  const recipe = isBotanicalRecipe(input) ? input : defaultBotanicalRecipe;
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const palette = botanicalPalettes[recipe.palette].colors;
  const visible = new Set(printed ?? layers);
  const complete = layers.every(layer => visible.has(layer));
  const geometry = placements[recipe.layout];
  const hasBook = typeof title === "string";
  const sceneScale = hasBook ? Math.max(.15, Math.min(.72,(bookTitleImprintTop(title)-55)/483)) : 1;
  const sceneTransform = hasBook ? `translate(${240*(1-sceneScale)} ${35-40*sceneScale}) scale(${sceneScale})` : undefined;
  return <svg xmlns="http://www.w3.org/2000/svg" width="480" height="600" viewBox="0 0 480 600" className={className} style={style} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-botanical-recipe={botanicalRecipeCode(recipe)} data-printed-count={visible.size} data-print-finished={complete}>
    <defs>
      <clipPath id={`plant-clip-${id}`}><rect x="33" y="40" width="414" height="483" rx="2" /></clipPath>
    </defs>
    {!transparentPaper && (stock!==undefined || hasBook ? <PaperStockLayer paper={stock??0} texture={texture} /> : <><path d="M2 3L110 2L195 4L278 1L361 3L478 1L477 104L479 182L477 278L479 397L477 488L479 598L380 597L285 599L188 597L89 599L1 597L3 490L1 390L3 283L1 181Z" fill={paper} />{texture && <image href={`${basePath}/library/art/botanical-paper-v1.webp`} x="0" y="0" width="480" height="600" preserveAspectRatio="xMidYMid slice" opacity=".45" style={{mixBlendMode:"multiply"}} pointerEvents="none" />}<path d="M27 54V32H49M431 32H453V54M453 504V526H431M49 526H27V504" fill="none" stroke="#a69c88" opacity=".46" strokeWidth=".8" /></>)}
    <g transform={sceneTransform}><g clipPath={`url(#plant-clip-${id})`} style={{isolation:"isolate"}}>
      {layers.map((layer,index)=><g key={layer} data-ink={layer} data-printed={visible.has(layer)} opacity={visible.has(layer) ? 1 : 0} style={{mixBlendMode:"multiply"}}>
        {layer === "ochre" ? <>
          <path d="M69 112C157 63 333 67 407 154C455 211 438 363 380 430C315 505 165 490 89 418C25 357 21 189 69 112Z" fill={palette[0]} opacity=".12" />
          <path d="M60 331C178 295 300 350 432 306V483C286 513 156 492 49 452Z" fill={palette[0]} opacity=".14" />
          <circle cx={recipe.layout === 5 ? 153 : 334} cy={recipe.layout === 4 ? 260 : 158} r={recipe.layout === 5 ? 55 : 41} fill={palette[0]} opacity=".7" />
          <Pattern variant={recipe.pattern} color={palette[0]} opacity={.4} />
        </> : <g color={palette[index]}>{geometry.map(([x,y,r,s,mirror],i)=><g key={i} transform={`translate(${x+(layer === "blue" ? 1.5 : 0)} ${y+(layer === "blue" ? -.7 : 0)}) rotate(${r}) scale(${s*mirror} ${s})`}><Plant plant={recipe.plant} plate={layer === "sage" ? "silhouette" : layer === "blue" ? "wash" : "veins"} /></g>)}</g>}
        {layer === "blue" && <Pattern variant={recipe.pattern} color={palette[2]} opacity={.18} />}
        {layer === "key" && <><path d="M55 512H425" stroke={palette[3]} opacity=".28" strokeWidth=".7" /><g transform="translate(401 454) rotate(2)" fill={palette[3]} opacity=".74"><rect width="22" height="38" rx="1.5" fill="none" stroke={palette[3]} strokeWidth=".9" /><text x="11" y="15" textAnchor="middle" fontFamily="serif" fontSize="11">日</text><text x="11" y="30" textAnchor="middle" fontFamily="serif" fontSize="11">南</text></g></>}
      </g>)}
      {texture && visible.size>0 && <g fill={paper} opacity=".34" pointerEvents="none">{Array.from({length:160},(_,i)=><ellipse key={i} cx={40+i*83%396} cy={48+i*137%462} rx={.4+i%3*.28} ry={.35+i%4*.2} />)}</g>}
    </g></g>
    {!transparentPaper && hasBook && <BookTitleImprint title={title} borrowedAt={borrowedAt??""} />}
    {!transparentPaper && !hasBook && <>
      {texture && <g stroke="#a99b82" strokeWidth=".45" opacity=".14" pointerEvents="none">{Array.from({length:100},(_,i)=>{const x=16+i*73%447,y=18+i*127%561;return <path key={i} d={`M${x} ${y}q${2+i%4} -1 ${3+i%5} ${i%2}`} />;})}</g>}
      <g fill={palette[3]} opacity={complete ? 1 : .45}><text x="39" y="550" fontFamily="'Noto Serif TC','Songti TC',serif" fontSize="19" letterSpacing="3">{botanicalPlants[recipe.plant].name}</text><text x="440" y="549" textAnchor="end" fontFamily="Georgia,serif" fontSize="10" letterSpacing="1">RINAN · {botanicalRecipeCode(recipe)}</text><text x="40" y="574" fontFamily="sans-serif" fontSize="10.5" letterSpacing="2" opacity=".7">{botanicalPlants[recipe.plant].note}</text><path d="M349 572H440" stroke={palette[3]} strokeWidth=".7" opacity=".3" /></g>
    </>}
  </svg>;
}
