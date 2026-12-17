// 共用版面工具：圖片放置、裁切、積木尺寸、標題帶、圈選序列。
// 從 2A1 抽出，makeComposer() 會自動接好，課程直接從 C 解構取用即可：
//   const { fit, place, framed, cropPlace, block, art, row, titles, guides, img } = C;
//
// 規則（理由見 references/visual-style.md）：
// - 圖片矩形一律用 fit() 算、place()／framed() 放，不要憑感覺寫座標
// - 積木尺寸從 SVG viewBox 換算、全片同一個倍率（BLOCK_UNIT），字級才一致
// - 圈選座標是「圖上的百分比」；裁切過的圖要先用 cropPlace().map() 換算
// - titles()：標題帶一次只出現一張字卡；guides()：同一時間只有一個引導
import { readFileSync } from 'node:fs';
import { LAYOUT } from './sketch.mjs';

export const BLOCK_UNIT = 2.15;
const r2 = (n) => Math.round(n * 100) / 100;

/**
 * @param {object} d
 * @param {URL} d.PROJ           hyperframes-project/ 的 URL
 * @param {Function} d.say       依台詞內容找句子
 * @param {Function} d.card      makeSketchKit() 的 card
 * @param {Function} d.arrow     makePointers() 的 arrow
 * @param {Function} d.circle    makePointers() 的 circle
 */
export function makeLayout({ PROJ, say, card, arrow, circle }) {
  const { TITLE_Y, MID, MAX_H } = LAYOUT;

  // PNG 讀檔頭取尺寸；img(路徑) 回傳 [路徑, 寬, 高]，給 fit／place／cropPlace 用
  const pngDims = (rel) => { const b = readFileSync(new URL(rel, PROJ)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  const img = (rel) => [rel, ...pngDims(rel)];
  const svgBox = (p) => {
    const m = readFileSync(new URL(p, PROJ), 'utf-8').match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    return [Number(m[1]), Number(m[2])];
  };

  // 官方積木 SVG（英文版）：path 是 assets/scratch-blocks/ 底下的檔名（不含 .svg）
  const block = (path, scale = 1, attrs = '', style = '') => {
    const src = `assets/scratch-blocks/${path}.svg`;
    const [w0, h0] = svgBox(src);
    return `<div ${attrs} style="width:${Math.round(w0 * BLOCK_UNIT * scale)}px;height:${Math.round(h0 * BLOCK_UNIT * scale)}px;background:url('${src}') center/contain no-repeat;flex:none;${style}"></div>`;
  };
  const art = (src, w, h, style = '', attrs = '') =>
    `<div ${attrs} style="width:${w}px;height:${h}px;background:url('${src}') center/contain no-repeat;flex:none;${style}"></div>`;

  // 依最大寬高等比縮放，置中於 (cx, cy)
  const fit = ([, iw, ih], { maxW, maxH = MAX_H, cx = MID.cx, cy = MID.cy }) => {
    const s = Math.min(maxW / iw, maxH / ih);
    const w = Math.round(iw * s), h = Math.round(ih * s);
    return { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h };
  };
  const place = (im, rect, attrs = '', style = '') =>
    `<div ${attrs} style="position:absolute;left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px;`
    + `background:url('${im[0]}') center/contain no-repeat;${style}"></div>`;
  // 圖片放進手繪紙卡（rect 是圖本身的範圍，紙卡外擴 12px）
  const framed = (im, rect, attrs = '') =>
    `<div ${attrs} class="sketch paper" style="position:absolute;left:${rect.x - 12}px;top:${rect.y - 12}px;width:${rect.w + 24}px;height:${rect.h + 24}px;visibility:hidden">`
    + `<div style="position:absolute;inset:12px;background:url('${im[0]}') center/contain no-repeat"></div></div>`;
  // 圖上百分比框 [x, y, w, h] → 畫面上的圈選中心與大小
  const pbox = (r, [x, y, w, h], pad = 14) => ({
    x: Math.round(r.x + r.w * (x + w / 2) / 100), y: Math.round(r.y + r.h * (y + h / 2) / 100),
    w: Math.max(64, Math.round(r.w * w / 100) + pad * 2), h: Math.max(48, Math.round(r.h * h / 100) + pad * 2),
  });
  const row = (y, inner, style = '') => `<div class="rowc" style="top:${y}px;${style}">${inner}</div>`;

  // 裁切放置：crop = [x%, y%, w%, h%]（原圖百分比）；map() 把整張圖上的百分比框換成裁切後的框
  const cropPlace = (im, crop, opt, attrs = '') => {
    const [cx, cy, cw, ch] = crop;
    const rect = fit([im[0], im[1] * cw / 100, im[2] * ch / 100], opt);
    const html = `<div ${attrs} class="sketch paper" style="position:absolute;left:${rect.x - 12}px;top:${rect.y - 12}px;width:${rect.w + 24}px;height:${rect.h + 24}px">`
      + `<div style="position:absolute;inset:12px;overflow:hidden;border-radius:6px"><div style="position:absolute;left:${-cx / cw * 100}%;top:${-cy / ch * 100}%;width:${10000 / cw}%;height:${10000 / ch}%;`
      + `background:url('${im[0]}') 0 0/100% 100% no-repeat"></div></div></div>`;
    const map = ([x, y, w, h]) => [(x - cx) * 100 / cw, (y - cy) * 100 / ch, w * 100 / cw, h * 100 / ch];
    return { html, rect, map };
  };

  // 引導序列：依台詞依序出現，前一個在後一個出現前離場
  // items: { kw, k: 'circle'|'arrow', box: [x,y,w,h]（circle）, at: [x,y]（arrow）, dir, len, pad, off }
  const guides = (L, r, items) => items.map((it, i) => {
    const ln = say(L, it.kw);
    const a = r2(ln.rel + (it.off ?? 0.25));
    const nxt = items[i + 1];
    const nextA = nxt ? r2(say(L, nxt.kw).rel + (nxt.off ?? 0.25)) : r2(ln.rel + ln.dur + 0.5);
    const outAt = r2(Math.max(a + 1.3, nextA - 0.12));
    if (it.k === 'arrow') {
      const p = { x: Math.round(r.x + r.w * it.at[0] / 100), y: Math.round(r.y + r.h * it.at[1] / 100) };
      return arrow({ x: p.x, y: p.y, dir: it.dir ?? 'right', at: a, out: 'fadeOut', outAt, len: it.len ?? 120 });
    }
    const b = pbox(r, it.box, it.pad ?? 14);
    return circle({ x: b.x, y: b.y, w: b.w, h: b.h, at: a, out: 'fadeOut', outAt });
  }).join('');

  // 標題帶：一次只出現一張字卡，後出現的取代先出現的。items: { kw, text, label, tone, size, fx, off, keep }（label 是左側分類字，預設依 tone：重點／提示／正確）
  const titles = (L, items) => items.map((it, i) => {
    const a = r2(say(L, it.kw).rel + (it.off ?? 0.2));
    const nxt = items[i + 1];
    const outAt = nxt ? r2(say(L, nxt.kw).rel + (nxt.off ?? 0.2) - 0.05) : null;
    return row(TITLE_Y, card({ text: it.text, label: it.label, tone: it.tone ?? 'orange', size: it.size ?? 'md', fx: it.fx ?? 'pop', at: a,
      ...(outAt && !it.keep ? { out: 'fadeOut', outAt } : {}) }));
  }).join('');

  return { pngDims, img, svgBox, block, art, fit, place, framed, pbox, row, cropPlace, guides, titles };
}
