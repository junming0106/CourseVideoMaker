// 產生「影片素材總覽」網頁：影片裡會用到的字卡、對話框、鬧鐘、圈選箭頭、題目卡、角色動作、積木、圖片與音效，一頁看完。
//
// 用法：node tools/preview-assets.mjs        → hyperframes-project/asset-gallery.html（用瀏覽器打開）
//
// 跟 preview-kit.mjs 的差別：那支看「動畫效果」怎麼動；這支看「影片裡實際長什麼樣」，
// 樣式直接用 lib/ 與範本的 CSS（手繪紙卡、3 色字卡），改了樣式重跑就會同步。
// 頁面要放在 hyperframes-project/ 底下，素材路徑 assets/... 才找得到。
import { readFileSync, readdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARD_CSS, FONT_CSS, hi } from './lib/cards.mjs';
import { makePointers, POINTER_CSS } from './lib/pointers.mjs';
import { sketchCss, SKETCH_DEFS, INK, PAPER, clockSVG, bubbleHtml, makeSketchKit } from './lib/sketch.mjs';
import { CHAR_COLORS, ACTIONS } from './lib/timeline.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PROJ = join(ROOT, 'hyperframes-project');
const OUT = join(PROJ, 'asset-gallery.html');
const ls = (rel, re = /./) => existsSync(join(PROJ, rel)) ? readdirSync(join(PROJ, rel)).filter((f) => re.test(f)).sort() : [];

// 靜態展示：字卡用跟影片同一套 makeSketchKit（頁面 CSS 會把進場前的隱藏狀態打開）
const none = () => '';
const { card, btn, tag, mark, glass, quest } = makeSketchKit(null);
const { arrow, circle, underline } = makePointers(none, none);

// 範本裡的課程樣式（章節卡、選項、打勾、問號、CodeBrainy 按鈕）直接從範本抽出來，避免兩邊不同步
const tpl = readFileSync(join(ROOT, 'tools/templates/build-composition.mjs'), 'utf-8');
const TPL_CSS = (tpl.match(/const CSS = `([\s\S]*?)`;/)?.[1] ?? '').replaceAll('${INK}', INK).replaceAll('${PAPER}', PAPER);

const sec = (title, note, body) => `<section><h2>${title}<small>${note}</small></h2>${body}</section>`;
const tile = (name, body, note = '', stageStyle = '') =>
  `<div class="tile"><div class="stage" style="${stageStyle}">${body}</div><div class="tname">${name}</div>${note ? `<div class="tnote">${note}</div>` : ''}</div>`;

// ---- 1. 完整畫面示意（1920×1080 縮小一半） ----
const frame = `<div class="frame"><div class="frame-in">
  <div style="position:absolute;inset:0;background:#1E7A4F url('assets/backgrounds/classroom-board.svg') center/cover no-repeat"></div>
  <div class="rowc" style="top:218px">${card({ text: '標題帶：一次一張字卡', tone: 'orange' })}</div>
  <div class="rowc" style="top:420px"><div class="sketch paper note" style="width:620px;height:240px">內容區<span>y 344～736：圖片、積木、示意圖</span></div></div>
  ${bubbleHtml('fb', { who: 'Cooper', text: '字幕帶：對話框固定在黑板下緣，尖角朝說話的角色。', color: CHAR_COLORS.Cooper })}
  <div style="position:absolute;left:10px;bottom:0;width:440px;height:440px;background:url('assets/characters/Cooper/talking/keyframes/keyframe_01.png') center bottom/contain no-repeat"></div>
  <div style="position:absolute;right:10px;bottom:0;width:440px;height:440px;background:url('assets/characters/Cora/talking/keyframes/keyframe_01.png') center bottom/contain no-repeat"></div>
</div></div>`;

const ptr = (inner, w = 360, h = 200) => `<div style="position:relative;width:${w}px;height:${h}px">${inner}</div>`;

