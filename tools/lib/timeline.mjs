// 共用時間軸與組裝：每門課 build-composition.mjs 裡「都一樣」的部分抽到這裡。
//
// 課程只需要寫：畫面組件 V（每種 vis 的 HTML）、customJS（客製 GSAP）、額外 CSS。
// 其餘——語音排時間、角色逐格動畫、字幕對話框、等待鬧鐘、音效 cue、HTML 外殼、輸出檔——都由這支處理。
//
// 用法（範例見 tools/templates/build-composition.mjs）：
//   const C = makeComposer({ SEGS, voiceId, scriptsUrl: import.meta.url });
//   const { r2, f2, hit, say, fx, card, arrow, circle, fit, framed, titles, guides, block, img } = C;
//   ... 定義 V、customJS、css ...
//   C.write({ V, customJS, css, compId: '2A6-grade3-7', out: process.argv[2] });
//
// 規則（踩過的坑，理由見 references/composition-rules.md / PIPELINE.md）：
// - 時間一律先 r2 再輸出，否則 toFixed 捨入會讓同軌 clip 重疊
// - 有配音就直接用語音長度排，不跟字數估算取較大值（會留死寂）
// - 角色 clip 排在全屏段落之後、對話框再排在角色之後（DOM 順序＝圖層）
// - 音效不逐顆掛 audio：只輸出 sfx-cues.json，由 mk-audio-bed.py 預混
// - 鬧鐘數字逐個元素顯示，不用 innerText 補間（逐格跳著抓會顯示 0）
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fxRuntimeJS } from './fx.mjs';
import { CARD_CSS, FONT_CSS } from './cards.mjs';
import { SKETCH_DEFS, sketchCss, makeSketchKit, clockHtml, clockTimelineJS, bubbleHtml, bubbleTimelineJS } from './sketch.mjs';
import { POINTER_CSS, makePointers } from './pointers.mjs';
import { makeLayout } from './layout.mjs';
import { subtitleText } from './speech.mjs';

export const r2 = (n) => Math.round(n * 100) / 100;
export const f2 = (n) => r2(n).toFixed(2);

// 節奏參數（有配音時 PER_CHAR／BASE／MIN_LINE 不會用到）
export const RHYTHM = { LEAD: 0.6, LEAD_FIRST: 0.12, TAIL: 1.0, GAP: 0.2, VOICE_PAD: 0.05, PER_CHAR: 0.15, BASE: 1.7, MIN_LINE: 3.0 };

// 改：角色代表色換成柔和的藍／粉／橘（對話框名牌用）
export const CHAR_COLORS = { Cooper: '#5B8DEF', Max: '#F59E3B', Cora: '#F06FA4' };
export const ACTIONS = {
  // 改：Cooper 換成 6 格新版素材，新增 idle（沒講話時自動播）與 listening
  Cooper: ['greeting', 'talking', 'thinking', 'guide_left', 'guide_right', 'goodbye', 'idle', 'listening'],
  // 改：Cora 換成 6 格新版素材，新增 idle／surprised／thinking
  Cora: ['greeting', 'talking', 'listening', 'encourage', 'goodbye', 'idle', 'surprised', 'thinking'],
  // 改：Max 換成 6 格新版素材，新增 idle／listening／surprised／oops
  Max: ['greeting', 'talking', 'thinking', 'eureka', 'goodbye', 'idle', 'listening', 'surprised', 'oops'],
};

// 音效（預混進音樂床）：檔名、長度、設計音量
export const SFX = {
  pop:      { file: 'pop',      dur: 0.16, vol: 0.30 },
  swoosh:   { file: 'swoosh',   dur: 0.34, vol: 0.22 },
  ding:     { file: 'ding',     dur: 0.85, vol: 0.28 },
  tick:     { file: 'tick',     dur: 0.10, vol: 0.18 },
  magic:    { file: 'magic',    dur: 0.70, vol: 0.26 },
  question: { file: 'question', dur: 0.45, vol: 0.30 },
  click:    { file: 'click',    dur: 0.12, vol: 0.34 },
};

