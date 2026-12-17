---
name: teaching-video-pipeline
description: 將國小教案投影片轉化為 1~6 年級教學動畫短片的完整產線。當使用者提供教案 PDF/PPTX 並要求做成教學影片、或說「幫我把這堂課做成 O 年級的教學影片」時使用。用 HyperFrames CLI 渲染動畫、voai TTS 配三個角色的音，並依年級調整口語講稿難度。
---

# 教學動畫影片產線

把教案投影片轉成國小 1~6 年級的口語講稿，再用 HyperFrames 組出動畫短片。
**這份只放「每次都要遵守的規則」和「去哪裡找細節」**；細節依階段拆在 references，用到才讀。

## 什麼時候讀哪一份

| 文件 | 什麼時候讀 |
|---|---|
| [`references/teaching-rhythm.md`](references/teaching-rhythm.md) | **寫講稿前** — 課程骨架、段落切分、概念→實作交錯、**到 CodeBrainy 練習要請學生點影片上方按鈕**、等待秒數、提問四拍法則 |
| [`references/voice.md`](references/voice.md) | **寫講稿／改台詞前** — 字幕與語音分開、**唸法（數字、專有名詞、積木名）**、內容雜湊檔名、配音流程與額度 |
| [`references/visual-style.md`](references/visual-style.md) | **組畫面前** — 三層版面、手繪風格、字卡收斂、等待鬧鐘、背景音樂、檢查流程。**每一條都是使用者退稿過的** |
| [`references/composition-rules.md`](references/composition-rules.md) | **寫 `build-composition.mjs` 時** — 程式截圖、角色素材、章節卡、真實截圖、圈選、複習題、積木尺寸、音效、lint 錯誤 |
| [`references/agent-orchestration.md`](references/agent-orchestration.md) | **開工前** — 哪些開 Agent、兩個閘門的判定與重試上限、什麼可以平行 |
| [`references/codebrainy-capture.md`](references/codebrainy-capture.md) | **實機補素材前** — CodeBrainy 練習場的網址、16:9 尺寸、疊積木 API、裁切與命名 |
| [`references/character-sheets.md`](references/character-sheets.md) | **新增或重做角色動作時** — ChatGPT 動作表 prompt、檔名、`import-action-sheet.py` 流程、哪些圖要重生 |
| [`references/voice-gemini.md`](references/voice-gemini.md) | **voai 不能用、要換 Gemini TTS 時** — 額度限制、`tone`／`lead` 語氣欄位 |
| [`PIPELINE.md`](../../../PIPELINE.md) | 執行時 — 八個階段、踩過的坑、**渲染速度實測** |
| [`tools/README.md`](../../../tools/README.md) | 每支腳本吃什麼吐什麼、共用模組 API |

> **參考範例課已從工作目錄移除**（2A1 手繪風、2A4 實機拍攝、2A5 結構最完整）。要看原始碼用 git 取回：
> `git show f425ad6:lessons/_reference-2A1/scripts/build-composition.mjs`（換成 `_reference-2A4`／`_reference-2A5` 與其他檔名同理）。
> 新課**不要從參考課複製版面碼**——`prep-course` 產生的範本已經接好共用模組，2A1 的 859 行在新架構下只要 535 行。

## 流程

```text
① prep-course 讀教案 → ② 寫講稿 → ③ ★講稿審核閘門（≤3 次）→ 給使用者確認
→ ④ 素材 ∥ 配音 → ⑤ build → ⑥ ★抽格閘門（≤2 次）→ 3 分鐘短預覽給使用者確認 → ⑦ 渲染整支 → ⑧ 成品抽驗
```