// ---- 2. 字卡：5 種外形，各自對應一種情景 ----
const OK = '<svg viewBox="0 0 24 24" width="38" height="38"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SCENES = [
  { k: 'G 雙段標題', fn: 'card()', where: '標題帶：段落主題、題目、程式總檢查、CodeBrainy 練習（titles() 自動用這個）', items: [
    tile('重點', card({ text: '迴圈：重複做同一件事', tone: 'orange' }), "tone: 'orange'"),
    tile('提示', card({ text: '按綠旗就會開始', tone: 'blue' }), "tone: 'blue'"),
    tile('正確', card({ text: '角色走到終點了', tone: 'green' }), "tone: 'green'"),
    tile('自訂分類 label', card({ label: '題目', text: '角色要一直走，用哪一塊？', tone: 'orange' }), "label: '題目'／'檢查'／'練習'"),
    tile('句內關鍵字 hi()', card({ text: `按下${hi('綠旗')}就開始`, tone: 'blue' }), '螢光筆底，一句只標一個'),
    tile('副標 sub', card({ text: '重複執行', sub: '裡面的積木會一直做', tone: 'orange' }), 'sub'),
    tile('尺寸 sm／md／lg', `<div style="display:flex;flex-direction:column;gap:14px;align-items:center">${['sm', 'md', 'lg'].map((z) => card({ text: z, tone: 'blue', size: z })).join('')}</div>`, "size: 'sm'｜'md'｜'lg'"),
  ] },
  { k: 'D 立體按鈕', fn: 'btn()', where: '要學生「選／按」的東西：二選一選項、CodeBrainy 按鈕', items: [
    tile('二選一選項', `<div style="display:flex;gap:30px">${btn({ letter: 'A', text: '重複執行' })}${btn({ letter: 'B', text: '說你好' })}</div>`, "btn({ letter: 'A', text })"),
    tile('公布答案', `<div style="display:flex;gap:30px">${btn({ letter: 'A', text: '重複執行', style: 'transform:scale(1.1)', extra: `<span class="okbadge" style="position:absolute;right:-24px;top:-28px">${OK}</span>` })}<div style="opacity:.35">${btn({ letter: 'B', text: '說你好' })}</div></div>`, '對的放大＋答對徽章、錯的變淡'),
    tile('CodeBrainy 按鈕', `<div style="display:flex;align-items:center;gap:30px">${ptr(arrow({ x: 40, y: 10, dir: 'up', at: 0, len: 150 }), 80, 180)}${btn({ text: 'CodeBrainy', size: 'lg' })}${ptr(arrow({ x: 40, y: 10, dir: 'up', at: 0, len: 150 }), 80, 180)}</div>`,
      existsSync(join(PROJ, 'assets/ui/codebrainy-button.png')) ? '已有真按鈕圖，影片會用圖' : '放 assets/ui/codebrainy-button.png 後影片改用真按鈕圖'),
  ] },
  { k: 'E 圖示標籤', fn: 'tag()', where: '內容區的短訊息：答案揭曉、小提醒、易錯點（星＝重點、燈泡＝提示、勾＝正確）', items: [
    tile('答案揭曉', tag({ text: '向右轉', tone: 'green' }), "tone: 'green'（複習題答案）"),
    tile('小提醒', tag({ text: '記得先按綠旗', tone: 'blue' }), "tone: 'blue'"),
    tile('易錯點', tag({ text: '數字要打 10 不是 1', tone: 'orange' }), "tone: 'orange'"),
  ] },
  { k: 'H 螢光筆', fn: 'mark()', where: '內容區單獨強調一個大關鍵詞（只放深色背景上，例如黑板）', items: [
    tile('大關鍵詞', mark({ text: '重複執行', tone: 'orange', size: 'lg' }), "mark({ text, size: 'lg' })"),
    tile('三色', `<div style="display:flex;gap:20px">${['orange', 'blue', 'green'].map((t) => mark({ text: { orange: '迴圈', blue: '條件', green: '完成' }[t], tone: t })).join('')}</div>`, ''),
  ] },
  { k: 'I 毛玻璃', fn: 'glass()', where: '疊在彩色或照片背景上的面板：章節卡、截圖／錄影上的說明', items: [
    tile('章節卡', `<div style="position:relative;width:760px;height:330px;overflow:hidden;border-radius:12px;background:linear-gradient(135deg,#FF9F1C,#FFBF69 55%,#FFD166)"><div class="chapstripes"></div><div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">${glass({ text: '<span class="chapnum">1</span><span class="chaptxt">認識 Scratch</span>', size: 'lg', style: 'gap:34px;padding:34px 56px' })}</div></div>`, '每章開頭，不出角色與對話框'),
    tile('照片上的說明', `<div style="position:relative;width:520px;height:300px;border-radius:12px;overflow:hidden;background:url('assets/scratch背景素材/031_Garden-rock.png') center/cover"><div style="position:absolute;left:0;right:0;bottom:24px;display:flex;justify-content:center">${glass({ text: '跟著老師一起操作', size: 'sm' })}</div></div>`, "glass({ text, size: 'sm' })"),
  ] },
];
const cards = SCENES.map((sc) => `<h3>${sc.k}　<code>${sc.fn}</code><small class="where">${sc.where}</small></h3><div class="grid">${sc.items.join('')}</div>`).join('');
const sceneTable = `<table class="map"><tr><th>情景</th><th>字卡</th><th>寫法</th></tr>${SCENES.map((sc) => `<tr><td>${sc.where}</td><td><b>${sc.k}</b></td><td><code>${sc.fn}</code></td></tr>`).join('')}</table>`;

