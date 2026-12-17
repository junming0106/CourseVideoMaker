// __SLUG__ — 由 script-data.mjs 產生 HyperFrames composition
// 用法：由 run-pipeline.mjs 呼叫（cd lessons/__SLUG__/scripts && node ../../../tools/run-pipeline.mjs）
//       UNTIL_SEG=<段落id> 只做到某一段（3 分鐘短預覽用）
//
// 這份是 prep-course.mjs 從 tools/templates/ 複製來的範本。
// 時間軸、角色、對話框、等待鬧鐘、音效、HTML 外殼都在 tools/lib/timeline.mjs，這裡只寫「這門課的畫面」：
//   V         每種 vis 的 HTML（下面已內建常用的 5 種，不夠就加）
//   customJS  需要額外 GSAP 的段落（例如章節卡滑入滑出）
//   CSS       這門課專屬的樣式
//
// 版面（全部在綠色黑板內，規則見 references/visual-style.md）：
//   標題帶 y 218~326（titles() 一次一張）、內容區 y 344~736（fit() 算矩形）、字幕帶由 timeline.mjs 處理
//   有題目（quiz: true）的畫面中間 x 860~1060、y 475~665 要留空給鬧鐘
import { existsSync } from 'node:fs';
import { SEGS, voiceId } from './script-data.mjs';
// 字卡文字要標重點時：import { hi } from '../../../tools/lib/cards.mjs';（一句只標一個，顯示成螢光筆底）
import { LAYOUT } from '../../../tools/lib/sketch.mjs';
import { makeComposer } from '../../../tools/lib/timeline.mjs';

const C = makeComposer({ SEGS, voiceId, scriptsUrl: import.meta.url });
// 字卡依情景分 5 種（定義在 tools/lib/sketch.mjs）：card 標題帶、btn 選項／按鈕、tag 答案與提醒、mark 大關鍵詞、glass 彩色背景上的面板
const { f2, say, fx, card, btn, tag, glass, quest, row, titles, guides, fit, framed, block, img, arrow } = C;
const { TITLE_Y } = LAYOUT;

// 這門課的素材（prep-course 抽到 assets/__SLUG__/raw/）
const A = 'assets/__SLUG__';
const RAW = (name) => img(`${A}/raw/${name}`);   // → [路徑, 寬, 高]
// CodeBrainy 按鈕圖（共用素材，使用者提供；沒有就用立體按鈕暫代）
const OK = '<svg viewBox="0 0 24 24"><path pathLength="1000" d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const BTN = existsSync(new URL('../../../hyperframes-project/assets/ui/codebrainy-button.png', import.meta.url)) ? img('assets/ui/codebrainy-button.png') : null;

// ===== 各段中央視覺 =====
// 段落資料的欄位寫在 script-data.mjs，例如 { id, vis: 'shot', img: 'image12.png', guides: [...], lines: [...] }
const V = {
  // 章節卡：大圖卡＋旁白，不出角色與對話框（chapter: true）
  chapter: (_L, seg) => `
    <div class="vis">${glass({ id: `${seg.id}-card`, text: `<span class="chapnum">${seg.chapNo}</span><span class="chaptxt">${seg.chapTitle}</span>`,
      size: 'xl', fx: 'fadeIn', at: 0, style: 'gap:48px;padding:52px 86px' })}</div>`,

  // 只有標題帶字卡：seg.titles = [{ kw: '台詞關鍵字', text: '字卡文字', tone }]
  talk: (L, seg) => titles(L, seg.titles ?? []),

  // 教案截圖＋圈選：seg.img（raw/ 底下的檔名）、seg.guides = [{ kw, k: 'circle', box: [x,y,w,h] }]（圖上百分比，用網格量）
  shot: (L, seg) => {
    const im = RAW(seg.img);
    const r = fit(im, { maxW: 1000 });
    return `
    ${titles(L, seg.titles ?? [])}
    ${framed(im, r, fx('rise', 0.3))}
    ${guides(L, r, seg.guides ?? [])}`;
  },

  // 程式總檢查：所有角色講解完、播完整專題前，一個角色一頁讓學生對照（太長拆頁）
  //   seg.sprite（角色名）、seg.img（raw/ 底下的程式截圖）、seg.page（拆頁時寫 '1/2'）、seg.guides（易錯處圈一個）
  //   台詞的「對照一下」用 hold: 6、不加 quiz（不出鐘）
  codeCheck: (L, seg) => {
    const im = RAW(seg.img);
    const r = fit(im, { maxW: 1000 });
    return `
    ${row(TITLE_Y, card({ label: '檢查', text: `${seg.sprite}${seg.page ? `（${seg.page}）` : ''}`, tone: 'blue', size: 'md', fx: 'pop', at: 0.2 }))}
    ${framed(im, r, fx('rise', 0.4))}
    ${guides(L, r, seg.guides ?? [])}`;
  },

  // 選擇題（題目句加 quiz: true＋hold 才出鬧鐘）：seg.question、seg.opts = [{ k: 'A', t: '…' }, { k: 'B', t: '…' }]、seg.correct、seg.answerKw
  quizAB: (L, seg) => {
    const opts = seg.opts.map((o, i) => {
      const id = `${seg.id}-opt${o.k}`;
      return btn({ id, letter: o.k, text: o.t, tone: 'blue', size: 'md', fx: 'pop', at: 0.9 + i * 0.25,
        // 從中間往外排：A 的右緣、B 的左緣固定，按鈕變寬也不會壓到中間的鬧鐘（x 860~1060）
        style: `position:absolute;${i === 0 ? 'right:1090px' : 'left:1090px'};top:500px;min-width:300px`,
        extra: `<span id="${id}-tick" class="okbadge" style="position:absolute;right:-24px;top:-28px;visibility:hidden">${OK}</span>` });
    }).join('');
    return `${row(TITLE_Y, card({ label: '題目', text: seg.question, tone: 'orange', size: 'md', fx: 'pop', at: 0.3 }))}
    ${opts}`;
  },

  // 新增：到 CodeBrainy 做練習／測驗。按鈕在影片「外面」的上方，所以畫一顆按鈕＋兩側往上指的箭頭
  //   seg.task（標題字卡，預設「到 CodeBrainy 做練習」）；按鈕圖放 assets/ui/codebrainy-button.png 就改用圖，沒有就用立體按鈕暫代
  //   台詞要講「影片上方的 CodeBrainy 按鈕」，那句加 hold: 4~6（不加 quiz），build 會檢查
  goCodeBrainy: (L, seg) => {
    const at = 0.5;
    const button = BTN
      ? `<div ${fx('pop', at)} style="width:${BTN[1] * 300 / BTN[2]}px;height:300px;background:url('${BTN[0]}') center/contain no-repeat;visibility:hidden"></div>`
      : btn({ text: 'CodeBrainy', tone: 'blue', size: 'xl', fx: 'pop', at });
    const up = (x) => arrow({ x, y: 360, dir: 'up', at: at + 0.4, len: 220 });
    return `${row(TITLE_Y, card({ label: '練習', text: seg.task ?? '到 CodeBrainy 做練習', tone: 'blue', size: 'md', fx: 'pop', at: 0.2 }))}
    ${row(470, button)}
    ${up(530)}${up(1390)}`;
  },

  // 複習題：一次一塊積木 → 猜用途 → 說出答案。seg.block（scratch-blocks 路徑，如 'motion/motion_turnright'）、seg.answer、seg.aLine
  reviewQ: (L, seg) => `
    ${row(TITLE_Y - 6, quest({ fx: 'pop', at: 0.4 }))}
    ${row(366, `<div ${fx('rise', 0.7)}>${block(seg.block, 0.95)}</div>`)}
    ${row(640, tag({ text: seg.answer, tone: 'green', size: 'md', fx: 'stamp', at: L[seg.aLine].rel + 0.3 }))}`,
};