| 步驟 | 指令（課程的 `scripts/` 底下執行，① 除外） | 產出 |
|---|---|---|
| ① 讀教案 | `node tools/analyze/prep-course.mjs <教案.pptx> [slug]`（專案根目錄） | `教案摘要.md`、`course.json`、`script-data.mjs` 骨架、`build-composition.mjs` 範本、`assets/<slug>/raw/` |
| ② 寫講稿 | 編輯 `script-data.mjs`（讀過 `教案摘要.md` 並**用 Read 逐張看過教案圖片**） | 單一事實來源 |
| ③ 審核 | `node ../../../tools/produce/gen-script-md.mjs grade3-7.md && python3 ../../../tools/qc/check-questions.py`，再開 Agent B | `grade3-7.md`（產物，勿手改） |
| ④ 配音 | `node ../../../tools/run-pipeline.mjs --dry` 估額度 → `--to voice` | 語音與 `voice-durations-*.json` |
| ⑤ build | 寫 `build-composition.mjs` 的 `V`／`customJS` → `run-pipeline.mjs --from build --to lint` | `.courses/<slug>/index.html`、音樂床 |
| ⑥ 抽格 | `node ../../../tools/qc/check-frames.mjs`，再開 Agent C | `output/frame-check/*.png` |
| 預覽 | `node ../../../tools/run-pipeline.mjs --preview <段落id> --from build`（草稿畫質，約 1 分半） | `output/<講稿名>-preview.mp4` |
| ⑦⑧ 整支 | `node ../../../tools/run-pipeline.mjs --from build`（25 分鐘的片約 15 分鐘） | `output/<講稿名>.mp4`、抽驗報告 |

**硬規則**（專案 `CLAUDE.md` 的六件事，這裡只列跟流程有關的）：

- 講稿沒給使用者確認過，**不要開始組動畫**；短預覽沒給使用者看過，**不要渲染整支**。
- 順序 `配音 → build → 音樂床 → lint → render → 補音量` 是硬依賴，用 `run-pipeline.mjs` 跑就不會錯。
- 三個角色配音串行（`run-pipeline` 已經這樣跑）；兩門課的配音也不要同時跑。
- 說「符合規範」之前用實際數字驗證（build 會印學習目標開口秒數、總長、句數）。

**提升產能的做法**：每門課的母帶在自己的 `hyperframes-project/.courses/<slug>/`，互不覆蓋。
**A 課渲染的那 15 分鐘，拿去做 B 課的寫稿、配音、build、抽格**；不要兩支渲染同時跑（搶 CPU，總時間不變）。

## 資料夾慣例

```text
lessons/<slug>/
├── slides/       教案原檔（唯讀）
├── scripts/      course.json、script-data.mjs ★、build-composition.mjs ★、grade3-7.md（產物）、voice-durations-*.json、sfx-cues.json
└── output/       成品 mp4、預覽、frame-check/、verify-frames/
hyperframes-project/
├── assets/<slug>/          這門課的素材、語音、音樂
└── .courses/<slug>/        這門課的母帶與渲染目錄（build 產生，assets 是指回共用素材的符號連結）
```

★ 是每門課要自己寫的。`<slug>` 用英數短代號（例如 `2A6`），不要用中文空白。
講稿一份（`course.json` 的 `scriptMd`，預設 `grade3-7.md`），觀眾是小三到國一。
**改講稿只改 `script-data.mjs`**，重跑產線就能重建影片；`grade3-7.md` 是產物，手改會跟影片對不上。

## 寫講稿（步驟 ②）

這是本 skill 的核心價值，不是逐字照唸投影片文字，而是「教學轉譯」。

### 觀眾：小三到國一（以小五、小六為基準）

一份講稿涵蓋 9~13 歲，語氣抓中間：術語可以用，但第一次出現要配一句白話；可以講「為什麼」；
稱呼用「大家」「同學」，不要「小朋友」、疊字、娃娃腔。完整規則見 [`references/teaching-rhythm.md`](references/teaching-rhythm.md) 第八節。

### 旁白對話風格（每支影片都要遵守）

