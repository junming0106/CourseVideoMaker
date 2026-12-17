// 由 script-data.mjs 產生人類可讀的講稿 markdown。
// 用法：node gen-script-md.mjs <輸出路徑>
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { cfg, here, loadScript } from '../lib/course.mjs';
import { subtitleText } from '../lib/speech.mjs';

const { SEGS, voiceId, speechText } = await loadScript();

// 還沒 build 過就沒有 sfx-cues.json，這時只出講稿、不報總長
const cuesFile = here('sfx-cues.json');
const cues = existsSync(cuesFile) ? JSON.parse(readFileSync(cuesFile, 'utf-8')) : { total: 0, cues: [] };

const voiceDur = {};
for (const who of ['Cooper', 'Max', 'Cora']) {
  const f = here(`voice-durations-${who}.json`);
  if (existsSync(f)) voiceDur[who] = JSON.parse(readFileSync(f, 'utf-8'));
}

const lines = SEGS.flatMap((s) => s.lines);
const quiz = SEGS.filter((s) => s.quiz).length;
const code = SEGS.filter((s) => s.vis.startsWith('code')).length;
const mm = Math.floor(cues.total / 60);
const ss = Math.round(cues.total % 60);

const out = [
  `# ${cfg.title}`,
  '',
  '> 這份文件由 `script-data.mjs` 產生，**請勿手動編輯**。',
  '> 要改講稿請改 `script-data.mjs`，再依序跑 `build-composition.mjs` → `mk-audio-bed.py` → `gen-script-md.mjs`。',
  '',
  `- 目標年級：${cfg.grade}`,
  '- 角色：Cooper ＝ 老師（全程站左側）；Max ＝ 好奇搗蛋的學生；Cora ＝ 貼心附和的學生',
  `- 片頭／片尾：\`assets/acle-opening.mp4\`（各 10 秒）／音樂床：\`${cfg.bgm}\`（音樂 + 音效預混）`,
  `- 總長：${mm} 分 ${ss} 秒／${SEGS.length} 段／${lines.length} 句對白／${quiz} 題練習／${code} 段程式碼展示／${cues.cues.length} 顆音效`,
  '- 節奏：每句停留＝實際語音長度 + 0.05 秒，換人接話間隔 0.2 秒；思考時間一律用 `hold` 明確指定',
  '- 配音：Cooper ＝ 子睿（Classic）／Max ＝ 軒軒（Neo）／Cora ＝ 泡泡（Neo）',
  '- 視覺：**完全不使用 emoji**，一律用 Scratch 官方素材、教案原始程式碼截圖與 CSS 繪製',
  '- ★ 標記的段落 = 展示教案 PPT 上的原始 Scratch 程式截圖，學生照著排',
  '',
];

const english = new Map();
for (const seg of SEGS) {
  if (seg.part) out.push('', `## ${seg.part}`, '');
  out.push(`### ${seg.vis.startsWith('code') ? '★ ' : ''}${seg.title}`, '');
  out.push(`畫面：\`${seg.vis}\`${seg.teach ? '（統一教室背景）' : ''}`);
  for (const ln of seg.lines) {
    const d = voiceDur[ln.who]?.[voiceId(ln.text, ln)];
    const tags = [d ? `${d.toFixed(2)}s` : '無配音', ln.hold ? `停頓 ${ln.hold}s${ln.quiz ? '（出鐘）' : ''}` : null, ln.goal ? '學習目標' : null].filter(Boolean);  // 標出鬧鐘與學習目標，方便審稿
    const sub = subtitleText(ln.text);   // {10|十} 這種行內唸法，字幕只顯示左邊
    out.push(`- **${ln.who}**（${ln.action}）：「${sub}」　\`${tags.join('・')}\``);
    // 字幕與送 TTS 的文字不同時要標出來，方便校對唸法（只差標點、空白的不算）
    const spoken = ln.say ?? speechText(ln.text);
    const bare = (t) => t.replace(/[\p{P}\s]/gu, '');
    if (bare(spoken) !== bare(sub)) out.push(`  - 配音唸法：${spoken}`);
    // 轉換後還留著的英文詞：TTS 可能唸錯，收集起來列在講稿最後給人試聽
    for (const w of spoken.match(/[A-Za-z][A-Za-z0-9]*(?: [A-Za-z][A-Za-z0-9]*)*/g) ?? []) english.set(w, (english.get(w) ?? 0) + 1);
    if (ln.tone || ln.lead) out.push(`  - 配音語氣：${[ln.tone, ln.lead].filter(Boolean).join(' ')}`);
  }
  out.push('');
}

// 唸法校對清單：配音前先試聽這些詞，唸錯的加進 course.json 的 pronounce（或共用的 tools/lib/pronounce.mjs）
if (english.size) {
  out.push('## 配音唸法校對', '', '轉換後仍以英文送進 TTS 的詞（括號是出現次數）。試聽唸錯的，加進 `course.json` 的 `pronounce`：', '');
  out.push([...english].sort((a, b) => b[1] - a[1]).map(([w, n]) => `\`${w}\`（${n}）`).join('、'), '');
}

writeFileSync(process.argv[2], out.join('\n'));
console.log(`已寫出 ${process.argv[2]}（${SEGS.length} 段 / ${lines.length} 句）`);
