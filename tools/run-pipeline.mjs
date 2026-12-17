// 講稿寫完之後，一路跑到 MP4 並驗收。
//
// 用法（在 lessons/<slug>/scripts/ 底下執行）：
//   node ../../../tools/run-pipeline.mjs            全跑
//   node ../../../tools/run-pipeline.mjs --dry      只估配額，不合成、不渲染
//   node ../../../tools/run-pipeline.mjs --from build   從某一步接著跑
//   node ../../../tools/run-pipeline.mjs --to lint      跑到某一步就停（渲染前先自己看畫面）
//   node ../../../tools/run-pipeline.mjs --preview s07  短預覽：只做到段落 s07、草稿畫質，輸出 <講稿名>-preview.mp4
//
// 順序是硬依賴，不能亂（gen-voice 要先於 build，mk-audio-bed 要後於 build）。
// 任何一步失敗就停——後面的步驟吃前面的產物，硬跑下去只會產出對不上的影片。
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cfg, here, proj, loadScript } from './lib/course.mjs';

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const val = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };

// 短預覽：build 只做到這一段（UNTIL_SEG）、渲染用草稿畫質；片長不到下限，所以預設停在補音量、不跑成品抽驗
const PREVIEW = val('--preview');
if (PREVIEW) process.env.UNTIL_SEG = PREVIEW;

const STAGES = ['voice', 'build', 'audio', 'lint', 'render', 'loudness', 'verify'];
const from = val('--from') ?? 'voice';
const to = val('--to') ?? (PREVIEW ? 'loudness' : 'verify');
if (!STAGES.includes(from) || !STAGES.includes(to)) {
  console.error(`--from/--to 只能是：${STAGES.join(' / ')}`);
  process.exit(1);
}
const want = (s) => STAGES.indexOf(s) >= STAGES.indexOf(from) && STAGES.indexOf(s) <= STAGES.indexOf(to);

// 腳本依用途分三層（analyze／produce／qc）。位置從這支自己算，不靠 cwd——
// cwd 是課程的 scripts/，那裡沒有工具。
const TOOLS = dirname(fileURLToPath(import.meta.url));
const PRODUCE = join(TOOLS, 'produce');
const QC = join(TOOLS, 'qc');
// 每門課的母帶在自己的渲染目錄 hyperframes-project/.courses/<slug>/index.html（assets 用符號連結指回共用素材），
// 渲染就指定這個目錄，所以 A 課渲染時 B 課可以照常 build。
// 不能把 <slug>.html 直接放在專案根目錄：根目錄有兩份 composition，lint 會報 multiple_root_compositions。
// 根目錄的 index.html 只是「最近一次 build」的副本，方便 snapshot／preview 直接看；它會被別門課蓋掉。
const COURSE_DIR = proj('.courses', cfg.slug);
const MASTER = join(COURSE_DIR, 'index.html');
const INDEX = proj('index.html');
// 戳記放在 doctype 的下一行：放在最前面的話，新版 hyperframes lint 會判成「沒有 HTML 外層」（root_composition_missing_html_wrapper）
const STAMP = /<!-- course: ([\w-]+) -->/;

const OUT = join(here(), '..', 'output', `${cfg.scriptMd.replace(/\.md$/, '')}${PREVIEW ? '-preview' : ''}.mp4`);

// 渲染器版本鎖在 hyperframes-project/package.json（0.7.90）。沒裝的話 npx 會去抓最新版，渲染結果跟驗證過的不一樣
if (!existsSync(proj('node_modules', '.bin', 'hyperframes'))) {
  throw new Error('hyperframes-project 還沒安裝渲染器——先 cd hyperframes-project && npm ci（版本鎖在 package.json）');
}

const run = (label, cmd, cmdArgs, opts = {}) => {
  console.log(`\n▶ ${label}`);
  execFileSync(cmd, cmdArgs, { stdio: 'inherit', cwd: here(), ...opts });
};

// ---- 前置檢查：缺東西就早點講，不要跑到一半才炸 ----
for (const f of ['script-data.mjs', 'build-composition.mjs', 'course.json']) {
  if (!existsSync(here(f))) throw new Error(`缺少 ${f}——先寫完講稿與版面再跑這支`);
}
// 純音樂缺了或比片短，不再中止：build 之後會用 mk-bgm.py 自動合成（要先有 sfx-cues.json 才知道片長）

// ---- ① 配音（三個角色一定要串行，併發會靜默掉句） ----
if (want('voice')) {
  for (const who of ['Cooper', 'Max', 'Cora']) {
    run(`配音 ${who}${DRY ? '（估算）' : ''}`, 'node',
      [join(PRODUCE, 'gen-voice.mjs'), who, ...(DRY ? ['--dry'] : [])]);
  }
  if (DRY) { console.log('\n--dry 到此為止。確認配額後拿掉 --dry 再跑。'); process.exit(0); }

  // 句數對不上代表有靜默掉句，這時候往下跑會做出字幕對不上聲音的影片
  const { SEGS, voiceId } = await loadScript();
  let bad = 0;
  for (const who of ['Cooper', 'Max', 'Cora']) {
    const f = here(`voice-durations-${who}.json`);
    if (!existsSync(f)) throw new Error(`缺 voice-durations-${who}.json——配音沒跑完`);
    const have = new Set(Object.keys(JSON.parse(readFileSync(f, 'utf-8'))));
    const need = new Set(SEGS.flatMap((s) => s.lines).filter((l) => l.who === who).map((l) => voiceId(l.text, l)));
    const miss = [...need].filter((k) => !have.has(k));
    if (miss.length) { console.error(`✗ ${who} 少了 ${miss.length} 句語音`); bad += miss.length; }
  }
  if (bad) throw new Error(`共 ${bad} 句沒有語音——再跑一次 run-pipeline 會只補這幾句`);
  console.log('✓ 三個角色的語音句數都對得上');
}