// ---- 3. 對話框（三個角色） ----
const bubbles = ['Cooper', 'Cora', 'Max'].map((w) =>
  tile(`${w} 對話框`, bubbleHtml(`b-${w}`, { who: w, text: w === 'Cooper' ? 'Cooper 在左邊，名牌往右上斜。' : '學生在右邊，名牌往左上斜。', color: CHAR_COLORS[w] }),
    `代表色 ${CHAR_COLORS[w]}`, 'height:170px')).join('');

// ---- 4. 引導：圈選、箭頭、底線 ----
const pointers = [
  tile('紅筆圈選 circle', ptr(`<div class="target" style="left:120px;top:70px">目標</div>${circle({ x: 180, y: 100, w: 200, h: 110, at: 0 })}`), '圈一小群東西'),
  tile('箭頭 arrow', ptr(`<div class="target" style="left:230px;top:70px">目標</div>${arrow({ x: 225, y: 100, dir: 'right', at: 0, len: 150 })}`), '指一個小目標，方向 up/down/left/right'),
  tile('底線 underline', ptr(`<div class="target" style="left:60px;top:60px;width:240px">一行重點字</div>${underline({ x: 60, y: 125, w: 240, at: 0 })}`), '畫在一行字下面'),
].join('');

// ---- 5. 題目與等待 ----
const quiz = [
  tile('等待鬧鐘', `<div class="clock" style="position:relative;left:0;top:0;visibility:visible">${clockSVG('ck')}<div class="clocknum"><span class="cdn" style="visibility:visible">3</span></div></div>`, '只有 quiz: true 的題目才出，最多 5 秒'),
  tile('複習題問號', quest(), 'quest()，reviewQ 開頭'),
].join('');

// ---- 7. 小圖示 ----
const doodles = ls('assets/doodles', /\.svg$/).map((f) => tile(f, `<img src="assets/doodles/${f}" style="height:90px">`)).join('')
  + tile('classroom-board.svg', `<img src="assets/backgrounds/classroom-board.svg" style="width:340px">`, '黑板教室背景')
  + tile('codepro_logo_white.webp', `<div style="background:#4A2E14;padding:16px;border-radius:8px"><img src="assets/codepro_logo_white.webp" style="height:50px"></div>`, '右下角浮水印');

// ---- 8. 角色動作（依 timing.json 逐格播放） ----
const timings = {};
const chars = Object.entries(ACTIONS).map(([who, acts]) => {
  const tiles = acts.map((a) => {
    const p = join(PROJ, 'assets/characters', who, a, 'timing.json');
    if (!existsSync(p)) return tile(`${a}`, '<div class="missing">缺素材</div>');
    const tm = JSON.parse(readFileSync(p, 'utf-8'));
    timings[`${who}/${a}`] = { order: tm.keyframe_order_zero_based, fps: tm.fps };
    return tile(`${a}　${tm.label_zh_tw}`, `<img class="anim" data-k="${who}/${a}" src="assets/characters/${who}/${a}/keyframes/keyframe_01.png" style="width:200px;height:200px">`,
      `${tm.duration_seconds} 秒・${Math.max(...tm.keyframe_order_zero_based) + 1} 格`, 'background:#F6E7B8');
  }).join('');
  return `<h3 style="color:${CHAR_COLORS[who]}">${who}</h3><div class="grid">${tiles}</div>`;
}).join('');

