# 角色配音（voai）

寫講稿、改台詞、跑配音前讀這份。從 SKILL.md 拆出來的。Gemini TTS 備案見 [`voice-gemini.md`](voice-gemini.md)。
`speechText()`／`voiceId()` 已經寫在 `prep-course.mjs` 產生的 `script-data.mjs` 骨架裡；
`run-pipeline.mjs` 會串行跑三個角色並比對句數，**通常不用手動跑 `gen-voice.mjs`**。

**預設用 voai**（`tools/produce/gen-voice.mjs`）：沒有每日次數上限，三個角色 408 句約 5 分鐘合成完；金鑰放專案根目錄 `.env` 的 `voaiAPI`，
**絕對不要寫進任何輸出檔或印出來**。聲音固定（寫在 `gen-voice.mjs` 的 `VOICES`）：

| 角色 | 聲音 | 版本 |
|---|---|---|
| Cooper（老師） | 子睿 | Classic |
| Max（學生） | 軒軒 | Neo |
| Cora（學生） | 泡泡 | Neo |

語者只存在於特定模型版本，**不能混用**。voai 沒有語氣參數：`tone`／`lead` 只會參與檔名雜湊（讓雜湊跟 build 查長度的算法一致），不會送出。

備案是 Gemini TTS（有每日 100 次上限、支援 `tone`／`lead` 語氣欄位），用法與限制見 [`references/voice-gemini.md`](references/voice-gemini.md)。

**換聲音或換服務之後，要先把 `assets/<slug>/voice/<角色>/` 移開**——檔名只看台詞文字，舊音檔會被當成快取。`gen-voice.mjs` 會在該資料夾記一個 `.voice-stamp`，對不上就直接停下來，不會默默混用兩種聲音。

金鑰只放 `.env`，`.env.example` 的值一律留空（規則與事故見專案 `CLAUDE.md` 第④條）。


### 字幕文字與語音文字必須分開

**這是最容易被忽略、但影響最大的一點。** TTS 會把標點當成停頓指令唸：`「」` 會讓句子中間硬停一拍，句尾的 `。` 會拖出一段長尾音，`……` 和 `——` 也各自造成不必要的斷點。但這些標點對「字幕好不好讀」是必要的。

所以 `script-data.mjs` 裡的 `text` 只負責字幕，送進 TTS 前一律先過 `speechText()`。
它統一寫在 `tools/lib/speech.mjs`，講稿骨架只有一行 `export const { speechText, voiceId } = makeSpeech(import.meta.url);`——
**不要再把規則複製進各課的 `script-data.mjs`**，改了不會回流。

`speechText()` 依序做三件事：

1. **去掉會讓 TTS 停頓的標點**：`「」` 會讓句子中間硬停一拍、句尾 `。` 拖出長尾音、`……`／`——` 改成短停頓、填空底線改成「什麼」。
   句尾的 `！`／`？` **要保留**，它們帶語氣、不是停頓。
2. **唸法字典**：共用的 `tools/lib/pronounce.mjs` ＋ 這門課 `course.json` 的 `pronounce`（同名時課程優先）。英文詞整字比對，`move` 不會吃到 `remove`。
3. **數字轉中文讀音**：TTS 看到阿拉伯數字常唸錯（`repeat 10` 唸成 repeat ten 或「一零」），所以獨立的數字一律先轉中文。

### 唸法：字幕跟著畫面，配音跟著口語

**字幕要寫得跟學生螢幕上一模一樣**（積木上是 `10` 就寫 `10`），唸法交給 `speechText()`。
以前的做法是把字幕寫成「move 十 steps」，聲音是對了，但字幕跟螢幕上的積木對不起來，不要再這樣寫。

| 字幕 `text` | 配音實際唸 | 規則 |
|---|---|---|
| `repeat 10 次` | repeat 十 次 | 數字自動轉中文 |
| `轉 15 度`、`等 0.5 秒`、`x 設成 -240` | 十五、零點五、負兩百四十 | 小數、負數也會轉（9999 以上照原樣） |
| `重複 2 次` | 重複 兩 次 | 量詞（次、步、個、秒⋯）前的 2 唸「兩」，其他唸「二」 |
| `叫 Sprite1` | Sprite1 | 黏在英文後面的數字是名字，不轉 |

自動規則轉錯時，依範圍由小到大有四種手動指定：

