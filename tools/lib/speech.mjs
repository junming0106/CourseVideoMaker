// 配音文字：字幕（text）→ 送進 TTS 的文字（speechText），以及語音檔名雜湊（voiceId）。
// 以前每門課的 script-data.mjs 各複製一份，改了規則不會回流；現在統一從這裡產生：
//   export const { speechText, voiceId } = makeSpeech(import.meta.url);
//
// 轉換順序：去掉會讓 TTS 停頓的標點 → 唸法字典（共用 PRONOUNCE ＋ course.json 的 pronounce）→ 數字轉中文讀音。
// 自動規則轉錯時，三種層級的手動指定（由小到大）：
//   行內  text: 'repeat {10|十} 次'   字幕顯示「10」、配音唸「十」，括號內不再經過自動規則
//   課程  course.json 的 "pronounce": { "詞": "唸法" }
//   整句  台詞寫 say: '…'，整句改唸 say，不經過任何轉換
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PRONOUNCE } from './pronounce.mjs';

const DIGIT = '零一二三四五六七八九';

// 0~9999 的整數 → 中文讀音（10 → 十、15 → 十五、105 → 一百零五、2000 → 兩千）
const intToZh = (n) => {
  if (n < 10) return DIGIT[n];
  if (n < 20) return '十' + (n % 10 ? DIGIT[n % 10] : '');
  const units = [[1000, '千'], [100, '百'], [10, '十']];
  let out = '', zero = false;
  for (const [u, name] of units) {
    const d = Math.floor(n / u) % 10;
    if (d) {
      if (zero) out += '零';
      out += (d === 2 && u >= 100 ? '兩' : DIGIT[d]) + name;
      zero = false;
    } else if (out) zero = true;
  }
  const last = n % 10;
  if (last) out += (zero ? '零' : '') + DIGIT[last];
  return out;
};

// 量詞前的 2 唸「兩」（2 次 → 兩次）；積木數值、座標等其他地方唸「二」
const LIANG_BEFORE = /^\s*(次|步|個|隻|張|塊|秒|分鐘|格|條|種|下|圈|遍)/;

/** 字串裡獨立的阿拉伯數字 → 中文讀音。黏在英文字母後面的（Sprite1、Cat2）不動，那是名字。 */
export const numToZh = (t) => t.replace(/(^|[^A-Za-z0-9.])(-?)(\d+)(?:\.(\d+))?(?![A-Za-z0-9])/g, (m, pre, neg, int, dec, off, s) => {
  const n = Number(int);
  if (n > 9999) return m;                                   // 太大的數字照原樣，交給 TTS
  const after = s.slice(off + m.length);
  let zh = n === 2 && !dec && LIANG_BEFORE.test(after) ? '兩' : intToZh(n);
  if (dec) zh += '點' + [...dec].map((d) => DIGIT[d]).join('');
  return pre + (neg ? '負' : '') + zh;
});

const cleanPunct = (t) => t
  .replace(/[「」『』（）《》〈〉]/g, '')   // 引號會讓 TTS 在中間硬停一拍
  .replace(/＿+/g, '什麼')                  // 填空底線唸不出來，改成疑問詞
  .replace(/[—–]+/g, '，')                  // 破折號改成短停頓
  .replace(/[…⋯]+/g, '，')                  // 刪節號同上
  .replace(/，{2,}/g, '，')
  .replace(/[。，、]+$/, '')                 // 句尾句號會拖出一段長尾音
  .trim();

// 長的詞先換，避免「if on edge, bounce」被「bounce」先吃掉一半；
// 英文開頭／結尾的詞要整字比對，字典裡的 move 才不會把 remove 也換掉
const esc = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const applyDict = (t, dict) => Object.keys(dict).sort((a, b) => b.length - a.length).reduce((s, k) => {
  const re = new RegExp(`${/^[A-Za-z0-9]/.test(k) ? '(?<![A-Za-z0-9])' : ''}${esc(k)}${/[A-Za-z0-9]$/.test(k) ? '(?![A-Za-z0-9])' : ''}`, 'g');
  return s.replace(re, () => dict[k]);
}, t);

// 行內指定 {字幕|唸法}
const INLINE = /\{([^{}|]*)\|([^{}]*)\}/g;
/** 字幕要顯示的文字：{10|十} → 10。build、可讀講稿都用這個 */
export const subtitleText = (t) => t.replace(INLINE, '$1');

/**
 * @param {string} scriptUrl  課程 script-data.mjs 的 import.meta.url（用來找同目錄的 course.json）
 * @returns {{ speechText: (t: string) => string, voiceId: (t: string, ln?: object) => string, dict: object }}
 */
export function makeSpeech(scriptUrl) {
  const cfg = JSON.parse(readFileSync(new URL('course.json', scriptUrl), 'utf-8'));
  const dict = { ...PRONOUNCE, ...(cfg.pronounce ?? {}) };
  // 行內指定的部分原樣保留，其餘片段才套字典與數字規則
  const auto = (piece) => numToZh(applyDict(piece, dict));
  const speechText = (t) => {
    let out = '', last = 0;
    for (const m of t.matchAll(INLINE)) { out += auto(t.slice(last, m.index)) + m[2]; last = m.index + m[0].length; }
    return cleanPunct(out + auto(t.slice(last)));
  };
  // 檔名＝實際唸的內容＋語氣欄位的雜湊：改字典、改 say、改 tone／lead 都會重配那一句，其他句沿用快取
  const voiceId = (t, ln = {}) => createHash('sha1')
    .update((ln.say ?? speechText(t)) + (ln.lead ? '|lead:' + ln.lead : '') + (ln.tone ? '|tone:' + ln.tone : ''))
    .digest('hex').slice(0, 10);
  return { speechText, voiceId, dict };
}