// ---- 9. Scratch 積木 ----
const blocks = ls('assets/scratch-blocks').filter((d) => statSync(join(PROJ, 'assets/scratch-blocks', d)).isDirectory()).map((d) => {
  const fs = ls(`assets/scratch-blocks/${d}`, /\.(svg|png)$/);
  return `<details><summary>${d}（${fs.length}）</summary><div class="grid">${fs.map((f) =>
    tile(f.replace(/\.(svg|png)$/, ''), `<img loading="lazy" src="assets/scratch-blocks/${d}/${f}" style="max-height:80px;max-width:320px">`, `block('${d}/${f.replace(/\.(svg|png)$/, '')}')`)).join('')}</div></details>`;
}).join('');

// ---- 10. Scratch 背景與角色圖庫 ----
const bgs = ls('assets/scratch背景素材', /\.(png|svg)$/);
const bgGrid = bgs.map((f) => tile(f, `<img loading="lazy" src="assets/scratch背景素材/${f}" style="width:200px;height:150px;object-fit:contain">`)).join('');
const sprDirs = ls('assets/scratch角色素材/scratch角色素材').filter((d) => statSync(join(PROJ, 'assets/scratch角色素材/scratch角色素材', d)).isDirectory());
const sprGrid = sprDirs.map((d) => {
  const f = ls(`assets/scratch角色素材/scratch角色素材/${d}`, /\.(png|svg)$/)[0];
  return f ? tile(d, `<img loading="lazy" src="assets/scratch角色素材/scratch角色素材/${d}/${f}" style="width:110px;height:110px;object-fit:contain">`) : '';
}).join('');

// ---- 11. 音效與片頭 ----
const sfx = ls('assets/sfx', /\.wav$/).map((f) => tile(f, `<audio controls src="assets/sfx/${f}" style="width:240px"></audio>`)).join('');
const videos = ls('assets', /\.mp4$/).map((f) => tile(f, `<video controls preload="metadata" src="assets/${f}" style="width:420px"></video>`)).join('');

