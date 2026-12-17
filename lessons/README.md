# 課程資料夾

每一堂課一個資料夾，代號用英數短字（例如 `2A6`、`scratch-loop-intro`），不要用中文或空白。

## 開新一堂課

```bash
node tools/analyze/prep-course.mjs <教案.pptx> [slug]
```

會建好底下的結構並產出逐頁摘要。接著讀 `scripts/教案摘要.md` 寫講稿，
再 `cd lessons/<slug>/scripts && node ../../../tools/run-pipeline.mjs`。

## 結構

```text
lessons/<slug>/
├── slides/       原始教案 pptx（唯讀，不要改原檔）
├── scripts/
│   ├── 教案摘要.md            prep-course 抽出的逐頁內容
│   ├── course.json            這門課的路徑與參數
│   ├── script-data.mjs        ★ 講稿單一事實來源（人／AI 寫）
│   ├── build-composition.mjs  ★ 版面（prep-course 從 tools/templates/ 複製的範本，只寫畫面）
│   ├── grade3-7.md            由 script-data 產生的可讀講稿（勿手改）
│   ├── voice-durations-*.json 各角色語音長度（gen-voice 產生）
│   └── sfx-cues.json          音效時間點（build-composition 產生）
└── output/       渲染成品與抽驗影格
```

★ 這兩份是每門課要自己寫的，其餘都是腳本產生或共用的。時間軸、角色、對話框、鬧鐘、音效都在 `tools/lib/timeline.mjs`，版面碼只寫畫面。

## 參考範例課

原本放在 `_reference-2A1／2A4／2A5/`，已移出工作目錄。原始碼仍在 git 歷史，要對照時取回：

```bash
git show f425ad6:lessons/_reference-2A1/scripts/build-composition.mjs   # 手繪版面（舊寫法，畫面組件可以照抄進新範本的 V）
git show f425ad6:lessons/_reference-2A4/scripts/crop-regions.py         # CodeBrainy 實拍裁切
git show f425ad6:lessons/_reference-2A5/scripts/script-data.mjs         # 結構最完整的講稿
```

產線文件裡「2A4 踩過⋯」「2A5 初版漏了⋯」的說法，都能用上面的方式翻回原始碼對照。