const ASSET_ROOT = 'assets/characters';
const BOARD_BG = `<div style="position:absolute;inset:0;background:#1E7A4F url('assets/backgrounds/classroom-board.svg') center/cover no-repeat"></div>`;
const CHAPTER_BG = `<div style="position:absolute;inset:0;background:linear-gradient(135deg,#FF9F1C,#FFBF69 55%,#FFD166)"></div><div class="chapstripes"></div>`;

// 基本樣式：每門課都一樣的部分；課程的 css 接在後面
const BASE_CSS = `
      ${FONT_CSS}
      ${CARD_CSS}
      ${POINTER_CSS}
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: 1920px; height: 1080px; overflow: hidden; background: #000; }
      ${sketchCss()}
      .chapstripes { position: absolute; inset: 0; opacity: .18; background: repeating-linear-gradient(115deg, #fff 0 46px, transparent 46px 120px); }`;

/**
 * @param {object} o
 * @param {Array}  o.SEGS       script-data.mjs 的段落（會被就地加上 start／L／dur）
 * @param {Function} o.voiceId  script-data.mjs 的 voiceId
 * @param {string} o.scriptsUrl 課程 build-composition.mjs 的 import.meta.url
 * @param {string} [o.goalSeg]  學習目標所在段落 id，會檢查開口時間（預設 's04'；設 null 關閉）。
 *                              台詞有 `goal: true` 時以那一句為準，不看 goalSeg
 * @param {number} [o.goalLimit] 學習目標最晚開口秒數（預設 70：開場先打招呼＋寒暄 2~3 輪）
 */
