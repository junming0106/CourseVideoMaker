// 渲染後補音量：把成品的人聲拉回 -18 dB（verify 的目標 -15~-19 的偏下段），畫面直接複製、只重編音軌。
//
// 用法（在 lessons/<slug>/scripts/ 底下）：node ../../../tools/produce/fix-loudness.mjs <mp4>
//
// 為什麼要有這步：hyperframes 0.8.x 渲染時會把整條混音一致壓低約 2.3 dB（2A2 實測：抽 10 句，
// 配音檔本身 -19.5 dB 上下，成品裡扣掉音樂後一律少 2.1~2.4 dB），人聲因此掉到 -20~-21 dB、驗收不過。
// 壓的是整條，人聲與停頓的差距不變，所以在成品上補一個增益就好，不用重渲染。
// 補完過一道 limiter（上限 -1 dB）避免破音；增益差不到 0.3 dB 就不動檔案。
import { execFileSync } from 'node:child_process';
import { existsSync, renameSync } from 'node:fs';
import { voiceClips, measureVoice } from '../lib/loudness.mjs';

const F = process.argv[2];
if (!F || !existsSync(F)) { console.error('用法：fix-loudness.mjs <mp4>'); process.exit(1); }

const TARGET = -18;
const clips = voiceClips();
if (!clips) throw new Error('找不到這門課的母帶（.courses/<slug>/index.html）或語音——量不到人聲，先跑 --from build');

const v = measureVoice(F, clips);
const gain = Math.round((TARGET - v.db) * 10) / 10;
console.log(`  人聲 ${v.db.toFixed(1)} dB（取 ${v.n} 句）→ 目標 ${TARGET} dB，增益 ${gain >= 0 ? '+' : ''}${gain} dB`);
if (Math.abs(gain) < 0.3) { console.log('  差不到 0.3 dB，不動'); process.exit(0); }

const tmp = F.replace(/\.mp4$/, '.loudness-tmp.mp4');
execFileSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-i', F, '-c:v', 'copy',
  '-af', `volume=${gain}dB,alimiter=limit=0.89:level=false`, '-c:a', 'aac', '-b:a', '192k', tmp]);
renameSync(tmp, F);
console.log(`  已補到 ${F}`);
