# 教學影片產線

教案 pptx → 國小 1~6 年級教學動畫影片（1920×1080 MP4：三位角色配音、字幕、程式碼紅框、音效、背景音樂）。

```text
教案 pptx → 逐頁摘要 → 講稿 ★確認 → 配音 → 組畫面 → 音樂床 → 檢查 → 渲染 → 補音量 → MP4
```

規則與必讀文件看 [`CLAUDE.md`](CLAUDE.md)；各階段指令與踩過的坑看 [`PIPELINE.md`](PIPELINE.md)；每支腳本的輸入輸出看 [`tools/README.md`](tools/README.md)。

## 環境

```bash
node -v                                   # 目前在 v24 跑過
ffmpeg -version                           # 音訊轉檔與抽格
python3 -m pip install -r requirements.txt   # Pillow、numpy
cd hyperframes-project && npm ci          # 鎖定版渲染器（第一次）
cp .env.example .env                      # 填配音金鑰：預設 voai，備案 Gemini
```

`.env` 不進版控；`.env.example` 只放欄位名稱，**值一律留空**。
字型用圓體／黑體（`Yuanti TC`、`PingFang TC`、`Microsoft JhengHei`），不要改成明體或楷體。

## 做一堂課

```bash
# ① 先看教案在教什麼（不建資料夾）
node tools/analyze/prep-course.mjs ~/Downloads/2A6.pptx --summary-only

# ② 開課：建 lessons/2A6/、抽素材、產生摘要、複製範本 build-composition.mjs
node tools/analyze/prep-course.mjs ~/Downloads/2A6.pptx

# ③ 讀 lessons/2A6/scripts/教案摘要.md，寫 script-data.mjs（講稿）與各段畫面——給使用者確認後才往下

# ④ 一路跑到 MP4（一律在課程的 scripts/ 底下執行）
cd lessons/2A6/scripts
node ../../../tools/run-pipeline.mjs --dry           # 估配音額度
node ../../../tools/run-pipeline.mjs --preview s12   # 3 分鐘短預覽（草稿畫質）
node ../../../tools/run-pipeline.mjs                 # 整支
```

或直接跟 Claude 說「幫我把 ~/Downloads/2A6.pptx 做成三年級的教學影片」，它會照 `.claude/skills/teaching-video-pipeline/` 的規則做。

**單一事實來源是 `lessons/<slug>/scripts/script-data.mjs`**，一句台詞決定角色、動作、字幕、停頓：

```js
{ who: 'Cooper', action: 'thinking', text: '不按滑鼠時老鼠在哪裡？', hold: 4 }
```

改它就重跑產線，不要手動改產物。

## 目錄

```text
tools/
├── analyze/        教案分析：pptx → 摘要＋課程骨架
├── produce/        配音、背景音樂、音樂床、裁圖、補音量、角色動作表匯入
├── qc/             閘門：提問複查、紅框抽格、成品驗收
├── lib/            共用模組：時間軸（timeline）、版面、字卡與動畫（sketch、fx、cards、pointers）、語音
├── templates/      新課的 build-composition.mjs 範本（prep-course 會複製）
├── run-pipeline.mjs    串起整條產線，順序寫死
├── preview-assets.mjs  素材總覽頁（字卡、對話框、角色動作、積木、音效）
└── preview-kit.mjs     動畫效果預覽頁

.claude/skills/teaching-video-pipeline/   Claude 的產線規則（SKILL.md＋references/）
hyperframes-project/    渲染專案；各課母帶在 .courses/<slug>/（不進版控）
intro-project/          片頭動畫的獨立專案
lessons/<slug>/         每門課一個資料夾（不進版控，各課自行保存）；舊參考課在 git 歷史（見 lessons/README.md）
```

## 共用素材（`hyperframes-project/assets/`）

| 資料夾 | 內容 |
|---|---|
| `characters/` | Cooper 8、Cora 8、Max 9 組動作，每組 keyframes＋timing.json；新增動作見 `references/character-sheets.md` |
| `scratch-blocks/` | Scratch 積木 SVG，依分類 |
| `scratch角色素材/`、`scratch背景素材/` | Scratch 官方角色 338 個、背景 86 張 |
| `sfx/` | pop、ding、swoosh、tick、magic、question、click |
| `acle-opening.mp4` | 片頭／片尾（產線使用中）；根目錄 `ACLE開頭影片.mp4` 是原檔 |

背景音樂不用準備：缺了或比片短時，`run-pipeline` 會用 `mk-bgm.py` 自動合成。
要看素材實際長相：`node tools/preview-assets.mjs`，再用瀏覽器打開 `hyperframes-project/asset-gallery.html`。
