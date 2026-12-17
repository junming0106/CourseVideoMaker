# 備案配音：Gemini TTS

預設配音是 voai（見 [`voice.md`](voice.md)）。voai 不能用時才換這套。
`tone`／`lead` 兩個語氣欄位**只有 Gemini 會送出**；voai 只拿它們算檔名雜湊。

## 啟用方式與額度

腳本是 `tools/produce/gen-voice-gemini.mjs`，要用時複製成 `gen-voice.mjs`。
模型 `gemini-3.8-flash-tts`／`gemini-3.8-flash-lite-tts`（<https://ai.google.dev/gemini-api/docs/speech-generation>），
金鑰 `GEMINI_API_KEY`、聲音 ID `VOICE_COOPER`／`VOICE_MAX`／`VOICE_CORA`（`voice_...` 格式，Google AI Studio 的 Voice Design／語音複製建立）。
支援 `tone`（英文情緒）與 `lead`（人聲標籤）。

> ⚠ **開工前先查額度，不要一開始就併發跑。** 2A1 實測踩到：Tier 1 **每個模型每分鐘 10 次、每天 100 次**請求，一支 25 分鐘的片（約 400 句）要分 4 天才跑得完；
> Flash 與 Flash-Lite 的每日額度各自獨立（所以換 Lite 能多跑 100 句），但也只是多撐一天。
> - 每分鐘上限可以繞：`TTS_RPM=9 node ../../../tools/produce/gen-voice-gemini.mjs <角色>`（腳本內建節流）。
> - **每日上限沒辦法繞。** 升級 Tier 要累計消費 100 美元，短期做不到。
> - 先用併發跑會被 429 擋掉，**被擋的請求也算進每日額度**，白白浪費。
> - 模型可用 `TTS_MODEL=` 覆蓋；換模型會讓 `.voice-stamp` 對不上，舊音檔要先移開。

兩個限制：Gemini TTS 把輸入文字**嚴格當逐字稿**，`<...>` 角括號會被當成語音標記（`<laugh>`、`<short pause>`），所以 `text`（字幕）裡不要出現，要用的話寫在 `lead` 欄位；另外單次請求只合成一句，沒有 speed／pitch 參數。

## 配音語氣：`tone` 與 `lead`

讓語調有起伏用兩個**可選**欄位，寫在台詞上，沒寫就是預設語氣：

```js
{ who: 'Max', action: 'thinking', text: '我的貓咪又撞牆了⋯', tone: 'sad and disappointed', lead: '<sigh>' }
{ who: 'Cooper', action: 'talking', text: '你自己發現順序要對調，這就是除錯！', tone: 'warm and proud' }
```

| 欄位 | 對應官方什麼 | 放什麼 |
|---|---|---|
| `tone` | `speech_metadata.style`（整句） | **英文**的情緒／語速，如 `warm and proud`、`gentle and reassuring`、`excited and amazed`、`sheepish and a little embarrassed`、`slower, curious` |
| `lead` | 行內標籤（句首） | 官方列的人聲標籤，如 `<sigh>`、`<gasp>`、`<giggle>`、`<chuckle>`、`<cheer>`、`<whispers>`、`<short pause>` |

⚠️ **沒有 `<sad>` 這種情緒標籤。** 官方的角括號標籤全是「人聲事件」（嘆氣、倒抽一口氣、笑），情緒要寫在 `tone`。
`gen-voice-gemini.mjs` 內建白名單，`lead` 寫了不在官方清單的標籤會直接報錯，不會把 `<sad>` 當文字唸出來。

規則：

- **用英文寫**：官方說明，非英文逐字稿也應使用英文標籤與 style 才有最佳效果
- `tone` 只寫情緒、語速、音量；**不寫年齡、性別、口音**（已烤在聲音 ID）
- `lead` 只放句首，字幕的 `text` 不要寫標籤；兒童影片避開 `<scream>`、`<cry>`、`<sob>`、`<cackle>`、`<growl>`
- **適度**：預設不加，整支影片約 15~25% 的句子有 `tone` 就夠，每句都加就沒有起伏了
- `tone`／`lead` 會進語音雜湊：改了就會重新合成那一句（沒寫的句子雜湊不變，既有快取不失效）
- **新設的語氣先試聽 3 句再整批跑**：這個功能的中文效果沒有實測過，且按 token 計費

建議搭配（對應 teaching-rhythm.md 七之二）：

| 情境 | `tone` | `lead` |
|---|---|---|
| Cooper 出題、等學生想 | `curious and encouraging` | |
| Cooper 具體鼓勵 | `warm and proud` | |
| Cooper 錯誤正常化 | `gentle and reassuring` | |
| 學生犯錯、程式失敗 | `sheepish and a little embarrassed` | `<sigh>` |
| 學生驚呼、發現答案 | `excited and amazed` | `<gasp>` |
| 學生猜答案前 | `thinking out loud` | `<short pause>` |
