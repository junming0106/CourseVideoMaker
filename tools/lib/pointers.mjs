// 視線引導（所有課程共用）
//
// 為什麼要這支：學生的眼睛不會自己找到重點。畫面上一次有五樣東西時，
// 純文字說明沒有用——要有一個動態的東西「指過去」，眼睛才會跟。
//
// 用法：在課程的 build-composition.mjs 裡
//
//   import { makeFx, makeFxOut } from '../../../tools/lib/fx.mjs';
//   import { makePointers, POINTER_CSS } from '../../../tools/lib/pointers.mjs';
//   const fx = makeFx(hit), fxOut = makeFxOut(hit);
//   const { arrow, circle, underline } = makePointers(fx, fxOut);
//   ...
//   ${arrow({ x: 820, y: 430, dir: 'right', at: 3.2, out: 'fadeOut', outAt: 6 })}
//   ${circle({ x: 640, y: 380, w: 300, h: 160, at: 4.0 })}
//   ${underline({ x: 500, y: 700, w: 420, at: 2.5 })}
//   ...
//   <style>${POINTER_CSS}</style>
//
// 座標一律是 1920×1080 畫布上的絕對位置（px），x/y 是「要指的那個東西的中心」。
// 三種各有分工，不要混用：
//   arrow      指單一小目標（一顆積木、一個按鈕）
//   circle     框住一小群東西（一整段程式、一組數字）
//   underline  強調一行字（標題、句子裡的關鍵詞）
//
// 改（2026-12 使用者要求現代風）：圈選是圓角框、底線是直線、箭頭是圓頭線條箭頭，都不再畫歪。
// 吸引注意力靠「畫出來的動作」與外光暈，不靠手繪感。

/** 引導線的顏色。預設紅色是因為它在 Scratch 的彩色介面上對比最強。 */
export const POINTER_COLORS = {
  red:    '#FF2D55',
  orange: '#FF9F1C',
  yellow: '#FFD166',
  green:  '#22C55E',
  blue:   '#2F80ED',
};

const color = (c) => {
  if (!POINTER_COLORS[c]) throw new Error(`未知的引導線顏色：${c}\n可用：${Object.keys(POINTER_COLORS).join('、')}`);
  return POINTER_COLORS[c];
};

// 箭頭指向哪邊：箭尖朝目標，所以整支箭要從反方向轉進來
const DIRS = { right: 0, down: 90, left: 180, up: -90 };

/**
 * 產生課程用的三個引導函式。
 * @param fx    makeFx() 的產物（進場）
 * @param fxOut makeFxOut() 的產物（離場）；沒傳就不能用 out
 */
export const makePointers = (fx, fxOut) => {
  const guardOut = (out) => {
    if (out && !fxOut) throw new Error('要用 out 就得把 fxOut 傳給 makePointers(fx, fxOut)');
  };

  /**
   * 動態箭頭：彈出來後持續輕微脈動，直到離場。
   * x/y 是箭尖要指的位置；箭身往 dir 的反方向長出去，不會壓到目標本身。
   */
  const arrow = ({ x, y, dir = 'right', at, out = '', outAt = 0, tone = 'red', len = 150, id = '' }) => {
    if (!(dir in DIRS)) throw new Error(`未知的箭頭方向：${dir}\n可用：${Object.keys(DIRS).join('、')}`);
    guardOut(out);
    const c = color(tone);
    // 外層 wrapper 只負責定位與旋轉；GSAP 動的是內層，兩層 transform 才不會打架
    return `<div class="fxptr-wrap" style="left:${x}px;top:${y}px;transform:translate(-100%,-50%) rotate(${DIRS[dir]}deg);transform-origin:100% 50%">`
      + `<div ${id ? `id="${id}"` : ''} ${fx('pulse', at)} ${out ? fxOut(out, outAt) : ''} class="fxptr-arrow" style="width:${len}px;--c:${c}">`
      // 圓頭線條箭頭：桿子圓端點、箭頭三角圓角（用同色粗描邊把角磨圓）
      + `<svg width="${len}" height="44" viewBox="0 0 ${len} 44" style="display:block;overflow:visible">`
      + `<path d="M8 22 H${len - 26}" stroke="var(--c)" stroke-width="12" stroke-linecap="round"/>`
      + `<path d="M${len - 34} 8 L${len - 6} 22 L${len - 34} 36 Z" fill="var(--c)" stroke="var(--c)" stroke-width="7" stroke-linejoin="round"/></svg></div></div>`;
  };

  /**
   * 圈選：圓角框一筆畫出來（改：取代歪橢圓）。
   * x/y 是要圈的東西的中心，w/h 是圈的大小（要比目標大一點，否則會壓在字上）。
   */
  const circle = ({ x, y, w, h, at, out = '', outAt = 0, tone = 'red', id = '' }) => {
    guardOut(out);
    // 留 6px 給線寬，不然筆畫會被 SVG 邊界切掉；圓角取高度的 30%（最多 36px）
    const rr = Math.min(36, Math.round((h - 12) * 0.3));
    return `<svg class="fxptr-svg" style="left:${x - w / 2}px;top:${y - h / 2}px" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
      + `<rect ${id ? `id="${id}"` : ''} ${fx('draw', at)} ${out ? fxOut(out, outAt) : ''}`
      + ` class="fxptr-line" pathLength="1000" x="6" y="6" width="${w - 12}" height="${h - 12}" rx="${rr}" ry="${rr}" style="stroke:${color(tone)}"/></svg>`;
  };

  /**
   * 底線：一條直線由左往右畫出來（改：不再帶弧度）。
   * x/y 是線的左端；y 要放在字的基線下方約 8~12px。
   */
  const underline = ({ x, y, w, at, out = '', outAt = 0, tone = 'red', id = '' }) => {
    guardOut(out);
    const h = 22;
    return `<svg class="fxptr-svg" style="left:${x}px;top:${y}px" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
      + `<path ${id ? `id="${id}"` : ''} ${fx('draw', at)} ${out ? fxOut(out, outAt) : ''}`
      + ` class="fxptr-line" pathLength="1000" d="M6 9 H ${w - 6}" style="stroke:${color(tone)}"/></svg>`;
  };

  return { arrow, circle, underline };
};

/** 內嵌進 composition 的 <style>。 */
export const POINTER_CSS = `
      /* ===== 視線引導（由 tools/lib/pointers.mjs 產生，不要手改）===== */
      .fxptr-wrap, .fxptr-svg { position: absolute; pointer-events: none; }
      .fxptr-svg { overflow: visible; }

      /* SVG 線條：pathLength="1000" 讓 dasharray/offset 不必管實際長度。
         用 1000 而不是 1，是因為 GSAP 會把 px 值四捨五入成整數（見 fx.mjs 的 draw） */
      .fxptr-line { fill: none; stroke-width: 9; stroke-linecap: round;
                    stroke-dasharray: 1000 1000; stroke-dashoffset: 1000;
                    filter: drop-shadow(0 3px 6px rgba(0,0,0,.35));
                    visibility: hidden; }

      /* 箭頭＝一根桿子(i) + 一個三角頭(b)，用 CSS 畫，不進圖檔 */
      /* 箭頭：SVG 圓頭線條箭頭（顏色用 --c） */
      .fxptr-arrow { position: relative; height: 44px; visibility: hidden; opacity: 0;
                     filter: drop-shadow(0 4px 8px rgba(0,0,0,.3)); }
`;
