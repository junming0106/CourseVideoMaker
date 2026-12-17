// 手繪教室風格（所有課程共用）：版面常數、手繪外框、字幕對話框、等待鬧鐘、收斂過的字卡與動畫
//
// 為什麼抽成共用：2A1 做出這套風格花了好幾輪（使用者回報字卡太雜、對話框跑出黑板、等待時間不明顯、
// 圈選太死板），每一條都是踩出來的。新課程直接引用，就不會再從 2A5 那種「各種色塊＋全片亂飛」重走一遍。
// 完整的設計規則（為什麼這樣排）見 .claude/skills/teaching-video-pipeline/references/visual-style.md。
//
// 用法（build-composition.mjs 裡）：
//   import { LAYOUT, SKETCH_DEFS, sketchCss, makeSketchKit, clockHtml, clockTimelineJS, bubbleHtml, bubbleTimelineJS }
//     from '../../../tools/lib/sketch.mjs';
//   const { fx, fxOut, card } = makeSketchKit(hit);            // 收斂過的 fx 與字卡
//   <style>${FONT_CSS}${CARD_CSS}${POINTER_CSS}${sketchCss()}</style>
//   <body>${SKETCH_DEFS} ...                                   // SVG 濾鏡一定要放進頁面
import { makeFx, makeFxOut } from './fx.mjs';

// ===== 版面（全部在綠色黑板內：x 280~1640、y 222~880）=====
//   標題帶  y 218~326   一次只出現一張字卡，後出現的取代先出現的
//   內容區  y 344~736   圖片、積木、示意圖。一張圖用完就收，要留的先排好位置
//   字幕帶  y 752~880   對話框，固定在黑板下緣，尖角朝說話的角色
//   等待鐘  黑板正中央 (960, 570)；有停頓的畫面，中間 x 860~1060、y 475~665 一定要留空
export const LAYOUT = {
  TITLE_Y: 218,
  MID: { cx: 960, cy: 540 },
  MAX_H: 392,
  CAPTION: { left: 470, top: 752, width: 980 },
  CLOCK: { left: 865, top: 475, size: 190 },
};
export const INK = '#4A2E14';     // 咖啡色：所有手繪線條與文字
export const PAPER = '#FFF8E6';   // 米色紙面

// ===== 動畫與字卡：收斂成少數幾種 =====
// 使用者回報「字卡不需要這麼多種類」。動畫只留 pop（字卡）、rise（圖片）、stamp（答對、章名）；
// 其他名稱一律當 pop。字卡只有 3 種顏色（重點＝橘、提示＝藍、正確＝綠）、1 種外形、3 種大小。
export const FX_ALLOWED = new Set(['pop', 'rise', 'stamp', 'fadeIn', 'draw', 'pulse', 'countdown', 'countdown4', 'countdown3', 'countdown2']);
export const TONE_MAP = { orange: 'orange', yellow: 'orange', red: 'orange', blue: 'blue', purple: 'blue', green: 'green' };

// ===== 現代風字卡：5 種外形，各自固定給一種情景（使用者 2026-12 選定，取代手繪紙卡）=====
//   card  G 雙段標題  標題帶（段落主題、題目、檢查、練習）：左邊色塊寫分類、右邊白底寫內容
//   btn   D 立體按鈕  要學生「選／按」的東西：二選一選項、CodeBrainy 按鈕
//   tag   E 圖示標籤  內容區的短訊息：答案揭曉、小提醒、易錯點（圖示：星＝重點、燈泡＝提示、勾＝正確）
//   mark  H 螢光筆    內容區單獨強調一個大關鍵詞（只放深色背景上）；句內關鍵字 hi() 也改成螢光筆底
//   glass I 毛玻璃    疊在彩色／照片背景上的面板：章節卡、截圖或錄影上的說明
export const TONE_LABEL = { orange: '重點', blue: '提示', green: '正確' };
export const CARD_PX = { sm: 34, md: 46, lg: 64, xl: 92 };
// 改：圖示帶內部動畫（data-fxi，見 fx.mjs）——星星轉出來、燈泡和勾一筆畫出來
const ICONS = {
  star: '<path data-fxi="spin" data-fxi-at="0.35" d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="currentColor"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" data-fxi="draw" data-fxi-at="0.35" pathLength="1000" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  check: '<path data-fxi="draw" data-fxi-at="0.35" pathLength="1000" d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
};
const TONE_ICON = { orange: 'star', blue: 'bulb', green: 'check' };

