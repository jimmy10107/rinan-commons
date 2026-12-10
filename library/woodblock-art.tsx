"use client";

import { useId, type CSSProperties } from "react";
import type { StampDesign } from "./stamp-art";

export type InkId = "ochre" | "sage" | "blue" | "key";

export const printInks: { id: InkId; name: string; color: string; caption: string }[] = [
  { id: "ochre", name: "稻穗金", color: "#dca24a", caption: "把陽光，留在紙上。" },
  { id: "sage", name: "田野綠", color: "#7e9773", caption: "讓田野慢慢長出來。" },
  { id: "blue", name: "溪水藍", color: "#498399", caption: "添一點水，也添一點風。" },
  { id: "key", name: "深靛墨", color: "#243d4b", caption: "讓風景，有了清楚的輪廓。" },
];

export const printDesigns: { id: StampDesign; name: string; subtitle: string; edition: string }[] = [
  { id: "rice", name: "稻浪與風", subtitle: "一頁書，一片金色的田。", edition: "01" },
  { id: "river", name: "溪水慢慢", subtitle: "讓故事沿著水，走遠一點。", edition: "02" },
  { id: "rail", name: "往返之間", subtitle: "下一站，也許就在書裡。", edition: "03" },
];

export type WoodblockArtworkProps = {
  design: StampDesign;
  /** Omit to show the finished print. An empty list is unprinted paper. */
  printed?: readonly InkId[];
  className?: string;
  style?: CSSProperties;
  label?: string;
  texture?: boolean;
  /** An ink-only plate for registration previews and reveal animations. */
  transparentPaper?: boolean;
};

const ink = Object.fromEntries(printInks.map(value => [value.id, value.color])) as Record<InkId, string>;
const paper = "#f8f1e2";

function CarvedLines({ paths, color = paper, width = 1.2, opacity = .68 }: { paths: string[]; color?: string; width?: number; opacity?: number }) {
  return <g fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" opacity={opacity}>
    {paths.map((d, i) => <path key={i} d={d} />)}
  </g>;
}

