"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { BotanicalArtwork } from "./botanical-art";
import { botanicalPalettes, botanicalPlants, botanicalRecipeCode, type BotanicalRecipe } from "./botanical-config";
import type { InkId } from "./woodblock-art";
import styles from "./botanical-workbench.module.css";

const layers: readonly InkId[] = ["ochre", "sage", "blue", "key"];
export const botanicalInkNames: Record<InkId, string> = { ochre: "染一層底", sage: "印上葉影", blue: "添一點色", key: "留下細脈" };

export type BotanicalWorkbenchProps = {
  recipe: BotanicalRecipe;
  printed: InkId[];
  activeInk: InkId;
  pressId: number;
  reducedMotion: boolean;
  printing: boolean;
  onPrint?: () => void;
  saved?: boolean;
  paper?: number;
  title?: string;
  borrowedAt?: string;
};

/** Visual feedback only. Authenticated stamp persistence belongs to the parent. */
export function BotanicalWorkbench({recipe, printed, activeInk, pressId, reducedMotion, printing, onPrint, saved=false, paper, title, borrowedAt}: BotanicalWorkbenchProps) {
  const stage = useRef<HTMLDivElement>(null);
  const lastPress = useRef(pressId);
  const latest = useRef({activeInk,recipe});
  latest.current = {activeInk,recipe};
  const [press, setPress] = useState<{id:number;ink:InkId;recipe:BotanicalRecipe}|null>(null);
  const complete = layers.every(layer=>printed.includes(layer));
  const playing = press !== null && !reducedMotion;
  const palette = botanicalPalettes[recipe.palette].colors;
  const activeIndex = layers.indexOf(activeInk);

  useEffect(()=>{
    if(reducedMotion){lastPress.current=pressId;setPress(null);return;}
    if(lastPress.current===pressId)return;
    lastPress.current=pressId;
    setPress({id:pressId,ink:latest.current.activeInk,recipe:{...latest.current.recipe}});
    const timer=window.setTimeout(()=>setPress(null),980);
    return ()=>window.clearTimeout(timer);
  },[pressId,reducedMotion]);

  function tilt(event:PointerEvent<HTMLDivElement>){
    if(event.pointerType!=="mouse" || reducedMotion || printing || playing)return;
    const box=event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--tilt-x",`${((.5-(event.clientY-box.top)/box.height)*3).toFixed(2)}deg`);
    event.currentTarget.style.setProperty("--tilt-y",`${(((event.clientX-box.left)/box.width-.5)*4).toFixed(2)}deg`);
  }
  function reset(){stage.current?.style.setProperty("--tilt-x","0deg");stage.current?.style.setProperty("--tilt-y","0deg");}

  return <div className={styles.workbench} style={{"--active-ink":palette[activeIndex]} as CSSProperties} data-testid="botanical-workbench" data-animation={playing?"printing":"idle"} data-printing={printing} data-printed-count={printed.length} data-complete={complete} data-reduced-motion={reducedMotion} data-book-paper={title!==undefined}>
    <div className={styles.caption}><span>{complete?"你的植物套色章":botanicalInkNames[activeInk]}</span></div>
    <div ref={stage} className={styles.stage} onPointerMove={tilt} onPointerLeave={reset}>
      <div className={styles.blotter} aria-hidden="true" />
      <div className={styles.registration} aria-hidden="true"><i /><i /><i /><i /></div>
      <div className={styles.mount}>
        <div className={styles.paper}>
          <div className={styles.printedArt} data-testid="botanical-paper" data-recipe={botanicalRecipeCode(recipe)}>
            <BotanicalArtwork recipe={recipe} printed={printed} paper={paper} title={title} borrowedAt={borrowedAt} className={styles.art} label={`${title?`《${title}》的閱讀紀念，`:""}${botanicalPlants[recipe.plant].name}植物套色章，已完成 ${printed.length} 色`} />
          </div>
          {!complete&&!printed.includes(activeInk)&&<div className={styles.ghost} data-hidden={playing} aria-hidden="true"><BotanicalArtwork recipe={recipe} printed={[activeInk]} paper={paper} title={title} borrowedAt={borrowedAt} transparentPaper texture={false} className={styles.art} /></div>}
          {onPrint&&!complete&&<button type="button" className={styles.pressSurface} aria-label={`輕按紙張，${botanicalInkNames[activeInk]}`} disabled={printing||playing||saved} onClick={onPrint}><span className={styles.srOnly}>{botanicalInkNames[activeInk]}</span></button>}
          <span className={styles.paperEdge} aria-hidden="true" />
        </div>
        {playing&&press&&<div className={styles.press} key={press.id} aria-hidden="true">
          <div className={styles.block}><BotanicalArtwork recipe={press.recipe} printed={[press.ink]} paper={paper} title={title} borrowedAt={borrowedAt} transparentPaper texture={false} className={styles.blockArt} /><span className={styles.blockGrain} /><span className={styles.blockHandle} /></div>
          <div className={styles.baren}><i /></div>
        </div>}
      </div>
      <div className={styles.trays} aria-hidden="true">{palette.map((color,i)=><span key={i} style={{"--well":color} as CSSProperties} data-active={!complete&&i===activeIndex} data-done={printed.includes(layers[i])}><i />{printed.includes(layers[i])&&<b>✓</b>}</span>)}</div>
      <span className={styles.craftMark} aria-hidden="true">RINAN · PLANT IMPRESSIONS</span>
    </div>
    <p className={styles.hint}>{printing?"輕壓，讓顏色留在紙上。":complete?(saved?"這一枚，已收進閱讀護照。":"四層顏色，都留好了。"):`${botanicalPlants[recipe.plant].name} · ${botanicalPalettes[recipe.palette].name}`}</p>
  </div>;
}