export const makeSketchKit = (hit) => {
  const fx0 = makeFx(hit);
  const fx = (type, at, extra = '') => fx0(FX_ALLOWED.has(type) ? type : 'pop', at, extra);
  const fxOut = makeFxOut(hit);
  // 共用：顏色收斂成 3 色、尺寸、進出場屬性
  const base = (o, kind) => {
    const tone = TONE_MAP[o.tone ?? 'orange'];
    if (!tone) throw new Error(`未知的字卡色：${o.tone}`);
    const px = CARD_PX[o.size ?? 'md'];
    if (!px) throw new Error(`未知的字卡尺寸：${o.size}`);
    const attrs = `${o.id ? `id="${o.id}"` : ''} ${fx(o.fx ?? 'pop', o.at ?? 0)} ${o.out ? fxOut(o.out, o.outAt ?? 0) : ''}`;
    return { tone, open: `<div ${attrs} class="mc mc-${kind} t-${tone}" style="font-size:${px}px;${o.style ?? ''}">` };
  };
  // 改：字卡進場後，裡面的色塊／圓章／圖示接著動（data-fxi）
  const card = (o) => {
    const { tone, open } = base(o, 'g');
    return `${open}<span class="mc-gl" data-fxi="sweep" data-fxi-at="0.15">${o.label ?? TONE_LABEL[tone]}</span>`
      + `<span class="mc-gr">${o.text}${o.sub ? `<small>${o.sub}</small>` : ''}</span></div>`;
  };
  const btn = (o) => {
    const { open } = base({ tone: 'blue', ...o }, 'd');
    return `${open}${o.letter ? `<span class="mc-dl" data-fxi="pop" data-fxi-at="0.2">${o.letter}</span>` : ''}<span>${o.text}</span>${o.extra ?? ''}</div>`;
  };
  const tag = (o) => {
    const { tone, open } = base(o, 'e');
    return `${open}<span class="mc-ei" data-fxi="pop" data-fxi-at="0.15"><svg viewBox="0 0 24 24">${ICONS[o.icon ?? TONE_ICON[tone]]}</svg></span><span>${o.text}</span></div>`;
  };
  const mark = (o) => `${base(o, 'h').open}<span class="mc-hb" data-fxi="sweep" data-fxi-at="0.15"></span>${o.text}</div>`;  // 改：色塊改成實體元素，才能由左往右刷
  const glass = (o) => `${base(o, 'i').open}${o.text}</div>`;
  // 新增：複習題問號徽章——跟 D 立體按鈕同一套（實心色＋白框＋底部厚邊），問號用 SVG 粗線畫，不會細長
  // 改：問號沿著自己的輪廓描一圈深色邊（同一條路徑先畫粗深色、再疊白色），白線也加粗；已拿掉正方形底
  // 動畫：先畫深色輪廓、再畫白色本體，圓點最後彈出來
  const Q_PATH = 'M32 36 Q32 16 52 16 Q72 16 72 36 Q72 50 52 56 V64';
  const quest = (o = {}) => `${base({ tone: 'orange', size: 'md', ...o }, 'q').open}<svg viewBox="0 0 100 100">`
    + `<path class="mc-qo" data-fxi="draw" data-fxi-at="0.2" pathLength="1000" d="${Q_PATH}" stroke-width="28"/><circle class="mc-qo" data-fxi="pop" data-fxi-at="0.5" cx="52" cy="84" r="14"/>`
    + `<path class="mc-qf" data-fxi="draw" data-fxi-at="0.35" pathLength="1000" d="${Q_PATH}" stroke-width="18"/><circle class="mc-qf" data-fxi="pop" data-fxi-at="0.6" cx="52" cy="84" r="9"/></svg></div>`;
  return { fx, fxOut, card, btn, tag, mark, glass, quest };
};

// ===== 手繪濾鏡（要放在 <body> 最前面，CSS 用 url(#rough) 引用）=====
// rough：圖片紙框、內容紙卡的外框（歪一點）；rough2 目前沒有元件使用（圈選、箭頭、鬧鐘已改現代風）。
// 濾鏡只套在「外框」上，字留在外面保持清楚——整個元素套濾鏡會把字也扭歪。
export const SKETCH_DEFS = `
    <svg width="0" height="0" style="position:absolute" aria-hidden="true">
      <filter id="rough2" x="-15%" y="-25%" width="130%" height="150%">
        <feTurbulence type="fractalNoise" baseFrequency="0.014" numOctaves="2" seed="11" result="m" />
        <feDisplacementMap in="SourceGraphic" in2="m" scale="11" />
      </filter>
      <filter id="rough" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="7" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="5" />
      </filter>
    </svg>`;