- **角色定位固定**：Cooper 扮演「老師」主角，Cora 和 Max 是配角（學生/助教），三人「一搭一唱」對話推進教學——配角負責發問、猜錯、驚呼、附和，老師負責引導與解答。不要讓單一角色從頭講到尾變成單純教課。
- **課程要有趣**：以對話情境帶出知識點，不是照唸投影片。配角可以搞笑、猜錯讓老師糾正，但**猜錯要是這個年紀真的會有的合理誤解，提問要是學生真的會好奇的事，不要裝呆、明知故問**（使用者回報「Max 有些問題問得太呆」，見 teaching-rhythm.md 第五節）。
- **每個程式概念都要配一個生活化的生動例子**，先問學生、再用具體物品比喻、最後收斂回術語。範例（變數）：「大家玩遊戲的時候，分數、金幣、血量是記在哪裡的？其實遊戲裡有很多個箱子，每個箱子貼一個名字，分數放分數的箱子、金幣放金幣的箱子……這種有名字、可以存東西的箱子，就叫做變數。」
- **畫面要有動畫，但要收斂**：對話用「對話框」呈現（固定在黑板下緣的字幕帶）、答對時蓋章、圖片從下方升起、字卡彈出。**進場動畫只用 `pop`／`rise`／`stamp` 三種，字卡只有橘／藍／綠三種顏色、一種外形**，避免靜態字卡但也不要什麼都飛——2A5 那種十幾種卡片＋十幾種動畫，使用者看了回報「畫面太凌亂」。完整規則見 [`references/visual-style.md`](references/visual-style.md)。
- **視覺風格要符合小學生喜好**：色彩鮮明（高飽和、活潑配色），圖卡與大字都要搭配動畫進場，不要沉悶的商務風。
- **嚴禁使用 emoji 當畫面元素**。畫面上的每個東西都要是：
  1. `assets/scratch角色素材/`（338 個 Scratch 官方角色：貓 043_Cat_2、老鼠 162_Mouse1、樹 232_Trees、麵包 029_Bread、鈴鐺 025_Bell、星星 217_Star、綠旗 114_Green_Flag、停止 219_Stop、氣球 015_Balloon1、禮物 107_Gift⋯⋯）
  2. `assets/scratch背景素材/`（86 張官方背景：樹林長椅 082_Woods_And_Bench、黑板 020_Chalkboard 等）
  3. `assets/scratch-blocks/` 官方積木 SVG
  4. 以上都沒有的（對話框、流程圖、收納箱、滑鼠游標、倒數圈、紅綠燈、跑道、勾／叉、分數板、想像雲朵⋯⋯）用 **CSS 精細繪製**，要畫得精美，不要草率的色塊
- **講解程式積木時**，直接調用官方積木 SVG，不要自己畫積木；積木寬度要夠大（1920 畫布下建議 300px 以上），否則積木上的字看不清楚。
- **但只要積木上帶「變數名」就不能用通用 SVG**。`data_setvariableto`／`data_changevariableby`／`data_variable` 上面寫的是 `my variable`、`score`，不是課程的變數名，學生在自己螢幕上對不起來。改用教案原始截圖，或從教案的程式截圖裁出那一塊。萬不得已要改 SVG 文字，**比對一定要用 `\s`**——Scratch 匯出的空白是 U+00A0，`'my variable'` 字串比對必定靜默失敗（結果是寬度被改、文字沒換，畫面上出現被裁掉的「ny variabl」）。
- **Scratch 角色 SVG 的長寬比差很多，不要塞進正方形容器**。貓咪（`043_Cat_2`）是 133×72 的橫長形，放進 170×170 的框再 `contain`，只會用到中間一條、看起來縮成一個小點。一律從 SVG 的 `width`／`height` 屬性換算容器尺寸（`width = height × w0/h0`），放進卡片後再用 snapshot 確認一次。
- **講解程式原理／學術內容的段落用統一背景**：用一張生成的教學背景圖（存於 `hyperframes-project/assets/backgrounds/`）跨段落、跨影片重複使用，維持「上課中」的一致感；開場、遊戲展示等情境段落才換情境背景。