// Hand-drawn, original compositions. These are poetic field / river / railway
// landscapes rather than a reconstruction of a particular historic building.
// Every shape belongs to one physical-looking colour plate. Registration and
// progressive printing therefore expose the same art that is later collected.
function RiceGrains({ outlines = false }: { outlines?: boolean }) {
  const heads = [
    [69, 515, -18, .88], [104, 520, 4, 1.13], [142, 536, 17, .92],
    [362, 536, -12, .98], [400, 528, 11, 1.17], [433, 536, 22, .88],
  ];
  return <g>{heads.map(([x, y, rotation, scale], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${rotation}) scale(${scale})`}>
    {outlines ? <>
      <path d="M0 13C-2-33 6-66 18-98C24-114 31-121 40-123" fill="none" stroke={ink.key} strokeWidth="1.55" />
      <path d="M1-7C-13-20-24-43-28-70C-7-54 1-32 1-7ZM8-48C21-72 31-84 49-94C40-70 25-54 8-48Z" fill={ink.key} opacity=".82" />
      <path d="M1-9L-23-60M9-49L43-87" fill="none" stroke={paper} strokeWidth=".9" />
      <path d="M18-96C21-107 33-117 42-121M22-101L27-112M27-107L34-118" fill="none" stroke={ink.key} strokeWidth="1.15" />
    </> : null}
    {Array.from({ length: 8 }, (_, n) => {
      const gx = 15 + n * 3.1;
      const gy = -86 - n * 4.5 + Math.max(0, n - 4) * 1.3;
      return <g key={n} fill={outlines ? "none" : ink.ochre} stroke={outlines ? ink.key : "none"} strokeWidth=".8">
        <path d={`M${gx} ${gy}q-7 -8 -4 -13q8 1 8 10q-1 4 -4 3Z`} />
        <path d={`M${gx + 4} ${gy - 2}q8 -7 12 -4q-1 8 -9 8q-4 -1 -3 -4Z`} />
      </g>;
    })}
  </g>)}</g>;
}

function RicePlate({ plate }: { plate: InkId }) {
  if (plate === "ochre") return <>
    <path d="M30 30H450V286C363 273 296 264 207 274C140 281 77 278 30 268Z" fill={ink.ochre} opacity=".13" />
    <circle cx="309" cy="139" r="57" fill={ink.ochre} />
    <path d="M30 331C102 308 164 302 241 314C320 328 381 359 450 358V530H30Z" fill={ink.ochre} opacity=".78" />
    <path d="M30 417C145 384 242 385 450 440V491C294 433 152 424 30 463Z" fill={ink.ochre} />
    <CarvedLines paths={[
      "M270 104H327", "M258 113H337", "M255 121H344", "M257 153H359", "M266 163H355", "M275 173H349",
      "M44 383C164 349 285 378 441 415", "M40 390C175 358 291 387 445 425", "M36 399C174 369 293 397 448 436",
    ]} opacity={.2} />
    <RiceGrains />
  </>;
  if (plate === "sage") return <>
    <path d="M30 270C90 258 135 274 192 254C224 242 259 236 296 247C356 263 400 247 450 254V320C356 305 260 283 186 301C130 314 76 318 30 325Z" fill={ink.sage} opacity=".72" />
    <path d="M30 323C131 307 222 314 450 371V402C283 355 166 343 30 366Z" fill={ink.sage} />
    <path d="M30 468C162 421 302 456 450 501V530H30Z" fill={ink.sage} opacity=".94" />
    <path d="M240 294C197 315 170 335 135 359C96 387 61 413 30 447V472C80 415 137 380 187 348C217 327 247 311 280 300Z" fill={ink.sage} opacity=".92" />
    <CarvedLines paths={[
      "M34 339C157 321 275 338 447 383", "M31 350C161 331 275 350 445 393",
      "M36 485C154 446 304 476 443 517", "M39 496C149 458 289 485 421 526",
      "M40 508C147 471 246 487 359 528", "M49 520C133 491 210 493 307 529",
      "M217 313C178 337 130 368 91 401", "M205 314C161 342 119 371 78 408",
    ]} width={1.2} />
    <g fill={ink.sage}>{[58, 79, 108, 135, 160, 197, 228, 252, 352, 377, 410, 435].map((x, i) => <path key={x} d={`M${x - 8} ${275 - i % 3 * 4}q-3 -10 3 -13q-1 -10 6 -11q7 1 6 9q8 3 7 13l-2 5Z`} />)}</g>
  </>;
  if (plate === "blue") return <>
    <path d="M30 237C73 226 99 210 143 213C181 216 198 236 239 228C275 219 287 203 326 215C378 231 402 219 450 209V274C389 273 345 267 300 274C220 286 144 273 30 287Z" fill={ink.blue} opacity=".46" />
    <path d="M30 288C122 276 216 287 287 303C216 330 204 350 237 368C282 392 352 408 450 439V464C370 436 288 414 228 392C170 370 165 346 204 323C221 313 230 311 240 307C154 294 89 296 30 305Z" fill={ink.blue} opacity=".9" />
    <CarvedLines paths={[
      "M52 288C127 282 203 291 254 300", "M199 341C184 357 204 373 247 388", "M225 368C273 394 339 408 421 435",
      "M248 386C293 403 351 420 438 447", "M324 418L371 434", "M382 438L432 455",
    ]} width={1.9} opacity={.78} />
    <CarvedLines paths={["M48 154C89 148 112 149 149 152", "M59 163C100 158 133 160 163 165", "M337 93C368 86 393 87 429 92", "M370 104L430 104"]} color={ink.blue} width={.9} opacity={.38} />
  </>;
  return <>
    <path d="M30 285C116 271 219 280 285 299C216 326 198 351 239 373C292 401 375 417 450 446" fill="none" stroke={ink.key} strokeWidth="1.4" />
    <path d="M30 323C152 303 254 324 450 374M30 367C156 344 284 358 450 406M30 468C155 424 293 452 450 501" fill="none" stroke={ink.key} strokeWidth="1.15" opacity=".8" />
    <CarvedLines paths={[
      "M60 330L72 341", "M92 325L106 338", "M127 324L141 339", "M165 327L177 344", "M202 332L211 350", "M244 339L252 358", "M286 349L290 367", "M324 358L328 378", "M361 367L363 387", "M403 379L405 396",
      "M165 473L178 488", "M195 475L209 493", "M231 480L243 497", "M267 487L281 505", "M309 498L320 514", "M344 508L354 523",
    ]} color={ink.key} width={.95} opacity={.54} />
    <g fill="none" stroke={ink.key} strokeWidth="1.5"><path d="M79 270L79 278M108 268L108 277M161 266L161 274M374 266L374 273M410 265L410 273" /><path d="M105 197q8 -6 16 1q8 -8 16 -4M142 184q6 -4 12 2q5 -7 13 -5" /></g>
    <RiceGrains outlines />
  </>;
}

function RiverPlate({ plate }: { plate: InkId }) {
  if (plate === "ochre") return <>
    <path d="M30 30H450V260C341 251 244 268 30 279Z" fill={ink.ochre} opacity=".11" />
    <circle cx="135" cy="139" r="55" fill={ink.ochre} />
    <path d="M30 288C100 271 189 267 279 280C202 309 155 333 143 370C129 412 189 453 208 530H30Z" fill={ink.ochre} opacity=".69" />
    <path d="M337 329C382 331 416 350 450 380V452C414 417 363 398 297 397Z" fill={ink.ochre} opacity=".86" />
    <CarvedLines paths={["M88 112H164", "M83 121H176", "M83 155H181", "M92 167H173", "M104 179H161"]} opacity={.2} />
    <g fill={ink.ochre} transform="translate(71 457)">{[[-9,-45,-18], [17,-63,14], [42,-35,21], [57,-70,10]].map(([x,y,r],i)=><path key={i} transform={`translate(${x} ${y}) rotate(${r})`} d="M0 0C-9-15-9-34-2-43C9-32 12-15 0 0Z" />)}</g>
  </>;
  if (plate === "sage") return <>
    <path d="M30 234L72 219L98 222L137 205L171 211L208 191L257 218L287 213L331 234L379 219L411 228L450 215V302H30Z" fill={ink.sage} opacity=".63" />
    <path d="M30 300C113 281 184 278 267 287C188 318 131 345 126 382C121 422 162 466 175 530H30Z" fill={ink.sage} />
    <path d="M450 286C397 280 361 287 322 308C293 323 272 340 273 358C281 381 343 384 390 406C415 416 435 429 450 440Z" fill={ink.sage} />
    <CarvedLines paths={[
      "M41 319C98 307 147 303 207 305", "M38 330C94 316 128 315 172 313", "M36 345C82 331 115 327 141 326",
      "M317 331C348 311 391 301 443 304", "M303 341C340 322 392 313 447 318", "M302 352C341 334 395 330 448 333",
      "M38 469C72 471 106 482 134 506", "M37 483C76 487 108 505 128 527", "M36 497C69 500 94 512 110 529",
    ]} width={1.4} />
  </>;
  if (plate === "blue") return <>
    <path d="M30 247C83 242 106 249 152 236C209 220 235 234 267 244C306 255 341 245 367 242C400 237 425 239 450 243V285C374 269 336 276 293 291C223 315 185 337 181 365C176 399 224 427 266 454C302 478 326 502 343 530H175C162 466 118 423 126 381C133 343 192 314 267 287C187 278 111 281 30 300Z" fill={ink.blue} />
    <path d="M337 329C302 348 320 365 362 376C407 388 436 409 450 422V471C426 445 392 427 349 413C294 393 266 376 273 357C277 343 291 329 322 308Z" fill={ink.blue} opacity=".76" />
    <CarvedLines paths={[
      "M234 306C189 330 158 350 159 377C160 410 205 442 224 458", "M206 327C181 342 169 356 170 373",
      "M215 433C242 451 275 474 294 500", "M227 456C246 472 261 487 270 506", "M186 420L199 433",
      "M191 451C209 473 227 499 235 520", "M325 335C303 353 329 369 368 381", "M351 390C393 403 423 420 443 439",
      "M39 259C129 267 163 246 203 247", "M213 251C242 254 258 264 285 264", "M319 262C354 250 396 248 435 253",
    ]} width={1.6} opacity={.8} />
    <CarvedLines paths={["M274 129C311 123 344 124 377 130", "M302 141C345 136 384 138 420 144", "M46 171L82 171"]} color={ink.blue} width={1.1} opacity={.42} />
  </>;
  return <>
    <path d="M30 300C109 281 187 278 267 287C194 314 133 342 126 381C118 423 162 466 175 530M450 286C394 279 353 291 322 308C293 324 271 343 273 358C280 382 343 385 390 406C416 418 435 430 450 440" fill="none" stroke={ink.key} strokeWidth="1.4" />
    <path d="M30 455C69 434 92 437 125 453L144 490C104 468 69 464 30 485Z" fill={ink.key} opacity=".9" />
    <CarvedLines paths={["M36 468C63 453 90 456 122 471", "M40 475C69 461 94 468 131 482"]} width={1.1} />
    <g stroke={ink.key} strokeWidth="1.5" fill="none"><path d="M71 497C66 467 63 438 62 416M79 497C85 452 91 423 91 397M98 505C104 466 110 439 113 421M111 508C121 462 127 428 128 395" /><path d="M64 452Q44 436 37 419Q56 425 66 444M86 449Q104 427 110 408M113 465Q139 445 147 427M118 470Q102 441 99 431" /></g>
    <g fill={ink.key}>{[349, 368, 384, 407, 425].map((x,i)=><path key={x} d={`M${x-7} ${312-i%3*6}q-2 -9 3 -11q-3 -9 4 -12q8 2 7 11q7 5 3 12Z`} />)}</g>
    <CarvedLines color={ink.key} width={1} opacity={.65} paths={["M306 370L324 377", "M359 400L380 408", "M42 349L71 344", "M48 359L88 349", "M61 376L101 362", "M335 285L357 282"]} />
    <g fill="none" stroke={ink.key} strokeWidth="1.6"><path d="M254 180q8 -7 16 0q7 -8 16 -4M290 164q7 -4 12 1q6 -6 12 -3" /></g>
  </>;
}

function RailPlate({ plate }: { plate: InkId }) {
  if (plate === "ochre") return <>
    <path d="M30 30H450V284H30Z" fill={ink.ochre} opacity=".13" />
    <circle cx="280" cy="140" r="58" fill={ink.ochre} />
    <path d="M30 298C103 280 176 280 252 294L170 395L30 437Z" fill={ink.ochre} opacity=".91" />
    <path d="M302 282C319 314 342 353 378 388L450 419V463C381 433 322 382 293 287Z" fill={ink.ochre} opacity=".7" />
    <path d="M277 281C281 351 259 426 215 530H319C322 430 309 354 290 281Z" fill={ink.ochre} opacity=".55" />
    <CarvedLines paths={["M233 110H309", "M228 121H324", "M226 154H330", "M237 169H323", "M247 181H313"]} opacity={.2} />
  </>;
  if (plate === "sage") return <>
    <path d="M30 264C76 246 123 253 166 238C195 227 221 234 250 246C277 258 313 246 338 245C382 243 418 252 450 249V305H30Z" fill={ink.sage} opacity=".64" />
    <path d="M30 328C109 304 189 308 240 314L219 345C148 338 83 354 30 381Z" fill={ink.sage} />
    <path d="M30 440C105 400 177 379 232 382L197 430C144 448 80 472 30 511Z" fill={ink.sage} />
    <path d="M318 315L450 328V366C400 356 365 340 318 315ZM340 367C386 393 425 399 450 402V431C404 414 376 398 340 367Z" fill={ink.sage} />
    <path d="M335 431C380 455 417 469 450 476V530H324Z" fill={ink.sage} opacity=".87" />
    <CarvedLines paths={[
      "M40 346C92 328 149 322 220 327", "M36 356C104 334 161 333 213 337", "M41 452C104 418 153 406 206 400",
      "M37 466C92 433 145 416 195 414", "M35 481C93 447 135 433 181 426", "M350 451C380 467 408 477 441 483",
      "M349 466C385 484 410 492 440 497", "M346 483C382 500 409 510 443 514",
    ]} width={1.15} />
  </>;
  if (plate === "blue") return <>
    <path d="M30 232L68 222L106 230L143 211L174 218L205 202L235 213L258 207L289 226L324 219L349 229L386 220L420 228L450 216V271C382 260 331 272 280 274C194 266 134 281 30 285Z" fill={ink.blue} opacity=".6" />
    <path d="M30 393C102 361 170 351 226 355L211 377C153 378 88 397 30 426Z" fill={ink.blue} opacity=".87" />
    <path d="M30 518C98 465 159 443 201 434L165 530H30Z" fill={ink.blue} opacity=".72" />
    <path d="M303 293C321 319 337 343 360 359L450 384V399C401 390 362 375 337 356C321 343 309 323 299 304Z" fill={ink.blue} opacity=".78" />
    <CarvedLines paths={[
      "M45 402C112 372 169 365 216 365", "M36 414C105 384 153 373 210 373", "M49 517C99 478 141 461 177 453", "M76 516C110 490 140 474 168 464",
      "M335 344C362 370 398 379 440 390", "M330 344L345 357",
    ]} width={1.5} />
    <CarvedLines paths={["M54 126C103 118 134 121 179 126", "M67 139C115 132 149 135 190 140", "M355 171L414 171", "M373 182L432 182"]} color={ink.blue} width={1} opacity={.42} />
  </>;
  return <>
    <path d="M276 280C276 353 245 439 208 530L217 530C256 439 282 353 280 280ZM287 280C308 351 323 440 318 530H327C330 440 313 351 291 280Z" fill={ink.key} />
    <g fill={ink.key}>{[
      [274,291,22,2], [274,305,28,3], [271,321,34,3], [267,341,43,4], [261,363,54,5],
      [254,390,65,6], [246,419,79,8], [235,452,95,9], [222,489,113,11], [209,525,129,13],
    ].map(([x,y,w,h],i)=><path key={i} d={`M${x} ${y}l${w} -2l1 ${h}l${-w-3} 3Z`} />)}</g>
    <CarvedLines color={paper} width={1.1} paths={["M278 286C277 351 250 431 212 529", "M289 286C308 351 324 439 323 528"]} />
    <g fill={ink.key}>
      <path d="M83 286L91 286L101 459L91 459ZM77 301L111 299L112 304L77 306ZM80 315L110 313L111 318L81 320Z" />
      <path d="M178 264L183 264L188 352H181ZM170 275L194 274V278L170 279ZM173 285L193 284V288L174 289Z" />
      <path d="M235 258H238L241 311H237ZM231 264H244V267H231Z" />
    </g>
    <g fill="none" stroke={ink.key} strokeWidth=".8"><path d="M96 300C132 297 152 281 182 275C207 278 220 272 237 265L269 265M95 315C134 310 156 291 183 285C209 286 222 277 238 272" /></g>
    <path d="M30 328C106 305 180 306 241 314M30 440C104 399 169 380 233 382M318 315C361 338 406 353 450 366" fill="none" stroke={ink.key} strokeWidth="1.1" />
    <g fill={ink.key} opacity=".9"><path d="M36 280C32 267 38 257 49 253C48 240 60 235 69 240C80 229 92 239 93 249C107 252 108 267 101 277Z" /><path d="M61 265L59 307H64L67 263Z" /><path d="M407 274Q401 258 411 253Q410 240 420 237Q432 241 431 251Q445 256 442 274Z" /><path d="M420 265L419 294H423L425 265Z" /></g>
    <CarvedLines width={1} paths={["M39 266Q53 256 65 257", "M70 250Q80 247 87 254", "M410 264Q419 257 431 262"]} opacity={.67} />
    <path d="M339 127q8 -7 16 0q9 -7 17 -3" fill="none" stroke={ink.key} strokeWidth="1.5" />
  </>;
}

function Plate({ design, plate }: { design: StampDesign; plate: InkId }) {
  return design === "river" ? <RiverPlate plate={plate} /> : design === "rail" ? <RailPlate plate={plate} /> : <RicePlate plate={plate} />;
}

function PrintSeal() {
  return <g transform="translate(408 462) rotate(2)">
    <path d="M0 0L20 1L20 43L1 42Z" fill="#aa543f" opacity=".88" />
    <path d="M3 4H17V38H4Z" fill="none" stroke={paper} strokeWidth=".7" opacity=".7" />
    <g fill={paper} fontFamily="serif" textAnchor="middle" fontSize="12"><text x="10" y="17">日</text><text x="10" y="31">南</text></g>
  </g>;
}

export function WoodblockArtwork({ design, printed, className, style, label, texture = true, transparentPaper = false }: WoodblockArtworkProps) {
  const uniqueId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const clipId = `woodcut-${uniqueId}`;
  const grainId = `grain-${uniqueId}`;
  const edgeId = `edge-${uniqueId}`;
  const designInfo = printDesigns.find(item => item.id === design) ?? printDesigns[0];
  const visible = new Set(printed ?? printInks.map(item => item.id));
  const isFinished = printInks.every(item => visible.has(item.id));
  const hasInk = visible.size > 0;

  return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 600" width="480" height="600" className={className} style={style} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-design={design} data-printed-count={visible.size} data-print-finished={isFinished ? "true" : "false"}>
    <defs>
      <clipPath id={clipId}><path d="M30 30H450V530H30Z" /></clipPath>
      {texture && <filter id={grainId} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency=".62" numOctaves="3" seed="17" stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>}
      {texture && <filter id={edgeId} x="-1%" y="-1%" width="102%" height="102%">
        <feTurbulence type="fractalNoise" baseFrequency=".052" numOctaves="2" seed="11" result="edge-noise" />
        <feDisplacementMap in="SourceGraphic" in2="edge-noise" scale=".7" xChannelSelector="R" yChannelSelector="G" />
      </filter>}
    </defs>
    {!transparentPaper && <>
      <path d="M1 2L69 1L130 3L210 1L282 2L355 1L426 3L478 1L479 79L477 162L479 239L478 319L479 408L477 479L479 553L478 599L398 598L310 599L233 597L151 599L77 598L2 599L1 519L3 445L1 365L2 294L1 211L3 134Z" fill={paper} />
      <path d="M20 38V20H38M442 20H460V38M460 522V540H442M38 540H20V522" fill="none" stroke="#a89d86" strokeWidth=".7" opacity=".58" />
      <rect x="30" y="30" width="420" height="500" fill="none" stroke="#c3b8a3" strokeWidth=".65" opacity=".4" />
    </>}
    <g clipPath={`url(#${clipId})`} style={{ isolation: "isolate" }} filter={texture ? `url(#${edgeId})` : undefined}>
      {printInks.map(({ id }) => <g key={id} data-ink={id} data-printed={visible.has(id) ? "true" : "false"} opacity={visible.has(id) ? 1 : 0} style={{ mixBlendMode: "multiply" }}>
        <Plate design={design} plate={id} />
        {id === "key" && <>
          <path d="M30 30H450V530H30Z" fill="none" stroke={ink.key} strokeWidth="1.3" opacity=".75" />
          <PrintSeal />
        </>}
      </g>)}
      {texture && hasInk && <rect x="30" y="30" width="420" height="500" filter={`url(#${grainId})`} opacity=".075" style={{ mixBlendMode: "multiply" }} pointerEvents="none" />}
    </g>
    {!transparentPaper && <>
      {texture && <g stroke="#b8ac94" strokeWidth=".35" opacity=".18" pointerEvents="none">{Array.from({ length: 110 }, (_, i) => {
        const x = 12 + i * 73 % 452;
        const y = 13 + i * 127 % 571;
        return <path key={i} d={`M${x} ${y}q${2 + i % 3} ${-1 - i % 2} ${3 + i % 6} ${i % 2}`} />;
      })}</g>}
      <g opacity={isFinished ? 1 : .45} fill={ink.key}>
        <text x="31" y="557" fontFamily="'Noto Serif TC', 'Songti TC', 'PMingLiU', serif" fontSize="15" letterSpacing="3">{designInfo.name}</text>
        <text x="450" y="557" textAnchor="end" fontFamily="Georgia, serif" fontSize="12" fontStyle="italic">{designInfo.edition} / Rinan</text>
        <text x="31" y="577" fontFamily="sans-serif" fontSize="7.5" letterSpacing="1.7" opacity=".68">A SMALL LANDSCAPE, A READING MEMORY.</text>
        <path d="M338 573H450" stroke={ink.key} strokeWidth=".6" opacity=".3" />
      </g>
    </>}
  </svg>;
}