// ===== 共用樣式 =====
export const sketchCss = () => `
      .rowc { position: absolute; left: 0; width: 1920px; display: flex; justify-content: center; align-items: center; gap: 24px; }

      /* 圈選與箭頭：紅色麥克筆的感覺，線條用更大幅度的濾鏡畫歪 */
      /* 圈選、底線、箭頭：改成現代風——乾淨線條＋珊瑚紅＋白色外框光暈，不再套手繪濾鏡 */
      .fxptr-line { stroke: #FF4D5E !important; stroke-width: 8; filter: drop-shadow(0 0 0 #fff) drop-shadow(0 0 6px rgba(255,255,255,.9)) drop-shadow(0 4px 8px rgba(0,0,0,.25)) !important; }
      .fxptr-arrow { --c: #FF4D5E !important; filter: drop-shadow(0 0 5px rgba(255,255,255,.9)) drop-shadow(0 4px 8px rgba(0,0,0,.25)) !important; }

      /* ===== 手繪外框 =====
         外框（背景＋咖啡色線）畫在 ::before 上，套 SVG 濾鏡讓邊緣歪歪的像手畫；文字留在外面保持清楚。
         isolation 讓 z-index:-1 的外框停在這張卡片裡，不會掉到黑板後面。 */
      .sketch { position: relative; isolation: isolate; }
      .sketch::before { content: ""; position: absolute; inset: 0; z-index: -1; background: var(--bg, ${PAPER});
                        border: 5px solid ${INK}; border-radius: 26px 34px 24px 32px / 32px 24px 34px 26px;
                        box-shadow: 5px 6px 0 rgba(74,46,20,.30); filter: url(#rough); }
      .paper { --bg: ${PAPER}; }
      .note { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 14px;
              color: ${INK}; font-weight: 900; font-size: 36px; text-align: center; }
      .note .big { font-size: 50px; } .note b { font-weight: 900; } .note span { font-size: 30px; }

      /* ===== 現代風字卡（makeSketchKit 的 card/btn/tag/mark/glass）===== 改：取代手繪紙卡 */
      .mc { visibility: hidden; font-family: "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif; font-weight: 700;
            white-space: nowrap; line-height: 1.2; letter-spacing: .02em; }
      .t-orange { --c: #FF8A1F; --d: #D2640A; } .t-blue { --c: #3B82F6; --d: #1D5FD1; } .t-green { --c: #22C55E; --d: #15963F; }
      /* G 雙段標題 */
      .mc-g { display: inline-flex; align-items: stretch; border-radius: .35em; overflow: hidden; box-shadow: 0 .16em .5em rgba(0,0,0,.22); }
      .mc-g .mc-gl { background: var(--c); color: #fff; padding: .4em .6em; font-size: .72em; display: flex; align-items: center; }
      .mc-g .mc-gr { background: #fff; color: #111827; padding: .4em .9em; align-self: center; }
      .mc-g { background: #fff; }
      .mc-g .mc-gr small { display: block; font-size: .55em; font-weight: 600; color: #4B5563; margin-top: .2em; }
      /* D 立體按鈕 */
      .mc-d { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: .45em; color: #fff;
              background: var(--c); padding: .4em 1em .36em; border-radius: .5em; box-shadow: 0 .14em 0 var(--d), 0 .28em .5em rgba(0,0,0,.18); }
      .mc-d .mc-dl { width: 1.3em; height: 1.3em; border-radius: 50%; background: #fff; color: var(--d); font-size: .8em;
                     display: flex; align-items: center; justify-content: center; }
      /* 複習題問號徽章：圓角方形，寬高一樣（不細長） */
      /* 改：拿掉正方形底，只留描邊問號；陰影改加在問號本身 */
      .mc-q { display: inline-flex; align-items: center; justify-content: center; width: 2.6em; height: 2.6em; }
      .mc-q svg { width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0 .06em .12em rgba(0,0,0,.3)); }
      /* 問號描邊：mc-qo 是深色外輪廓、mc-qf 是白色本體；path 只畫線、circle 只填色 */
      .mc-q path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
      .mc-q path.mc-qo { stroke: var(--d); } .mc-q path.mc-qf { stroke: #fff; }
      .mc-q circle.mc-qo { fill: var(--d); } .mc-q circle.mc-qf { fill: #fff; }
      /* E 圖示標籤 */
      .mc-e { display: inline-flex; align-items: center; gap: .45em; background: #fff; color: #111827; padding: .28em 1em .28em .28em;
              border-radius: 999px; box-shadow: 0 .14em .45em rgba(0,0,0,.2); }
      .mc-e .mc-ei { width: 1.35em; height: 1.35em; border-radius: 50%; background: var(--c); color: #fff; display: flex; align-items: center; justify-content: center; }
      .mc-e .mc-ei svg { width: .82em; height: .82em; }
      /* H 螢光筆（大關鍵詞）：白字＋斜斜的色塊 */
      .mc-h { position: relative; isolation: isolate; color: #fff; padding: .1em .3em; text-shadow: 0 .05em .15em rgba(0,0,0,.35); }
      .mc-h .mc-hb { position: absolute; z-index: -1; left: -.15em; right: -.15em; top: .45em; bottom: .02em; background: var(--c);
                      opacity: .92; border-radius: .12em; transform: skew(-10deg) rotate(-1.5deg); }
      /* I 毛玻璃 */
      .mc-i { display: inline-flex; align-items: center; gap: .4em; color: #fff; padding: .4em 1em; border-radius: .6em; background: rgba(17,24,39,.32);
              border: 3px solid rgba(255,255,255,.55); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
              box-shadow: 0 .2em .6em rgba(0,0,0,.18); text-shadow: 0 .04em .14em rgba(0,0,0,.35); }
      /* 句內關鍵字 hi()：改成螢光筆底線，字色跟著卡片 */
      .fxhi { color: inherit !important; background: linear-gradient(transparent 52%, rgba(255,204,0,.8) 52%) left / 100% 100% no-repeat; padding: 0 .1em; border-radius: .08em; }

      /* 對話框：黑板下緣的字幕帶。改（2026-12 使用者選定）：奶油白圓角卡＋圓潤小尖角＋每個角色一種斜貼名牌 */
      .bubble { position: absolute; left: ${LAYOUT.CAPTION.left}px; top: ${LAYOUT.CAPTION.top}px; width: ${LAYOUT.CAPTION.width}px; min-height: 118px;
                padding: 36px 44px 24px; display: flex; align-items: center; font-size: 40px; font-weight: 700; color: #3F3A36;
                font-family: "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif; line-height: 1.4; isolation: isolate; }
      .bframe { position: absolute; inset: 0; z-index: -1; background: #FFFBF2; border-radius: 36px; box-shadow: 0 8px 24px rgba(0,0,0,.18); }
      .bframe::after { content: ""; position: absolute; top: 50%; width: 42px; height: 42px; margin-top: -21px; background: #FFFBF2; transform: rotate(45deg); }
      .bubble-left .bframe::after { left: -16px; border-radius: 0 0 0 14px; }
      .bubble-right .bframe::after { right: -16px; border-radius: 0 14px 0 0; }
      /* 名牌：斜貼在上緣、靠說話的角色那側；改：Cooper（左側）也是左低右高，跟右側角色同方向 */
      .bname { position: absolute; top: -40px; display: inline-block; font-size: 28px; font-weight: 700; color: #fff; white-space: nowrap;
               filter: drop-shadow(0 4px 0 rgba(0,0,0,.12)) drop-shadow(0 6px 8px rgba(0,0,0,.14)); }
      .bubble-left .bname { left: 30px; transform: rotate(-5deg); } .bubble-right .bname { right: 30px; transform: rotate(-5deg); }
      .bn-tag { position: relative; display: inline-flex; align-items: center; gap: .3em; background: var(--bc); padding: .26em .8em .26em .55em;
                border: 3px solid #fff; border-radius: .55em; }
      .bn-ic { width: 1.1em; height: 1.1em; display: flex; } .bn-ic svg { width: 100%; height: 100%; }
      .bn-ears { position: absolute; }
      /* Cooper：左上、右下大圓角的徽章＋學士帽 */
      .bn-Cooper .bn-tag { border-radius: 1em .2em 1em .2em; padding: .28em .9em .28em .7em; }
      /* Cora：兔耳 */
      .bn-Cora .bn-ears { left: .35em; top: -1.25em; width: 2.7em; height: 1.65em; }
      /* Max：圓頭柴犬耳 */
      .bn-Max .bn-ears { left: .1em; top: -1.3em; width: 3.8em; height: 1.75em; }

      /* 等待鬧鐘 */
      .clock { position: absolute; left: ${LAYOUT.CLOCK.left}px; top: ${LAYOUT.CLOCK.top}px; width: ${LAYOUT.CLOCK.size}px; height: ${LAYOUT.CLOCK.size}px; visibility: hidden; }
      .clocknum { position: absolute; inset: 0; }
      .cdn { position: absolute; left: 0; right: 0; top: 50%; height: 70px; margin-top: -33px; line-height: 70px; text-align: center;
             font-size: 54px; font-weight: 900; color: ${INK}; visibility: hidden; }
`;