### 片長與節奏

> **📐 完整的上課節奏標準見 [`references/teaching-rhythm.md`](references/teaching-rhythm.md)**
> —— 課程骨架、段落切分、「概念→立刻操作」的交錯結構、等待學生的秒數分級、
> 提問四拍法則、檢查點設計、易錯點的正面處理。寫講稿前先讀那份。

- 一堂課的教學影片**目標 15 分鐘以上**。時長要靠「內容」撐，不是把字幕停久——把每句停到 5 秒只會讓畫面看起來卡住。
- 撐長度的正確做法：把操作步驟拆細（怎麼找角色、怎麼拖積木、按綠旗執行）、每個概念多給一個生活例子、演示段落實際演完（調數字比快慢、真的追到加分）、**每個大段落後面放一題練習題**。
- 練習題要有真正的**思考時間**：題目講完後畫面倒數 5 秒（複習題 3~4 秒）再公布答案，不要一問完就揭曉。
- 帶做型段落（例如呼吸法）要留完整的帶做秒數，並做滿兩輪。
- **有配音時，每句停留一律用實際語音長度**（`voice-durations-<角色>.json`），不要用字數估算——估算會讓字幕跟聲音對不上。參數：語音長度 + 0.05 秒安全邊界，換人接話間隔 0.2 秒。
- 字數估算公式只在「還沒配音」的草稿階段用：每句 `1.7 + 0.15 × 字數` 秒（最短 3 秒）。
- 實際量測（2A5）：60 段 / 352 句 / 75 處停頓 ≈ **24 分鐘**。其中 9 段是實作示範。


### 講稿格式

每個 `scripts/gradeN.md` 用以下結構，逐段撰寫（每段對應一小段動畫，建議每段 5~15 秒）。一段內可有多位角色對話，每句對白標明角色與動作：

```markdown
## 段落 1（對應投影片 p.1）
對白：
  - Cooper（thinking）：「為什麼你的貓咪，怎麼點都不會動？」
  - Max（thinking）：「我按了好多下都沒反應耶！」
字幕分段：
  - 為什麼你的貓咪
  - 怎麼點都不會動？
  - 我按了好多下都沒反應耶！
畫面提示：痛點字卡 `card({ text: '怎麼點都不會動？', tone: 'orange', size: 'lg', fx: 'pop', at: 0 })`；Max 頭上冒出問號
```

> **片頭與片尾都是 ACLE 開頭影片（10 秒，`timeline.mjs` 自動加）。開場：三個角色先打招呼 → 2~3 輪跟今天主題有關的寒暄（停 1 秒、不出鐘）→「今天我們就要來製作⋯⋯」＋播成品 → 痛點 → 學習目標（70 秒內開口）。結尾：複習 → 回扣痛點 → 總結 2~3 件事 → 三個角色道別。**
> 使用者回報原本「一句問候就切入」非常突兀、寒暄跟課程無關又轉得生硬。範例與規則見 [`references/teaching-rhythm.md`](references/teaching-rhythm.md)（一之二、七之二）。

- 「動作」欄位只能填下方「角色動作對照表」裡的動作名稱，不要發明不存在的動作（`timeline.mjs` 會擋下並 `exitCode = 1`）。
- **每個觀念都要有一句直接問螢幕前學生的話，由 Max／Cora 接著回答。停頓分三種，只有題目出鐘**：
  題目（練習題、複習題、猜猜看、回扣開場問題）寫 `hold: 3~5, quiz: true`，黑板正中央出鬧鐘；
  動手（跟著操作、抄程式、程式總檢查）只寫 `hold: 4~6`，安靜停、不出鐘；寒暄與一般問話 `hold: 1` 或不停，交給夥伴回答。
  使用者回報「時鐘只有詢問題目才要彈出」「角色問自己夥伴話也變得會停頓」。規則見 teaching-rhythm.md 第四節。