// ---- ② 組建 → ③ 音樂床 ----
// 母帶寫進這門課的渲染目錄（渲染、lint、抽格、量音量都讀它，別門課 build 蓋不掉），再複製一份到根目錄 index.html
if (want('build')) {
  mkdirSync(COURSE_DIR, { recursive: true });
  for (const f of ['hyperframes.json', 'meta.json']) copyFileSync(proj(f), join(COURSE_DIR, f));
  if (!existsSync(join(COURSE_DIR, 'assets'))) symlinkSync('../../assets', join(COURSE_DIR, 'assets'));
  run('組建 composition', 'node', [here('build-composition.mjs'), MASTER]);
  writeFileSync(MASTER, readFileSync(MASTER, 'utf-8').replace(/^(<!doctype html>\n)?/i, (d) => `${d}<!-- course: ${cfg.slug} -->\n`));
  copyFileSync(MASTER, INDEX);
  // 教案附的螢幕錄影要變速到剛好撐滿段落；每段需要的秒數是 build 才算得出來的（clip-plan.json）
  run('錄影變速（有 clip-plan.json 才做事）', 'node', [join(PRODUCE, 'mk-clips.mjs')]);
}
if (want('audio')) {
  // 純音樂要比片長更長，否則後面整段沒有音樂（而且是靜默的）。缺或不夠長就自己合成一段。
  const total = JSON.parse(readFileSync(here('sfx-cues.json'), 'utf-8')).total;
  let have = 0;
  if (existsSync(proj(cfg.bgmMusic))) {
    have = parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', proj(cfg.bgmMusic)], { encoding: 'utf-8' }));
  }
  if (have < total + 1) run(`合成背景音樂（現有 ${have.toFixed(0)} 秒，需要 ${Math.ceil(total)} 秒以上）`, 'python3', [join(PRODUCE, 'mk-bgm.py')]);
  run('混音樂床 + 音效', 'python3', [join(PRODUCE, 'mk-audio-bed.py')]);
}

// ---- ④ 檢查 ----
if (want('lint')) {
  if (!existsSync(MASTER)) throw new Error(`還沒有 .courses/${cfg.slug}/index.html——先跑 --from build`);
  run('lint', 'npx', ['hyperframes', 'lint', join('.courses', cfg.slug)], { cwd: proj() });
  run('提問四拍複查', 'node', [join(PRODUCE, 'gen-script-md.mjs'), cfg.scriptMd]);
  run('', 'python3', [join(QC, 'check-questions.py')]);
}

// ---- ⑤ 渲染（元素多，逾時要放大，否則導覽會被 10 秒上限打斷） ----
// --workers 6：M3 Pro 實測 6 與 8 一樣快（自動只開 4，慢 25%），6 比較省記憶體。
// 預覽加 --quality draft：再快約 15%，字幕與線條肉眼看不出差別。實測數字見 PIPELINE.md「渲染速度」。
if (want('render')) {
  if (!existsSync(MASTER)) throw new Error(`還沒有 .courses/${cfg.slug}/index.html——先跑 --from build`);
  run(`渲染 MP4${PREVIEW ? '（短預覽，草稿畫質）' : '（25 分鐘的片約 15 分鐘）'}`, 'npx',
    ['hyperframes', 'render', join('.courses', cfg.slug), '--workers', '6', ...(PREVIEW ? ['--quality', 'draft'] : []),
      '--browser-timeout', '180', '--fps', '30', '-o', OUT],
    {
      cwd: proj(),
      // FFMPEG_*：渲染器混音預設 5 分鐘、編碼 10 分鐘就逾時；400 句語音的 26 分鐘長片混音要十幾分鐘，
      // 不放大會在「Processing audio tracks」失敗（2A1 四年級版踩到，預覽只有 61 句所以沒事）。
      env: { ...process.env, PRODUCER_PAGE_NAVIGATION_TIMEOUT_MS: '180000', PRODUCER_PLAYER_READY_TIMEOUT_MS: '180000',
        FFMPEG_PROCESS_TIMEOUT_MS: '7200000', FFMPEG_ENCODE_TIMEOUT_MS: '7200000', FFMPEG_STREAMING_TIMEOUT_MS: '7200000' },
    });
}

// ---- ⑥ 補音量（渲染器會把整條混音壓低約 2.3 dB，見 fix-loudness.mjs；重跑不會重複加） ----
if (want('loudness')) {
  run('補音量', 'node', [join(PRODUCE, 'fix-loudness.mjs'), OUT]);
}

// ---- ⑦ 成品抽驗 ----
if (want('verify')) run('成品抽驗', 'node', [join(QC, 'verify-output.mjs'), OUT]);

console.log('\n✅ 完成');