// ===== 等待鬧鐘 =====
// 手繪鬧鐘：兩個鈴鐺、兩隻腳、圓臉＋12 根刻度；紅色秒針每秒轉一圈，數字在正中央。
// 改（2026-12）：外形與配色維持原版（兩個鈴鐺、兩隻腳、圓臉＋12 根刻度、紅色秒針），只拿掉手繪濾鏡，線條改乾淨
export const clockSVG = (id) => `<svg viewBox="0 0 200 200" width="${LAYOUT.CLOCK.size}" height="${LAYOUT.CLOCK.size}" style="position:absolute;inset:0;overflow:visible">
  <g stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="48" cy="40" r="22" fill="#F4A259"/><circle cx="152" cy="40" r="22" fill="#F4A259"/>
    <path d="M62 170 L44 192 M138 170 L156 192" fill="none"/>
    <circle cx="100" cy="108" r="76" fill="${PAPER}" stroke-width="7"/>
    ${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, r1 = i % 3 === 0 ? 56 : 62; return `<line x1="${(100 + 70 * Math.sin(a)).toFixed(1)}" y1="${(108 - 70 * Math.cos(a)).toFixed(1)}" x2="${(100 + r1 * Math.sin(a)).toFixed(1)}" y2="${(108 - r1 * Math.cos(a)).toFixed(1)}" stroke-width="${i % 3 === 0 ? 6 : 4}"/>`; }).join('')}
  </g>
  <g id="${id}-hand"><line x1="100" y1="108" x2="100" y2="48" stroke="#E8533F" stroke-width="7" stroke-linecap="round"/></g>
  <circle cx="100" cy="108" r="36" fill="${PAPER}" stroke="${INK}" stroke-width="5"/>
</svg>`;