- **所有角色的程式講解完、播完整專題之前，加「程式總檢查」**：一個角色一頁（`vis: 'codeCheck'`），太長拆第 2 頁，讓學生對照自己有沒有寫對（teaching-rhythm.md 六之二）。
- 講稿先產出後，**跟使用者確認內容是否符合該年級程度**，通過後才進入步驟 ④。


## 角色動作對照表

角色素材在 `hyperframes-project/assets/characters/`（v3_Anchored 版）；素材的坑與逐格動畫原理見 `composition-rules.md`「角色素材」。
三個角色都已換成 6 格版（ChatGPT 動作表切成，2026-12）。新增或重做動作見 `references/character-sheets.md`。

Cooper 的動作只在他**自己那句台詞**期間播；別人講話、`hold` 停頓時自動播 `idle`（`timeline.mjs` 處理），講稿不用寫 idle。

| 角色 | action 值 | 中文 | 時長(秒) | 適合用途 |
|---|---|---|---|---|
| Cooper | greeting | 打招呼 | 1.5 | 開場 |
| Cooper | thinking | 思考 | 2.0 | 提出問題、停頓思考 |
| Cooper | guide_left | 向左指導 | 2.0 | 指向左側畫面重點 |
| Cooper | guide_right | 向右指導 | 2.0 | 指向右側畫面重點 |
| Cooper | talking | 說話嘴型 | 1.5 | 一般講解 |
| Cooper | goodbye | 再見揮手 | 2.0 | 結尾 |
| Cooper | listening | 聆聽點頭 | 2.0 | 回應/附和 |
| Cooper | idle | 待機呼吸眨眼 | 2.5 | 自動補位，不用手寫 |
| Cora | greeting | 打招呼 | 1.5 | 開場 |
| Cora | listening | 聆聽點頭 | 2.0 | 回應/附和 |
| Cora | encourage | 鼓勵比讚 | 2.0 | 鼓勵、稱讚學生 |
| Cora | talking | 說話嘴型 | 1.5 | 一般講解 |
| Cora | goodbye | 再見揮手 | 2.0 | 結尾 |
| Cora | surprised | 驚訝 | 2.0 | 驚呼、發現意外結果 |
| Cora | thinking | 思考 | 2.0 | 發問、猜答案前 |
| Cora | idle | 待機呼吸眨眼 | 2.5 | 目前沒用到（配角只在講話時出現） |
| Max | greeting | 打招呼 | 1.5 | 開場 |
| Max | thinking | 思考 | 2.0 | 提出問題 |
| Max | eureka | 恍然大悟 | 2.0 | 揭曉答案、恍然大悟時刻 |
| Max | talking | 說話嘴型 | 1.5 | 一般講解 |
| Max | goodbye | 再見揮手 | 2.0 | 結尾 |
| Max | listening | 聆聽點頭 | 2.0 | 回應/附和 |
| Max | surprised | 驚訝 | 2.0 | 驚呼、發現意外結果 |
| Max | oops | 猜錯抓頭 | 2.0 | 猜錯、被糾正時 |
| Max | idle | 待機呼吸眨眼 | 2.5 | 目前沒用到（配角只在講話時出現） |

## 完成度檢查表

整支渲染約 15 分鐘，渲染前逐項確認，任何一項沒過就不要開始。標 ⚙ 的已由共用模組自動處理，確認沒被課程碼覆寫掉即可：