const html = `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><title>影片素材總覽</title>
<style>
${FONT_CSS}
${CARD_CSS}
${POINTER_CSS}
${sketchCss()}
${TPL_CSS}
  .chapstripes { position: absolute; inset: 0; opacity: .18; background: repeating-linear-gradient(115deg, #fff 0 46px, transparent 46px 120px); }
  /* 靜態展示：把進場前的隱藏狀態打開 */
  .fxcard, [data-fx], .fxptr-arrow, .fxptr-line { visibility: visible !important; opacity: 1 !important; }
  .fxptr-line { stroke-dashoffset: 0 !important; }
  body { margin: 0; background: #FBF3DC; color: ${INK}; padding: 24px 40px 80px; }
  h1 { font-size: 34px; margin: 0 0 6px; } .lead { margin: 0 0 24px; font-weight: 600; }
  nav { position: sticky; top: 0; z-index: 9; background: #FBF3DC; padding: 10px 0; display: flex; flex-wrap: wrap; gap: 8px; }
  nav a { background: #fff; border: 2px solid ${INK}; border-radius: 999px; padding: 4px 14px; color: ${INK}; text-decoration: none; font-size: 15px; }
  section { margin: 34px 0; } h2 { font-size: 26px; border-bottom: 3px dashed ${INK}; padding-bottom: 6px; }
  h2 small { font-size: 15px; font-weight: 600; margin-left: 14px; opacity: .7; } h3 { font-size: 22px; margin: 18px 0 8px; }
  .grid { display: flex; flex-wrap: wrap; gap: 18px; }
  .tile { background: #fff; border-radius: 14px; padding: 14px; box-shadow: 0 2px 8px rgba(74,46,20,.12); display: flex; flex-direction: column; align-items: center; }
  .stage { position: relative; min-width: 220px; min-height: 120px; display: flex; align-items: center; justify-content: center; padding: 10px; border-radius: 10px; background: #2B8A5C; }
  .tname { margin-top: 10px; font-size: 16px; } .tnote { font-size: 13px; font-weight: 600; opacity: .65; margin-top: 2px; font-family: ui-monospace, monospace; }
  .stage .bubble { position: relative; left: 0; top: 0; width: 640px; }
  .target { position: absolute; color: #fff; font-size: 26px; padding: 6px 10px; border: 2px dashed #fff; border-radius: 8px; }
  .missing { color: #c00; }
  h3 code { font-size: 16px; background: #fff; padding: 2px 8px; border-radius: 6px; } h3 .where { display: block; font-size: 14px; font-weight: 600; opacity: .7; margin-top: 4px; }
  table.map { border-collapse: collapse; margin: 6px 0 18px; background: #fff; border-radius: 10px; overflow: hidden; }
  .map th, .map td { padding: 10px 16px; border-bottom: 1px solid #EFE3C4; text-align: left; font-size: 16px; } .map th { background: ${INK}; color: #fff; }
  .okbadge { width: 64px; height: 64px; border-radius: 50%; background: #22C55E; color: #fff; display: flex; align-items: center; justify-content: center; border: 4px solid #fff; box-shadow: 0 4px 10px rgba(0,0,0,.25); }
  .mc { visibility: visible !important; }
  details { margin: 8px 0; } summary { cursor: pointer; font-size: 19px; padding: 6px 0; }
  .frame { width: 960px; height: 540px; overflow: hidden; border-radius: 12px; box-shadow: 0 4px 16px rgba(0,0,0,.2); }
  .frame-in { position: relative; width: 1920px; height: 1080px; transform: scale(.5); transform-origin: 0 0; }
</style></head><body>
${SKETCH_DEFS}
<h1>影片素材總覽</h1>
<p class="lead">影片裡實際會用的樣式與素材。樣式直接取自 tools/lib 與範本，重跑 <code>node tools/preview-assets.mjs</code> 就會更新。</p>
<nav>${['畫面配置', '字卡', '對話框', '視線引導', '題目與等待', '小圖示', '角色動作', 'Scratch 積木', 'Scratch 圖庫', '音效與片頭'].map((t, i) => `<a href="#s${i}">${t}</a>`).join('')}</nav>
<div id="s0">${sec('畫面配置', '三層版面：標題帶／內容區／字幕帶，全部在黑板內', frame)}</div>
<div id="s1">${sec('字卡', '5 種外形各管一種情景，顏色只有 3 種：橘＝重點、藍＝提示、綠＝正確', sceneTable + cards)}</div>
<div id="s2">${sec('對話框', '字幕帶，Cooper 在左、學生在右', `<div class="grid">${bubbles}</div>`)}</div>
<div id="s3">${sec('視線引導', '珊瑚紅圓角框、圓頭箭頭、直底線；畫面上同時只能有一個', `<div class="grid">${pointers}</div>`)}</div>
<div id="s4">${sec('題目與等待', 'quizAB／reviewQ（選項與答案的字卡見上方 D、E）', `<div class="grid">${quiz}</div>`)}</div>
<div id="s5">${sec('小圖示', 'assets/doodles（扁平風）、黑板背景與浮水印', `<div class="grid">${doodles}</div>`)}</div>
<div id="s6">${sec('角色動作', '依 timing.json 以 12fps 逐格播放，跟影片裡一樣', chars)}</div>
<div id="s7">${sec('Scratch 積木', 'assets/scratch-blocks，點分類展開', blocks)}</div>
<div id="s8">${sec('Scratch 圖庫', 'Scratch 官方背景與角色', `<details><summary>背景（${bgs.length}）</summary><div class="grid">${bgGrid}</div></details><details><summary>角色（${sprDirs.length}）</summary><div class="grid">${sprGrid}</div></details>`)}</div>
<div id="s9">${sec('音效與片頭', '音效會預混進背景音樂', `<div class="grid">${sfx}</div><div class="grid" style="margin-top:18px">${videos}</div>`)}</div>
<script>
  // 角色逐格：照 timing.json 的順序換圖
  const T = ${JSON.stringify(timings)};
  document.querySelectorAll('img.anim').forEach((im) => {
    const t = T[im.dataset.k]; let i = 0;
    const src = (k) => 'assets/characters/' + im.dataset.k + '/keyframes/keyframe_0' + (k + 1) + '.png';
    [...new Set(t.order)].forEach((k) => { new Image().src = src(k); });
    setInterval(() => { i = (i + 1) % t.order.length; im.src = src(t.order[i]); }, 1000 / t.fps);
  });
</script>
</body></html>`;

writeFileSync(OUT, html);
console.log(`已輸出：${OUT}`);