/**
 * 鬧鐘的 HTML。數字不用 fx.mjs 的 countdown（那個用 innerText 補間，渲染是逐格「跳著抓」畫面，
 * 跳著抓時會顯示成 0）；改成「每個數字一個元素、到時間才顯示」，不管怎麼抓都是對的。
 * @param id  唯一 id（例如 `${seg.id}-clk0`）
 * @param n   倒數幾秒（最多 5）
 */
export const clockHtml = (id, n) =>
  `<div id="${id}" class="clock">${clockSVG(id)}<div class="clocknum">${Array.from({ length: n }, (_, i) => `<span id="${id}-d${n - i}" class="cdn">${n - i}</span>`).join('')}</div></div>`;

/** 鬧鐘的 GSAP 時間軸。at 是絕對秒數（鬧鐘開始出現的時刻） */
export const clockTimelineJS = ({ id, at, n }, f2 = (x) => x.toFixed(2)) => {
  const lines = [`  tl.fromTo('#${id}',{autoAlpha:0,scale:0.4},{autoAlpha:1,scale:1,duration:0.4,ease:'back.out(2)'},${f2(at)});`];
  for (let i = 0; i < n; i++) {
    const k = n - i, ti = at + 0.4 + i;
    lines.push(`  tl.set('#${id}-d${k}',{autoAlpha:1},${f2(ti)});`);
    lines.push(`  tl.fromTo('#${id}-d${k}',{scale:1.5},{scale:1,duration:0.3,ease:'back.out(3)'},${f2(ti)});`);
    lines.push(`  tl.set('#${id}-d${k}',{autoAlpha:0},${f2(ti + 1)});`);
  }
  lines.push(`  tl.fromTo('#${id}-hand',{rotation:0,svgOrigin:'100 108'},{rotation:${360 * n},svgOrigin:'100 108',duration:${n},ease:'none'},${f2(at + 0.4)});`);
  lines.push(`  tl.to('#${id}',{autoAlpha:0,duration:0.3},${f2(at + 0.4 + n)});`);
  lines.push(`  tl.set('#${id}',{autoAlpha:0},${f2(at + 0.8 + n)});`);
  return lines.join('\n');
};

