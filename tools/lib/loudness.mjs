// 量成品的人聲與純音樂停頓音量。verify-output（判定）與 fix-loudness（補增益）共用，兩邊量法才會一致。
//
// 取樣點直接讀 build 產生的 .courses/<slug>/index.html（這門課的母帶）裡每句語音的 data-start／data-duration。
// 以前是從講稿用寫死的片頭／段落緩衝重算，版面一改（片頭 10 秒、手繪風的段落間距）就整串偏掉，
// 2A2 量到講話的地方當停頓，回報「停頓比人聲大聲」——實際停頓比人聲低 11.5 dB。
// 母帶每門課一份，別門課 build 不會蓋掉它。
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { cfg, here, proj } from './course.mjs';

// volumedetect 把結果印在 stderr，execFileSync 回傳的是 stdout，一定要用 spawnSync 讀 stderr
export const vol = (F, extra = []) => spawnSync('ffmpeg',
  ['-hide_banner', ...extra, '-i', F, '-af', 'volumedetect', '-f', 'null', '/dev/null'],
  { encoding: 'utf-8' }).stderr ?? '';
export const meanDb = (F, at, dur) =>
  parseFloat(vol(F, ['-ss', String(at), '-t', String(dur)]).match(/mean_volume:\s*(-?[\d.]+)/)?.[1] ?? 'NaN');
export const peakDb = (F) => parseFloat(vol(F).match(/max_volume:\s*(-?[\d.]+)/)?.[1] ?? 'NaN');

const r2 = (n) => Math.round(n * 100) / 100;
// 平均要在功率上算，直接平均 dB 會被安靜的那幾段拉低
const powAvg = (dbs) => 10 * Math.log10(dbs.reduce((a, d) => a + 10 ** (d / 10), 0) / dbs.length);
const spread = (arr, n) => arr.length <= n ? arr : Array.from({ length: n }, (_, i) => arr[Math.floor((i + 0.5) * arr.length / n)]);

// 這門課母帶（.courses/<slug>/index.html，舊課退回根目錄 index.html）裡的語音位置；不是這門課的（或還沒 build）就回 null
export const voiceClips = () => {
  const own = proj('.courses', cfg.slug, 'index.html');
  const INDEX = existsSync(own) ? own : proj('index.html');
  const html = existsSync(INDEX) ? readFileSync(INDEX, 'utf-8') : '';
  const stamp = html.slice(0, 200).match(/<!-- course: ([\w-]+) -->/)?.[1];
  const clips = [...html.matchAll(/data-start="([\d.]+)"\s+data-duration="([\d.]+)"\s+data-track-index="\d+"\s+src="assets\/[^"]+\/voice\//g)]
    .map((m) => ({ s: +m[1], e: +m[1] + +m[2] })).sort((a, b) => a.s - b.s);
  return stamp === cfg.slug && clips.length ? clips : null;
};

// 人聲：挑 ≥3 秒的句子，頭尾各讓 0.2 秒避開換氣與字幕彈出的 pop
export const measureVoice = (F, clips) => {
  const win = spread(clips.filter((c) => c.e - c.s >= 3), 12).map((c) => [r2(c.s + 0.2), r2(c.e - c.s - 0.4)]);
  const dbs = win.map(([at, d]) => meanDb(F, at, d)).filter((n) => Number.isFinite(n));
  return { db: powAvg(dbs), n: dbs.length };
};

// 停頓：兩句之間的空檔，離語音各留 1 秒，再切掉每顆音效本身（實際長度＋0.15 秒尾巴）。
// 這一版的長停頓都是等待鬧鐘，每秒一聲滴答，整段排除的話 2A2 一處都不剩；滴答之間那 0.7 秒就是純音樂
export const measurePauses = (F, clips) => {
  const cues = JSON.parse(readFileSync(here('sfx-cues.json'), 'utf-8')).cues;
  const sfxLen = {};
  const lenOf = (f) => sfxLen[f] ??= parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration',
    '-of', 'csv=p=0', proj('assets', 'sfx', `${f}.wav`)], { encoding: 'utf-8' })) || 1;
  const sfx = cues.map((c) => [c.at - 0.05, c.at + lenOf(c.file) + 0.15]).sort((x, y) => x[0] - y[0]);
  const holes = [];
  for (let i = 0; i + 1 < clips.length; i++) {
    let a = clips[i].e + 1;
    const b = clips[i + 1].s - 1;
    for (const [x, y] of [...sfx.filter(([x, y]) => y > a && x < b), [b, b]]) {
      if (Math.min(x, b) - a >= 0.5) holes.push([r2(a), r2(Math.min(Math.min(x, b) - a, 4))]);
      a = Math.max(a, y);
    }
  }
  if (!holes.length) return null;
  const dbs = spread(holes, 16).map(([at, d]) => meanDb(F, at, d)).filter((n) => Number.isFinite(n));
  return { db: powAvg(dbs), n: dbs.length };
};
