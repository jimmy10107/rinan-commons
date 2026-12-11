// A self-contained page so the first lesson also works offline.
export const starter = `<!doctype html>
<html lang="zh-Hant">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>溪邊手作社</title>
<style>
*{box-sizing:border-box}body{margin:0;background:var(--paper,#f6f5ed);color:var(--ink,#163c32);overflow-wrap:anywhere;font:18px/1.8 system-ui,sans-serif}main{max-width:44rem;margin:8vh auto;padding:clamp(24px,6vw,64px);border-top:8px solid var(--accent,#1d5444)}h1{font:600 clamp(40px,8vw,72px)/1.15 serif;margin:.45em 0}a{display:inline-flex;align-items:center;min-height:48px;padding:0 20px;background:var(--accent,#174a3c);color:white}a:focus-visible{outline:3px solid #9b421e;outline-offset:4px}section:target{outline:2px solid var(--accent,#1d5444);outline-offset:6px}section{margin-top:64px;border-top:1px solid #a6ada1}small{color:#475a50}
</style>
<main>

<h1>溪邊手作社</h1>
<p>我們把回收的紙，做成可以帶回家的小書。</p>
<a href="#visit">看開放時間</a>
<section id="visit"><h2>開放時間</h2><p>每週三下午兩點到五點。</p></section>
</main>
</html>`;