// ===== 字幕對話框 =====
// 名牌圖示與耳朵（改：每個角色一種造型）。Cooper＝學士帽、Cora＝愛心＋兔耳、Max＝腳印＋圓頭柴犬耳
const NAME_ICON = {
  Cooper: '<svg viewBox="0 0 24 24"><path d="M12 4 L23 9 L12 14 L1 9 Z" fill="#fff"/><path d="M6 11.3 V15.5 C6 17.3 9 18.6 12 18.6 C15 18.6 18 17.3 18 15.5 V11.3 L12 14 Z" fill="#fff"/><path d="M20.5 10 V15" stroke="#FFD34D" stroke-width="1.6" stroke-linecap="round"/><circle cx="20.5" cy="16" r="1.4" fill="#FFD34D"/></svg>',
  Cora: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="#fff"/></svg>',
  Max: '<svg viewBox="0 0 24 24" fill="#fff"><ellipse cx="12" cy="16" rx="5" ry="4"/><circle cx="6" cy="10" r="2.2"/><circle cx="10" cy="6.5" r="2.2"/><circle cx="14" cy="6.5" r="2.2"/><circle cx="18" cy="10" r="2.2"/></svg>',
};
const NAME_EARS = {
  Cora: '<svg class="bn-ears" viewBox="0 0 100 60"><g stroke="#fff" stroke-width="5"><ellipse cx="30" cy="34" rx="12" ry="28" fill="#F06FA4" transform="rotate(-12 30 34)"/><ellipse cx="62" cy="34" rx="12" ry="28" fill="#F06FA4" transform="rotate(12 62 34)"/></g><ellipse cx="30" cy="36" rx="5.5" ry="18" fill="#FFC9DE" transform="rotate(-12 30 36)"/><ellipse cx="62" cy="36" rx="5.5" ry="18" fill="#FFC9DE" transform="rotate(12 62 36)"/></svg>',
  Max: '<svg class="bn-ears" viewBox="0 0 100 60"><g stroke="#fff" stroke-width="5" stroke-linejoin="round" fill="#F59E3B"><path d="M4 58 C6 40 14 24 26 22 C36 22 44 38 48 56 Z"/><path d="M96 58 C94 40 86 24 74 22 C64 22 56 38 52 56 Z"/></g><g fill="#FFE7C4"><path d="M14 54 C16 42 20 34 26 34 C31 34 35 42 38 54 Z"/><path d="M86 54 C84 42 80 34 74 34 C69 34 65 42 62 54 Z"/></g></svg>',
};
/** side：Cooper（老師）在左、學生在右，尖角朝說話的角色。color 是角色代表色。 */
export const bubbleHtml = (id, { who, text, color }) => {
  const side = who === 'Cooper' ? 'left' : 'right';
  return `
    <div id="${id}" class="bubble bubble-${side}" style="--bc:${color}">
      <div class="bframe"></div>
      <span class="bname bn-${who}">${NAME_EARS[who] ?? ''}<span class="bn-tag"><span class="bn-ic">${NAME_ICON[who] ?? ''}</span>${who}</span></span><span class="btxt">${text}</span>
    </div>`;
};
/** 淡入、淡出整段留在該句自己的時間窗內（接話間隔只有 0.2 秒，尾巴跨過下一句起點 lint 會報缺 hard kill） */
export const bubbleTimelineJS = ({ sel, at, dur }, f2 = (x) => x.toFixed(2)) =>
  `  tl.fromTo('${sel}',{autoAlpha:0,scale:.9,y:14},{autoAlpha:1,scale:1,y:0,duration:.25,ease:'back.out(1.5)'},${f2(at)});
  tl.to('${sel}',{autoAlpha:0,duration:.14},${f2(at + dur - 0.18)});
  tl.set('${sel}',{autoAlpha:0},${f2(at + dur - 0.02)});`;