export function makeComposer({ SEGS, voiceId, scriptsUrl, goalSeg = 's04', goalLimit = 70 }) {
  const here = (f) => new URL(f, scriptsUrl);
  const PROJ = new URL('../../../hyperframes-project/', scriptsUrl);
  const CFG = JSON.parse(readFileSync(here('course.json'), 'utf-8'));
  const { LEAD, LEAD_FIRST, TAIL, GAP, VOICE_PAD, PER_CHAR, BASE, MIN_LINE } = RHYTHM;
  const durOf = (t) => r2(Math.max(MIN_LINE, BASE + t.length * PER_CHAR));

  // ---- 預覽：UNTIL_SEG=<段落id> 只做到某一段（音樂床、index.html 都是短的；出全片前要不帶變數重跑）
  if (process.env.UNTIL_SEG) {
    const at = SEGS.findIndex((s) => s.id === process.env.UNTIL_SEG);
    if (at < 0) throw new Error(`UNTIL_SEG 找不到段落：${process.env.UNTIL_SEG}`);
    SEGS.splice(at + 1);
    console.log(`⚠ 預覽模式：只輸出到 ${process.env.UNTIL_SEG}（${SEGS.length} 段）`);
  }

  // ---- 配音長度 → 時間軸
  const voiceDur = {};
  for (const who of Object.keys(ACTIONS)) {
    const f = fileURLToPath(here(`voice-durations-${who}.json`));
    if (existsSync(f)) voiceDur[who] = JSON.parse(readFileSync(f, 'utf-8'));
  }
  // 片頭／片尾：ACLE 開頭影片在最前面與最後面各播一次（新增；預覽模式不放片尾）
  const BRAND_SRC = 'assets/acle-opening.mp4';
  const BRAND = 10.0;   // 實長 10.048 秒，取整避免尾端黑格
  const OUTRO = process.env.UNTIL_SEG ? 0 : BRAND;
  let t = BRAND;
  for (const [si, seg] of SEGS.entries()) {
    seg.start = r2(t);
    let cur = si === 0 ? LEAD_FIRST : (seg.lead ?? LEAD);
    seg.L = seg.lines.map((ln) => {
      const key = voiceId(ln.text, ln);
      const vd = voiceDur[ln.who]?.[key];
      const d = vd ? r2(vd + VOICE_PAD) : durOf(ln.text);
      // text 換成字幕版（{10|十} → 10）：對話框與 say(L, kw) 找台詞都用字幕；雜湊已經用原文算好
      const o = { ...ln, text: subtitleText(ln.text), rel: r2(cur), dur: d, voice: vd ? `${CFG.voiceDir}/${ln.who}/${key}.m4a` : null };
      cur = r2(cur + d + GAP + (ln.hold ?? 0));
      return o;
    });
    seg.dur = r2(cur + (seg.tail ?? TAIL));
    t = r2(t + seg.dur);
  }
  const OUTRO_AT = r2(t);
  const TOTAL = Math.ceil((t + OUTRO) * 10) / 10;

  // 學習目標開口時間：優先找標了 goal: true 的台詞，沒有才用 goalSeg 段落的第一句（改：上限 17.5 → 70 秒）
  const goalSegObj = SEGS.find((s) => s.L.some((l) => l.goal)) ?? (goalSeg && SEGS.find((s) => s.id === goalSeg));
  if (goalSegObj && goalSeg !== null) {
    const goalAt = r2(goalSegObj.start + (goalSegObj.L.find((l) => l.goal) ?? goalSegObj.L[0]).rel - BRAND);   // 從片頭播完起算
    console.log(`學習目標開口時間：片頭後 ${goalAt}s（開場打招呼＋寒暄後切入，容許到 ${goalLimit} 秒）`);
    if (goalAt > goalLimit) { console.error('✖ 學習目標太晚出現，寒暄太長'); process.exitCode = 1; }
  }
  // 鬧鐘只給題目：quiz: true 一定要配 hold ≥ 2，不然學生沒時間想
  for (const seg of SEGS) for (const l of seg.L) {
    if (l.quiz && (l.hold ?? 0) < 2) { console.error(`✖ ${seg.id}「${l.text.slice(0, 16)}」標了 quiz 但 hold < 2`); process.exitCode = 1; }
  }
  // 新增：到 CodeBrainy 做練習／測驗的段落（vis: 'goCodeBrainy'）——台詞要講出按鈕在哪、要停夠久讓學生暫停影片
  const goCB = SEGS.filter((s) => s.vis === 'goCodeBrainy');
  if (!goCB.length && !process.env.UNTIL_SEG) console.warn('⚠ 這堂課沒有 goCodeBrainy 段落：要到 CodeBrainy 練習或測驗的地方，記得請學生點影片上方的按鈕');
  for (const seg of goCB) {
    const t = seg.L.map((l) => l.text).join('');
    if (!/CodeBrainy/.test(t) || !/上方|上面/.test(t)) { console.error(`✖ ${seg.id} 要講出「影片上方的 CodeBrainy 按鈕」`); process.exitCode = 1; }
    if (!seg.L.some((l) => (l.hold ?? 0) >= 4)) { console.error(`✖ ${seg.id} 請學生去 CodeBrainy 的那句要 hold ≥ 4（讓學生暫停影片）`); process.exitCode = 1; }
  }
  const missingVoice = SEGS.flatMap((s) => s.L.filter((l) => !l.voice));
  if (missingVoice.length) console.warn(`⚠ ${missingVoice.length} 句沒有配音檔，時間用字數估算`);

  // ---- 音效：hit(kind, 段內秒數)；組裝時逐段切換 CUR
  const sfxHits = [];
  let CUR = null;
  const hit = (kind, at) => sfxHits.push({ kind, at: r2(CUR.start + at) });

  // ---- 依台詞內容找句子（插句、搬句都不會錯位；找不到當場爆掉）
  const say = (L, kw) => {
    const ln = L.find((l) => l.text.includes(kw));
    if (!ln) throw new Error(`對不到台詞：「${kw}」`);
    return ln;
  };

  // ---- 角色逐格動畫
  const badActions = [];
  const timingOf = (who, action) => {
    if (!ACTIONS[who]?.includes(action)) badActions.push(`${who}.${action}`);
    return JSON.parse(readFileSync(new URL(`${ASSET_ROOT}/${who}/${action}/timing.json`, PROJ), 'utf-8'));
  };
  const kfSrc = (who, action, i) => `${ASSET_ROOT}/${who}/${action}/keyframes/keyframe_0${i + 1}.png`;
  const charLayers = [];
  function charClip(domId, who, action, start, dur, side) {
    const tm = timingOf(who, action);
    const order = tm.keyframe_order_zero_based;
    const step = 1 / tm.fps;
    const switches = [];
    order.forEach((k, i) => { if (i === 0 || k !== order[i - 1]) switches.push({ k, at: r2(i * step) }); });
    // 改：格數依 timing.json 而定（舊素材 4 格、新素材 6 格），不再寫死 4 張
    const ks = [...Array(Math.max(...order) + 1).keys()];
    charLayers.push({ domId, switches, cycle: tm.duration_seconds, start, dur, ks });
    const layers = ks.map((i) =>
      `<div id="${domId}-k${i}" style="position:absolute;inset:0;background:url('${kfSrc(who, action, i)}') center bottom/contain no-repeat"></div>`).join('');
    return `
  <div id="${domId}" class="clip" data-start="${f2(start)}" data-duration="${f2(dur)}" data-track-index="${side === 'left' ? 3 : 4}"
    style="position:absolute;${side === 'left' ? 'left:10px' : 'right:10px'};bottom:0;width:440px;height:440px">${layers}</div>`;
  }
  const charJS = () => charLayers.map((c) => {
    const reps = Math.max(0, Math.ceil(c.dur / c.cycle) - 1);
    const out = [`  {`, `    const sub = gsap.timeline({ repeat: ${reps} });`];
    out.push(`    sub.set([${c.ks.map((i) => `'#${c.domId}-k${i}'`).join(',')}], { autoAlpha: 0 }, 0);`);
    for (const sw of c.switches) {
      const others = c.ks.filter((i) => i !== sw.k);
      out.push(`    sub.set([${others.map((i) => `'#${c.domId}-k${i}'`).join(',')}], { autoAlpha: 0 }, ${sw.at});`);
      out.push(`    sub.set('#${c.domId}-k${sw.k}', { autoAlpha: 1 }, ${sw.at});`);
    }
    const first = c.switches[0].k;
    out.push(`    sub.set([${c.ks.filter((i) => i !== first).map((i) => `'#${c.domId}-k${i}'`).join(',')}], { autoAlpha: 0 }, ${c.cycle});`);
    out.push(`    sub.set('#${c.domId}-k${first}', { autoAlpha: 1 }, ${c.cycle});`);
    out.push(`    tl.add(sub, ${f2(c.start)});`, `  }`);
    return out.join('\n');
  }).join('\n');

  // Cooper 在左側整段常駐；Max／Cora 依連續同動作的台詞合併成一段，在右側出現；再掛每句語音
  const segCharacters = (seg) => {
    if (seg.chapter) return voiceClips(seg);
    // 改：Cooper 不再整段播同一個動作；自己講話時播該句動作，別人講話或停頓時播 idle
    const coop = [];
    let at = 0;
    const push = (action, end) => {
      if (end <= at) return;
      const last = coop.at(-1);
      // 不到 0.5 秒的 idle 空檔會閃一下：段首併進下一個動作（at 不前進），段中／段尾併進前一個動作
      if (action === 'idle' && end - at < 0.5) { if (last) { last.end = end; at = end; } return; }
      if (last && last.action === action) last.end = end; else coop.push({ action, start: at, end });
      at = end;
    };
    for (const ln of seg.L) {
      if (ln.who !== 'Cooper') continue;
      push('idle', ln.rel);
      push(ln.action ?? 'talking', r2(ln.rel + ln.dur + GAP));
    }
    push('idle', seg.dur);
    let html = coop.map((c, i) => charClip(`${seg.id}-cooper${i}`, 'Cooper', c.action, r2(seg.start + c.start), r2(c.end - c.start), 'left')).join('');
    let run = null;
    const runs = [];
    for (const ln of seg.L) {
      if (ln.who === 'Cooper') { run = null; continue; }
      if (run && run.who === ln.who && run.action === ln.action) run.end = r2(ln.rel + ln.dur + GAP);
      else { run = { who: ln.who, action: ln.action, start: ln.rel, end: r2(ln.rel + ln.dur + GAP) }; runs.push(run); }
    }
    runs.forEach((r, i) => { html += charClip(`${seg.id}-side${i}`, r.who, r.action, r2(seg.start + r.start), r2(r.end - r.start), 'right'); });
    return html + voiceClips(seg);
  };
  const voiceClips = (seg) => seg.L.map((ln, i) => !ln.voice ? '' : `
  <audio id="${seg.id}-v${i}" class="clip" data-start="${f2(seg.start + ln.rel)}" data-duration="${f2(ln.dur)}"
    data-track-index="7" src="${ln.voice}" data-volume="1"></audio>`).join('');

  // ---- 等待鬧鐘：只有題目（quiz: true）才出鐘，講完後在黑板正中央倒數（最多 5 秒），每秒滴答、數完一聲鈴
  //      寒暄、跟著操作、抄程式的 hold 只是安靜停頓，不出鐘（改：原本 hold ≥ 2 就出鐘）
  const clocks = [];
  const segClocks = (seg) => seg.chapter ? '' : seg.L.filter((l) => l.quiz && (l.hold ?? 0) >= 2).map((l, k) => {
    const n = Math.min(5, Math.round(l.hold));
    const id = `${seg.id}-clk${k}`;
    const at = r2(seg.start + l.rel + l.dur - 0.15);
    clocks.push({ id, at, n });
    for (let i = 0; i < n; i++) hit('tick', at - seg.start + 0.4 + i);
    hit('ding', at - seg.start + 0.4 + n);
    return clockHtml(id, n);
  }).join('');

  // ---- 字幕對話框：固定在黑板下緣，尖角朝說話的角色
  const bubbles = [];
  const segBubbles = (seg) => (seg.chapter ? [] : seg.L).map((ln, i) => {
    bubbles.push({ sel: `#${seg.id}-b${i}`, at: r2(seg.start + ln.rel), dur: ln.dur });
    return bubbleHtml(`${seg.id}-b${i}`, { who: ln.who, text: ln.text, color: CHAR_COLORS[ln.who] });
  }).join('');

  /**
   * 組裝並寫出 index.html、sfx-cues.json。
   * @param {object} p
   * @param {object} p.V            vis 名稱 → (L, seg) => HTML
   * @param {Function} [p.customJS] (seg) => 該段的客製 GSAP 字串
   * @param {string} [p.css]        課程額外的 CSS
   * @param {string} [p.extraJS]    額外的 timeline 程式（例如截圖淡入淡出），放在對話框之前
   * @param {string} p.compId       composition id
   * @param {string} p.out          輸出 HTML 路徑
   */
  function write({ V, customJS = () => '', css = '', extraJS = '', compId, out }) {
    let clips = '';
    for (const seg of SEGS) {
      CUR = seg;
      if (!V[seg.vis]) throw new Error(`段落 ${seg.id} 的 vis「${seg.vis}」沒有對應的畫面組件`);
      const chars = segCharacters(seg);
      const rings = segClocks(seg);
      const bub = segBubbles(seg);
      clips += `
  <div id="${seg.id}" class="clip" data-start="${f2(seg.start)}" data-duration="${f2(seg.dur)}" data-track-index="1"
    style="position:absolute;inset:0;width:1920px;height:1080px">
    ${seg.chapter ? CHAPTER_BG : BOARD_BG}
    ${V[seg.vis](seg.L, seg)}
    ${rings}
  </div>${chars}
  <div id="${seg.id}-bub" class="clip" data-start="${f2(seg.start)}" data-duration="${f2(seg.dur)}" data-track-index="5"
    style="position:absolute;inset:0;width:1920px;height:1080px;pointer-events:none">${bub}</div>`;
    }
    const extra = typeof extraJS === 'function' ? extraJS() : extraJS;   // 允許延後求值（V 執行時才收集的資料）
    const customAll = SEGS.map(customJS).filter(Boolean).join('\n')
      + '\n' + clocks.map((c) => clockTimelineJS(c, f2)).join('\n');

    const cues = sfxHits
      .filter((h) => h.at >= 0 && h.at + SFX[h.kind].dur < TOTAL)
      .sort((a, b) => a.at - b.at)
      .map((h) => ({ file: SFX[h.kind].file, vol: SFX[h.kind].vol, at: h.at }));
    writeFileSync(fileURLToPath(here('sfx-cues.json')), JSON.stringify({ total: TOTAL, cues }, null, 2));

    const html = `<!doctype html>
<html lang="zh-Hant">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"><\/script>
    <style>${BASE_CSS}${css}</style>
  </head>
  <body>
    ${SKETCH_DEFS}
    <div
      id="root"
      data-composition-id="${compId}"
      data-start="0"
      data-duration="${TOTAL}"
      data-width="1920"
      data-height="1080"
      style="position: relative; width: 1920px; height: 1080px; background: #1E7A4F"
    >
${clips}
      <video id="brand-intro" class="clip" data-start="0" data-duration="${BRAND}" data-track-index="0" data-has-audio="true"
        src="${BRAND_SRC}" style="position:absolute;inset:0;width:1920px;height:1080px;object-fit:cover"></video>
      ${OUTRO ? `<video id="brand-outro" class="clip" data-start="${f2(OUTRO_AT)}" data-duration="${OUTRO}" data-track-index="0" data-has-audio="true"
        src="${BRAND_SRC}" style="position:absolute;inset:0;width:1920px;height:1080px;object-fit:cover"></video>` : ''}
      <audio id="bgm" class="clip" data-start="0" data-duration="${TOTAL}" data-track-index="8"
        src="${CFG.bgm}" data-volume="0.68"></audio>
      <img id="codepro-watermark" class="clip" data-start="${f2(BRAND)}" data-duration="${f2(OUTRO_AT - BRAND)}" data-track-index="9"
        src="assets/codepro_logo_white.webp"
        style="position: absolute; right: 40px; bottom: 40px; width: 160px; height: 50px; opacity: 0.85; z-index: 999" />
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
${extra}
${bubbles.map((bb) => bubbleTimelineJS(bb, f2)).join('\n')}
${fxRuntimeJS()}
${charJS()}
${customAll}
      tl.set('#bgm', { volume: 0 }, 0);
      tl.to('#bgm', { volume: 0.68, duration: 1.5 }, ${f2(BRAND - 0.5)});
      tl.to('#bgm', { volume: 0, duration: 4 }, ${f2(OUTRO_AT - 4.5)});
      window.__timelines['${compId}'] = tl;
    <\/script>
  </body>
</html>
`;
    writeFileSync(out, html);
    if (badActions.length) {
      console.error('無效的角色動作：', [...new Set(badActions)].join('、'));
      process.exitCode = 1;
    }
    const mm = Math.floor(TOTAL / 60), ss = Math.round(TOTAL % 60);
    console.log(`總長 ${TOTAL}s（${mm} 分 ${ss} 秒）／ ${SEGS.length} 段 ／ ${bubbles.length} 句對白 ／ ${cues.length} 顆音效`);
    return { TOTAL, cues };
  }

  // 動畫、字卡、引導、版面工具一起接好，課程直接解構取用
  const kit = makeSketchKit(hit);
  const pointers = makePointers(kit.fx, kit.fxOut);
  const layout = makeLayout({ PROJ, say, card: kit.card, arrow: pointers.arrow, circle: pointers.circle });

  return { CFG, PROJ, SEGS, TOTAL, r2, f2, hit, say, write, here, ...kit, ...pointers, ...layout };
}