| 範圍 | 寫法 | 例子 |
|---|---|---|
| 這一句的某幾個字 | `text` 裡寫 `{字幕\|唸法}`，括號內不再經過自動規則 | `'角色叫 {Cat 2\|Cat two}'` → 字幕「角色叫 Cat 2」、唸「角色叫 Cat two」 |
| 這門課的某個詞 | `course.json` 的 `"pronounce": { "詞": "唸法" }` | `"if on edge, bounce": "if on edge 碰到邊緣就反彈"` |
| 每門課都會錯的詞 | `tools/lib/pronounce.mjs` 的 `PRONOUNCE` | 先確認真的每門課都唸錯才放，放錯會影響所有課 |
| 整句重寫 | 台詞加 `say: '…'`，整句改唸 `say`，不經過任何轉換 | 最後手段 |

- TTS 不吃注音，**要指定聲調就換成同音字**（例如「重(ㄔㄨㄥˊ)複」唸錯就寫成「蟲複」）。
- 校對方式：`gen-script-md.mjs` 產生的 `grade3-7.md` 在每句下面標「配音唸法」（只差標點的不標），
  最後一節「**配音唸法校對**」列出轉換後仍以英文送進 TTS 的詞。**第一次配音後先試聽這幾個詞**，唸錯的加進 `pronounce`，再跑一次配音只會重配用到那個詞的句子。

### 語音檔名用內容雜湊，不要用句序

檔名＝**實際唸的內容**（`say` 或 `speechText()` 的結果）＋ `tone`／`lead` 的雜湊（`voiceId()`）。

用 `<段落id>_<句序>.wav` 當檔名有個很貴的坑：在講稿中間插一句話，後面每一句的句序都會位移，快取全部失效、整批重跑一次 TTS 配額。用內容雜湊當檔名後，插入／搬移句子完全不影響快取，只有真的改字才會重新合成；重複出現的同一句話還會自動共用同一個音檔。

雜湊算的是「唸的內容」而不是字幕，所以**改字典、改 `say`、改行內唸法都會重配那幾句**，只改字幕標點則不會。
（以前 `say` 沒算進雜湊，改了 `say` 會靜默沿用舊音檔，已修掉。）

判斷是否需要合成就只剩「檔案存在且非空」，不必另外維護 manifest。

### 產生流程

`cd lessons/<slug>/scripts && node ../../../tools/produce/gen-voice.mjs <角色> [--dry]` 會讀 `script-data.mjs`、逐句打 TTS API（存成 wav），輸出 `assets/<slug>/voice/<角色>/<雜湊>.wav`，並寫出 `voice-durations-<角色>.json`。重點：

- **動手合成前先跑 `--dry`**，印出這次要合成幾句／幾字。voai 用 `GET /Key/Usage` 查剩餘字數（一支 25 分鐘的片約 5,800 字）；Gemini 沒有餘額查詢端點，用量到 Google AI Studio 的 Usage 頁看。
- 併發 4 條、失敗重試 3 次即可，不要打太兇。
- **三個角色一定要串行跑，不要用 shell `&` 同時開**。它們的寫入目標確實不衝突，但每個進程內部就併發 4 條，三個一起＝ 12 條打向 TTS API（2A4 用 voai 時）。2A4 實測 311 句掉了 52 句，而且**完全沒有印出失敗訊息**——重試一次都沒觸發，是進程直接崩在後面的轉檔迴圈。
- **轉 m4a 前一定要擋缺檔**（`existsSync(wav) && size >= 1024`），缺的收集起來最後報出來並 `process.exitCode = 1`。少了這道保護，只要一句沒拿到音檔，`ffmpeg` 就會炸掉整支腳本，`voice-durations-<角色>.json` 整個寫不出來，前面幾百句的配額形同白花。內容雜湊當檔名，補跑只會重打缺的那幾句。
- `new URL(...).pathname` 在含中文／空白的路徑會有 percent-encoding，餵給 `ffprobe` 會找不到檔案——一律用 `fileURLToPath()`。
- **合成完要轉一份 m4a**（`-c:a aac -b:a 96k`）給 composition 用，wav 只留著當快取來源。原因見下面「composition 的元素數量上限」。

### 接進時間軸

有配音時，**直接用語音長度排時間，不要再跟字數估算取較大值**——取較大值會在每句話講完後留下一段死寂，對話聽起來一句一句斷掉。

```js
const VOICE_PAD = 0.05;  // 語音檔尾端安全邊界
const GAP = 0.2;         // 換人接話的間隔
const d = vd ? r2(vd + VOICE_PAD) : durOf(ln.text);
```

A 講完約 0.25 秒 B 就接上，這是自然對話的節奏。需要學生思考的地方改用 `hold` 明確指定停頓秒數，不要靠「每句都拖長一點」來製造停頓——那會讓整支影片都黏黏的。

字幕氣泡的淡出要**完全留在該句自己的時間窗內**（`b.at + b.dur - 0.2` 開始淡、`- 0.02` 硬關），間隔縮到 0.2 秒後，尾巴一跨過下一句起點，lint 就會報 `gsap_exit_missing_hard_kill`。
