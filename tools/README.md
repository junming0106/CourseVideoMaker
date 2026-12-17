# tools／腳本層

腳本依**用途**分三格，每一格都能單獨拿出來用，不必跑整條產線：

| 目錄 | 什麼時候用 | 能不能單獨用 |
|---|---|---|
| [`analyze/`](#analyze教案分析) | 拿到一份教案，想先知道它在教什麼 | ✅ 完全獨立，只要有 pptx |
| [`produce/`](#produce產製) | 講稿定稿後，把聲音與素材做出來 | ⚠️ 要有課程資料夾（`course.json` + `script-data.mjs`） |
| [`qc/`](#qc品質管控) | 每一關卡住不讓爛東西往下走 | ⚠️ 同上，且各有前置產物 |
| [`lib/`](#lib版面與時間軸模組) | 寫 `build-composition.mjs` 用的共用模組 | ✅ 純模組，`preview-kit.mjs` 可預覽動畫 |
| [`templates/`](#templates) | 新課的 `build-composition.mjs` 範本（`prep-course` 自動複製） | — |
| [`run-pipeline.mjs`](#run-pipelinemjs編排) | 把上面串成一條線 | ✅ 一行跑完 |

**執行位置的鐵則：共用腳本一律 `cd lessons/<slug>/scripts/` 之後再執行。**
課程脈絡完全由 cwd 推導——`lib/course.mjs` 會讀當前目錄的 `course.json` 與 `script-data.mjs`。
在別的地方跑會找不到課，或更糟：讀到另一門課的設定。

**渲染器版本**鎖在 `hyperframes-project/package.json`（`hyperframes@0.7.90`），第一次用先 `cd hyperframes-project && npm ci`。
不裝的話 `npx hyperframes` 會去抓最新版（實測會抓到 0.10.x），渲染結果跟驗證過的不一樣；`run-pipeline` 沒裝會直接擋下。

---

## lib／版面與時間軸模組

新課的 `build-composition.mjs` **只寫畫面**，其他全部交給 `timeline.mjs`：

| 模組 | 負責 |
|---|---|
| `lib/timeline.mjs` | `makeComposer()`：語音長度排時間軸、`UNTIL_SEG` 預覽、學習目標開口秒數檢查、角色逐格動畫、字幕對話框、等待鬧鐘、音效 cue（`sfx-cues.json`）、HTML 外殼、浮水印、背景音樂軌 |
| `lib/layout.mjs` | 版面工具：`img`／`fit`／`place`／`framed`／`cropPlace`（裁切＋座標換算）／`block`（積木依 viewBox 等比）／`art`／`row`／`titles`（標題帶一次一張）／`guides`（引導一次一個） |
| `lib/sketch.mjs` | 手繪教室風：`LAYOUT` 版面常數、SVG 濾鏡、對話框、鬧鐘、收斂過的字卡與動畫（`makeSketchKit`） |
| `lib/fx.mjs` `lib/cards.mjs` `lib/pointers.mjs` | 底層動畫、字卡與字型、圈選／箭頭／底線（`sketch.mjs` 與 `timeline.mjs` 已經包好，課程通常不用直接 import） |

```js
import { SEGS, voiceId } from './script-data.mjs';
import { makeComposer } from '../../../tools/lib/timeline.mjs';

const C = makeComposer({ SEGS, voiceId, scriptsUrl: import.meta.url });
const { f2, say, fx, card, titles, guides, fit, framed, block, img } = C;

const V = {                       // 每種 vis 一個函式：(L, seg) => 中央畫面的 HTML
  shot: (L, seg) => { const im = img(`assets/2A6/raw/${seg.img}`); const r = fit(im, { maxW: 1000 });
    return `${framed(im, r, fx('rise', 0.3))}${guides(L, r, seg.guides)}`; },
};
const customJS = (seg) => '';     // 需要額外 GSAP 的段落
C.write({ V, customJS, css: '', compId: '2A6-grade3-7', out: process.argv[2] });
```

實證：2A1 改用這兩個模組後版面碼從 859 行降到 535 行，整支 25 分 33 秒、397 句的輸出與原版逐字相同
（`sfx-cues.json`、`clip-plan.json` 完全一致；HTML 只差一行 CSS 的位置）。

`makeComposer` 的選項：`goalSeg`（學習目標段落 id，預設 `'s04'`，設 `null` 關閉檢查）、`goalLimit`（預設 70 秒，從片頭播完起算；台詞標 `goal: true` 時以那一句為準）。
片頭／片尾的 ACLE 影片（`assets/acle-opening.mp4`）由 `timeline.mjs` 自動加；鬧鐘只對 `quiz: true` 且 `hold ≥ 2` 的台詞出現。
節奏參數（`LEAD`／`GAP`／`TAIL`⋯）在 `RHYTHM`，要改就改 `timeline.mjs`，全部課程一起受惠。

### 動畫、字卡、引導的規則

規則與理由在 [`references/visual-style.md`](../.claude/skills/teaching-video-pipeline/references/visual-style.md)，這裡只列 API：

- **進場**只有 `pop`（字卡）、`rise`（圖片）、`stamp`（答對、章名）。其他名稱經 `makeSketchKit` 一律當 `pop`。
  `fxOut('fadeOut', 秒)` 離場（必須搭配一個進場）。
- **字卡** `card({ text, tone, size, fx, at, out, outAt })`：一種外形；`tone` 只有 **橘＝重點、藍＝提示、綠＝正確**
  （其他顏色被 `TONE_MAP` 映射掉）；`size` 只有 `sm` 34px／`md` 46px／`lg` 64px。
- **關鍵字** `hi('詞')`：放大 22% ＋ 換色，**一句只標一個**。可覆寫 `hi('詞', { color, scale })`，全片預設改 `HI_DEFAULT`。
- **字型**：`FONT_CSS` 已內嵌（圓體／黑體、字重 800 以上），**不要自己寫 `font-family`**，禁止新細明體、細明體、標楷體。
- **引導** `arrow`（一個小目標）／`circle`（一小群）／`underline`（一行字），座標是 1920×1080 的畫面座標；
  **同一時間只能有一個**。用 `guides(L, rect, items)` 時座標改成圖上百分比、時間綁台詞，前一個自動在後一個出現前離場。

先看效果長什麼樣子：`node tools/preview-kit.mjs` → `./kit-preview.html`，用瀏覽器拖時間軸逐格看。

看影片裡實際用的樣式與素材（字卡、對話框、鬧鐘、圈選箭頭、題目卡、章節卡、CodeBrainy 按鈕、角色動作、積木、圖庫、音效）：`node tools/preview-assets.mjs` → `hyperframes-project/asset-gallery.html`。樣式直接取自 `lib/` 與範本，改了樣式重跑就會同步。

---

## templates

`templates/build-composition.mjs` 是新課的起點，`prep-course.mjs` 會自動複製成 `lessons/<slug>/scripts/build-composition.mjs`
並把 `__SLUG__` 換成課程代號。內建 6 種畫面：`chapter`（章節卡）、`talk`（只有標題字卡）、`shot`（教案截圖＋圈選）、
`quizAB`（二選一，中間留給鬧鐘）、`reviewQ`（一塊積木→猜用途→答案）。
另有 `goCodeBrainy`（請學生點影片上方的 CodeBrainy 按鈕去練習；按鈕圖放 `assets/ui/codebrainy-button.png` 就自動換掉立體按鈕暫代）。不夠就照同樣的形式加。

---

## analyze／教案分析

### `prep-course.mjs`

丟一份教案 pptx 進來，把「動手寫講稿之前」的機械工作一次做完。

```bash
# 快速分析：只想知道這份教案在教什麼，不建任何東西
node tools/analyze/prep-course.mjs ~/Downloads/2A6.pptx --summary-only
#   → ./2A6-教案摘要.md（逐頁文字 + 每張圖的尺寸與長寬比）
#   → 原檔不動、不建資料夾、不抽素材

# 正式開課：建好骨架
node tools/analyze/prep-course.mjs ~/Downloads/2A6.pptx
#   → lessons/2A6/{slides,scripts,output}/
#   → lessons/2A6/scripts/教案摘要.md、course.json、script-data.mjs（骨架）、build-composition.mjs（範本）
#   → hyperframes-project/assets/2A6/raw/（教案裡所有圖片與影片）
```

`[slug]` 可帶第二個參數指定代號，省略時用檔名。只吃英數與 `-_`。

**它刻意不做的事**：寫講稿、設計版面。那兩件要看著教案判斷，不是腳本能生的。

> 尺寸資訊是拿來分辨用途的：寬高比很扁的多半是程式碼截圖，方正的多半是角色圖。

---

## produce／產製

執行順序是硬依賴，不能顛倒（理由見 [PIPELINE.md](../PIPELINE.md)）。

| 腳本 | 吃什麼 | 吐什麼 |
|---|---|---|
| `gen-voice.mjs <角色> [--dry]` | `script-data.mjs`、`.env` 的 `voaiAPI`（voai TTS） | `<voiceDir>/<角色>/<雜湊>.{wav,m4a}`、`voice-durations-<角色>.json` |
| `gen-voice-gemini.mjs <角色>` | 同上，改用 `.env` 的 `GEMINI_API_KEY`、`VOICE_COOPER/MAX/CORA`（備案，見 `references/voice-gemini.md`） | 同上 |
| `gen-script-md.mjs <輸出.md>` | `script-data.mjs`、`voice-durations-*.json` | 人類可讀講稿（含每句實際秒數、配音唸法，最後列出要試聽的英文詞） |
| `mk-bgm.py` | `sfx-cues.json` 的片長 | 輕快背景音樂（接長到片長）；缺音樂時 `run-pipeline` 自動跑 |
| `mk-audio-bed.py` | `course.json` 的 `bgmMusic`、`sfx-cues.json` | `course.json` 的 `bgm`（音樂＋音效預混成一條） |
| `mk-clips.mjs` | build 產生的 `clip-plan.json` | 教案錄影裁區段、變速撐滿段落、靜音；`run-pipeline` 自動跑 |
| `crop-step.py <整頁截圖> <檔名>` | 整頁操作截圖 | `<stepsDir>/<檔名>`（裁成編輯器的 16:9） |
| `crop-code.py <來源> <輸出> <x> <y> <w> <h>` | 整頁截圖 | 單段程式碼圖（四周留白 14px） |
| `measure-code.py <程式碼圖>...` | 程式碼圖 | 紅框的百分比座標（印在終端機，貼進 `build-composition.mjs`） |
| `fix-loudness.mjs <mp4>` | 成品、這門課的母帶 | 補人聲音量（見下方 qc） |
| `mk-click-sfx.py` | — | `assets/sfx/click.wav` |
| `make-doodles.py` | —（種子固定，重跑結果相同） | `assets/doodles/{star,tick,cross}.svg`、`assets/backgrounds/classroom-board.svg` |
| `import-action-sheet.py <角色> <資料夾> [--only a,b] [--dry]` | ChatGPT 動作表（`<角色小寫>-<動作>.png`，透明背景 3×2 共 6 格）；不依賴 cwd | `assets/characters/<角色>/<動作>/keyframes/keyframe_01~06.png`＋`timing.json`；預覽 GIF 寫到 `<資料夾>/_preview/` |

`import-action-sheet.py` 會覆蓋該動作原本的素材（舊版在 git 裡可還原），先用 `--dry` 看檢查結果與 `_preview/` 的 GIF。
它會提醒「起始姿勢不一致」與「新動作還沒登記進 `timeline.mjs` 的 `ACTIONS`」。新動作要自己加進 `ACTIONS` 和 SKILL.md 的動作對照表。

**三個角色的配音一定要串行**（`run-pipeline` 已經這樣跑）：
每支 `gen-voice.mjs` 內部併發 4 條，三個一起就是 12 條打向 TTS API，**掉句是靜默的**——2A4 實測 311 句掉了 52 句，
一行失敗訊息都沒印。檔名是內容雜湊，補跑只會重打缺的那幾句，不會重複計費。

---

## qc／品質管控

三個閘門，**任何一關 FAIL 都不要往下跑**——後面的步驟吃前面的產物，硬跑只會做出對不上的影片。

### `check-questions.py` — 講稿閘門

找出「有停頓、但沒有收尾」的提問。Cooper 問一句、留了 `hold` 秒數給學生想，
下一句卻直接換話題——小孩會停在那裡不知道答案是什麼（實際踩過 7 次）。

```bash
node ../../../tools/produce/gen-script-md.mjs grade3-7.md   # 先產出可讀講稿
python3 ../../../tools/qc/check-questions.py                # 再複查
```

帶做時的確認語（「你也打開了嗎？」）不算問題，寫在 `course.json` 的 `checkIns`。
有問題會 `exit 1` 並列出是哪幾句。

### `check-frames.mjs` — 版面閘門（渲染前）

自動找出每個圈選／箭頭（`circle`／`arrow`／`underline`）的出現時間，各截一格存到 `output/frame-check/`，逐張確認「框有沒有標到重點」。

```bash
node ../../../tools/qc/check-frames.mjs [輸出目錄]
```

**要在 render 之前跑。** 只抽紅框那幾格，2A5 這關就抓到 3 個真錯誤（指向空白處、沒指到目標、被對話框遮住）。
改完重建即可，不用重跑渲染。

> 前置：要先跑過 build；chrome-headless-shell 由 hyperframes 首次 render 時下載。
> 讀的是這門課的母帶 `.courses/<slug>/index.html`，時間軸 id 自動讀回來，暫存檔放 `.frame-check/<slug>/`，兩門課可以同時檢查。

### `verify-output.mjs` — 成品閘門（渲染後）

```bash
node ../../../tools/qc/verify-output.mjs ../output/grade3-7.mp4
```

| 檢查 | 判準 |
|---|---|
| 時長 vs `sfx-cues.json` 的 `total` | 差 ≤ 0.5 秒（超過代表時間軸與影片對不上） |
| 片長下限 | `course.json` 的 `minDuration`（秒）；設 `0` 關閉 |
| 全片峰值 | ≤ 0 dBFS（未破音） |
| 人聲平均 | −15 ~ −19 dB |
| 純音樂停頓 | 比人聲低 ≥ 12 dB |
| 抽 8 格 | 存到 `output/verify-frames/`，章節卡與紅框仍需人目視 |

人聲與停頓的取樣點讀母帶裡的實際語音位置（量法在 `lib/loudness.mjs`）。

### `fix-loudness.mjs` — 渲染後補音量

hyperframes 渲染時會把整條混音壓低約 2.3 dB，人聲會掉到 −20 dB 上下。這支量出成品的人聲，
補增益到 −18 dB（加 limiter 防破音），畫面直接複製、只重編音軌，幾分鐘就好。差不到 0.3 dB 就不動，重跑不會重複加。
`run-pipeline` 的 `loudness` 階段就是跑這支。

---

## lib／其他

`course.mjs` / `course.py`：不直接執行，提供 `cfg`（讀 `course.json`）、
`here()`（課程 `scripts/`）、`proj()`（`hyperframes-project/`）、`loadScript()`（動態載入講稿）。
新增共用腳本時從這裡取路徑，不要自己拼相對路徑。

`loudness.mjs`：`verify-output` 與 `fix-loudness` 共用的量音量方法，兩邊量法才會一致。

`speech.mjs`＋`pronounce.mjs`：字幕 → 配音文字（去停頓標點、唸法字典、數字轉中文讀音、行內 `{字幕|唸法}`）與語音檔名雜湊。
每門課的 `script-data.mjs` 用 `makeSpeech(import.meta.url)` 取得 `speechText`／`voiceId`；課程專屬唸法寫在 `course.json` 的 `pronounce`。規則見 `references/voice.md`「唸法」。

---

## 多門課平行

每開一門課，`prep-course.mjs` 會建一組**只屬於這門課**的東西：

```text
lessons/2A6/{slides,scripts,output}/                 講稿、版面碼、成品
hyperframes-project/assets/2A6/{raw,voice,steps,bgm*.m4a}   這門課的素材與語音
hyperframes-project/.courses/2A6/                    這門課的母帶與渲染目錄（build 產生）
```

每門課的 build 寫進自己的 `.courses/<slug>/index.html`（`assets` 是指回共用素材的符號連結），
lint、render、check-frames、量音量都讀它，所以 **A 課渲染時 B 課可以照常 build、lint、抽格**。
根目錄的 `hyperframes-project/index.html` 只是「最近一次 build」的副本，方便 `snapshot`／`preview` 直接看，會被別門課蓋掉。

> 為什麼不直接在根目錄放 `<slug>.html`：根目錄有兩份帶 `data-composition-id` 的檔案，lint 會報 `multiple_root_compositions`。

要注意的只剩**資源**：兩支渲染同時跑會搶 CPU（各自變慢，總時間不會變短），
所以平行的應該是「A 渲染 ∥ B 寫稿／配音／build／抽格」，不是兩支一起渲染。
配音也一樣：兩門課的 `gen-voice` 不要同時跑（同一組 TTS 額度與速率）。

---

## run-pipeline.mjs／編排

講稿寫完之後，一路跑到 MP4 並驗收。順序寫死，不會跑錯。

```bash
cd lessons/<slug>/scripts
node ../../../tools/run-pipeline.mjs                    # 全跑
node ../../../tools/run-pipeline.mjs --dry              # 只估 TTS 配額
node ../../../tools/run-pipeline.mjs --to lint          # 跑到檢查就停，渲染前先自己看畫面
node ../../../tools/run-pipeline.mjs --from build       # 從某一步接著跑
node ../../../tools/run-pipeline.mjs --preview s12      # 短預覽：只做到段落 s12、草稿畫質 → output/<講稿名>-preview.mp4
```

階段：`voice → build → audio → lint → render → loudness → verify`。`--preview` 預設停在 `loudness`（短片不到片長下限，不跑抽驗）。
`--preview` 之後要出整支片，**不帶 `--preview` 從 build 重跑**（預覽的母帶與音樂床都是短的）。

配音跑完會**比對句數**：三個角色的 `voice-durations-*.json` 少任何一句就中止，
因為往下跑會做出「字幕對不上聲音」的影片。再跑一次只會補缺的那幾句。

渲染參數：`--workers 6`（M3 Pro 實測，見 PIPELINE.md「渲染速度」），預覽另加 `--quality draft`。