// ===== 各段客製動畫 =====
const customJS = (seg) => {
  const S = seg.start, L = seg.L, E = seg.dur;
  switch (seg.vis) {
    case 'chapter':
      return `
  tl.fromTo('#${seg.id}-card',{x:-1500},{x:0,duration:0.9,ease:'power3.out'},${f2(S)});
  tl.to('#${seg.id}-card',{x:1500,duration:0.7,ease:'power3.in'},${f2(S + E - 0.8)});`;
    // 改：答對徽章先彈出，勾再一筆畫出來
    case 'quizAB': {
      const a = say(L, seg.answerKw ?? '答對了').rel;
      const wrong = seg.opts.filter((o) => o.k !== seg.correct).map((o) => `'#${seg.id}-opt${o.k}'`).join(',');
      return `
  tl.to([${wrong}],{opacity:0.35,duration:0.4},${f2(S + a + 0.2)});
  tl.fromTo('#${seg.id}-opt${seg.correct}',{scale:1},{scale:1.1,duration:0.4,ease:'back.out(2)'},${f2(S + a + 0.2)});
  tl.fromTo('#${seg.id}-opt${seg.correct}-tick',{autoAlpha:0,scale:0},{autoAlpha:1,scale:1,duration:0.35,ease:'back.out(2.5)'},${f2(S + a + 0.3)});
  tl.fromTo('#${seg.id}-opt${seg.correct}-tick path',{strokeDasharray:'1000 1000',strokeDashoffset:1000,opacity:0},{strokeDashoffset:0,opacity:1,duration:0.4,ease:'power2.inOut'},${f2(S + a + 0.5)});`;
    }
    default:
      return '';
  }
};

// ===== 樣式：這門課專屬的部分（共用的在 timeline.mjs）=====
const CSS = `
      .vis { position: absolute; left: 50%; top: 300px; height: 440px; transform: translateX(-50%); display: flex;
             flex-direction: column; align-items: center; justify-content: center; width: 1120px; }
      .cross { width: 56px; height: 56px; flex: none; background: center/contain no-repeat; background-image: url('assets/doodles/cross.svg'); }
      /* 答對徽章：綠色圓＋白勾（取代手繪打勾） */
      .okbadge { width: 64px; height: 64px; border-radius: 50%; background: #22C55E; color: #fff; display: flex; align-items: center; justify-content: center;
                 box-shadow: 0 4px 10px rgba(0,0,0,.25); border: 4px solid #fff; }
      .okbadge svg { width: 38px; height: 38px; }
      /* 章節卡：毛玻璃面板＋實心章號 */
      .chapnum { width: 1.75em; height: 1.75em; border-radius: .38em; background: #FF6B35; color: #fff; font-size: 1.15em;
                 display: flex; align-items: center; justify-content: center; box-shadow: 0 .08em .2em rgba(0,0,0,.2); text-shadow: none; }
      .chaptxt { font-weight: 800; }
`;

C.write({ V, customJS, css: CSS, compId: '__SLUG__-grade3-7', out: process.argv[2] });