- [ ] `npx hyperframes lint .` 零錯誤
- [ ] 每一章開頭有大圖卡 + 語音唸出章名
- [ ] 動手做之前有播專題成品影片
- [ ] 講到工具介面用的是教案原始截圖，不是自繪示意圖
- [ ] 講到程式的畫面都有真實積木或程式截圖，沒有用中文字代替
- [ ] 複習題是「一塊積木 → 猜用途 → 說出答案」，不是中文填空也不是丟整段程式
- [ ] 每個要學生對焦的地方有手繪圈選或箭頭，一次只有一個，箭頭尖端指向目標
- [ ] ⚙ 圈選綁的是台詞內容（`say(L, '關鍵字')`）而不是索引；`check-frames.mjs` 抽出的每一格都放大確認過
- [ ] 積木素材是英文版；⚙ 尺寸從 viewBox 換算、全片一致（`block()`）
- [ ] **積木上的變數名是課程用的名字**（不是 `my variable` / `score`）
- [ ] **操作截圖已裁到該步驟的重點區域**，不是整張編輯器縮小塞進卡片
- [ ] **教案提到的角色／背景在學生系統裡確實找得到**（名稱也要一致）
- [ ] ⚙ 配音句數 ＝ 講稿句數（`voice-durations-*.json` 的鍵數對得上，沒有靜默掉句）
- [ ] 每個觀念都有一句直接問螢幕前學生的話；**鬧鐘只在題目（`quiz: true`）出現**，寒暄、跟著操作、抄程式都不出鐘
- [ ] 開場有打招呼＋跟主題有關的寒暄；結尾有回扣、總結 2~3 件事、道別
- [ ] 所有角色的程式講完後有程式總檢查頁（一角色一頁，太長拆頁），之後才播完整專題
- [ ] 抽 6~8 格 `snapshot` 確認沒有空白畫面（元素進場太晚／退場太早）
- [ ] 片長 ≥ 15 分鐘，且是靠內容而不是拉長留白撐出來的
- [ ] ⚙ **學習目標在 70 秒內開口**（build 用實際配音長度算，超過就報錯；段落之間的 LEAD／TAIL 緩衝每段會多 1.6 秒）
- [ ] **全部元素都在綠板內**（x 280~1640、y 222~880），標題帶／內容區／字幕帶互不重疊
- [ ] 字卡只有 3 種顏色、1 種外形；進場動畫只有 pop／rise／stamp
- [ ] 用完的字卡、圖片有清掉；要留的有固定位置
- [ ] 有題目的畫面中間（x 860~1060、y 475~665）是空的，鬧鐘在黑板正中央，數字逐個顯示（不用 innerText 補間）
- [ ] 教案截圖裡**沒有真實學生姓名／帳號**（已遮蓋或不使用）
- [ ] 背景音樂是輕快版（mk-bgm.py），不是慢板音樂盒
- [ ] `.env.example` 的每個值都是空的
- [ ] 每一段都抽中點畫面看過（`snapshot` 分批、3×3 拼貼圖逐張看），再渲染 3 分鐘短預覽（`--preview <段落id>`）給使用者確認方向，**最後才渲染整支**

渲染後：

- [ ] `ffprobe` 確認時長與 `data-duration` 一致
- [ ] 抽格確認章節卡、圈選、截圖、積木都正確
- [ ] `astats` 確認全片峰值 ≤ 0 dBFS
- [ ] 人聲平均 -15~-19 dB、思考停頓（只有音樂）-30 dB 上下，兩者相差 12 dB 以上


## 腳本

**共用的放 `tools/`，課程專屬的留在 `lessons/<slug>/scripts/`**，一律在課程的 `scripts/` 底下執行。
每支腳本吃什麼、吐什麼見 [`tools/README.md`](../../../tools/README.md)。

課程專屬只有：`script-data.mjs`（講稿）、`build-composition.mjs`（只寫畫面，時間軸等交給 `tools/lib/timeline.mjs`）、
`course.json`（路徑與參數）、需要時的 `crop-regions.py`。**不要整包複製 `tools/`**；要新增效果或版面工具就改 `tools/lib/`，全部課程一起受惠。
