# 組畫面的細節規則

寫 `build-composition.mjs`、排版面、挑素材時讀這份。從 SKILL.md 拆出來的，**內容是每門課踩過的坑，一條都沒刪**。
版面三層、手繪風格、字卡收斂、等待鬧鐘、背景音樂的規則在 [`visual-style.md`](visual-style.md)。

> **很多規則現在已經寫進共用模組，不用自己實作**（照著下面的規則再寫一次只會重複）：
> - `tools/lib/timeline.mjs`：角色逐格動畫、角色 clip 排在全屏段落之後、字幕對話框、等待鬧鐘、音效 cue 預混、
>   背景音樂軌、浮水印（160×50、軌 9）、時間 r2 捨入、語音長度排時間軸、學習目標開口秒數檢查、`UNTIL_SEG` 預覽、角色動作白名單
> - `tools/lib/layout.mjs`：`say()` 綁台詞內容、`guides()` 圈選一次一個、`titles()` 標題帶一次一張、
>   `block()` 積木從 viewBox 等比換算（`BLOCK_UNIT` 2.15）、`fit()`／`cropPlace()` 依原圖比例放圖
> - `tools/templates/build-composition.mjs`：章節卡滑入滑出、二選一練習題、複習題的畫面
>
> 下面描述這些行為的段落保留下來，是讓你知道**為什麼**這樣做，改共用模組時不要改壞。

---

## 讀取投影片時：程式碼截圖

用既有的 PDF/PPTX 解析能力（.pdf 用 pdf skill，.pptx 用 pptx skill）取出投影片的文字內容與頁面順序。保留投影片編號，之後講稿要能對應回「這段對應第幾頁投影片」。

### 一定要把投影片裡的程式碼截圖抽出來

**這是最容易漏掉、但對學生最重要的東西。** 程式課的投影片上會有「學生要照著排出來的完整程式」截圖，只放素材圖或自己拼的積木，學生根本不知道最後的程式長什麼樣子。

`.pptx` 本質是 zip，圖片都在 `ppt/media/`，用 `ppt/slides/_rels/slideN.xml.rels` 對回頁碼：

```bash
unzip -q -o <課程>.pptx -d /tmp/pptx && cd /tmp/pptx
python3 -c "
import re, os
for i in range(1, 40):
    f = f'ppt/slides/_rels/slide{i}.xml.rels'
    if not os.path.exists(f): continue
    imgs = re.findall(r'Target=\"\.\./media/([^\"]+)\"', open(f).read())
    print(f'p.{i}:', [x for x in imgs if x.endswith('.png')])
"
```

抽出來後**一定要用 Read 逐張看過**，分辨哪些是程式碼截圖、哪些只是角色圖或舞台圖，再複製到 `assets/code/` 並取有意義的檔名。

影片裡的處理方式：每教完一段積木，緊接一個「看完整程式碼」段落，把原始截圖放大展示（高度 480~500px），老師逐塊講解排列順序，最後留 3 秒讓學生抄。課程尾聲再放一個三段程式並排的總覽，並提示「暫停影片，照著螢幕排排看」。

程式碼截圖卡要**依原圖比例算寬度**（`width = height × 原圖寬/原圖高`），只給高度而讓容器用 `background-size: contain`，程式會縮成中間一小塊。


---

## 角色素材

素材位置：`hyperframes-project/assets/characters/`（**v3_Anchored 版**），12fps，畫布 2048×2048（包內縮成 512×512，版面上只有 420px，原尺寸是浪費）。

每個動作資料夾裡有：

| 檔案 | 用途 |
|---|---|
| `keyframes/keyframe_0N.png` ＋ `timing.json` | **唯一能用的形式**。關鍵格（舊版 4 張、Cooper 新版 6 張，格數由 `timing.json` 決定）+ 播放順序，用 GSAP 子 timeline 切換（見下方寫法）|
| `*_alpha.webm` | **不要用**，畫面會空白（見下方「三個坑」第 1 點）|
| `../manifest.json` | 16 組動作的 fps／秒數／影格數／播放順序總表 |

> **v3 修掉的是 Cora 的跳動。** 舊版 Cora 的 4 張關鍵格裡有 2 張腳底貼齊畫布底、2 張在 78~82%，
> 每個動畫週期腳底位置會跳 **18.8~21.7%**（420px 容器裡約 80~91px），看起來像角色在原地彈跳。
> v3 把所有關鍵格的雙腳下方中心鎖在 (1024, 1900)、統一 88% 縮放，實測 16 組動作的腳底位置
> 全部落在 93.2~93.4%，最大晃動 0.2%。
>
> 副作用：角色在容器裡佔的高度從貼底變成 77%，**會比舊版小一點、離容器底部高約 28px**。
> 新課排版面時把角色容器從 420px 放大到 460~480px 就能補回來。


若該課程涉及 Scratch 程式教學，`hyperframes-project/assets/scratch-blocks/` 內有 control/data/event/looks/motion/operator/sensing/sound 八大類積木圖示可直接用於畫面。

### 角色素材的三個坑（已實測踩過，務必照做）

1. **不要用 `*_alpha.webm`**：那些檔案實際是 `yuv420p`（沒有 alpha 通道）且缺 duration metadata，瀏覽器解不出來，畫面會完全空白。改用同資料夾的 `keyframes/keyframe_01~04.png`（真正的 RGBA），配合 `timing.json` 的 `keyframe_order_zero_based` 與 `fps` 逐格切換，就能做出口型／動作動畫。
2. **素材必須是專案內的實體檔案**：`assets/` 下若是指向專案外的 symlink，preview/render 伺服器不會提供該檔案（靜默 404、畫面空白）。用 `rsync -aL` 把實際檔案複製進 `assets/`，並把 2048×2048 的 keyframe 用 `sips -Z 512` 縮到 512px——否則上百張 1.5MB 大圖會載不完。
3. **角色 clip 要排在全屏段落 clip 之後**：HyperFrames 的堆疊順序看 DOM 先後，`data-track-index` 較大不會自動蓋過先出現的元素。角色若寫在全屏背景 clip 前面，會被背景整片蓋掉。

另外，clip 內的圖片一律用 `<div style="background:url(...)">` 而非 `<img>`，避免被框架的媒體探索接管（會觸發 `duplicate_media_discovery_risk` 且可能不渲染）。

### 角色逐格動畫的寫法

用 GSAP 子 timeline 疊 4 張 keyframe，依 `timing.json` 的播放順序切換顯示：

- 子 timeline 用**有限的** `repeat: N`（`N = Math.ceil(clip長度 / cycle) - 1`），不可用 `repeat: -1`
- 一輪結尾要補一組「重置回第一幀」的 `sub.set(...)`，讓子 timeline 長度剛好等於 cycle、repeat 能無縫接續
- **不要用 `sub.set({}, {}, cycle)` 這種空目標來補長度**——GSAP 會讓整條子 timeline 失效，結果是 4 張圖全部停在 `autoAlpha: 0`，角色完全不出現（這個症狀看起來很像素材壞掉，實際上是 timeline 問題）

### 用 ChatGPT 動作表做新素材（Cooper 6 格版的做法）

ChatGPT 一次生一張 1536×1024 透明 PNG、3×2 共 6 格。用 `tools/produce/import-action-sheet.py` 接進來（下面每一點它都已經處理），踩過的點：

- **每張表的角色大小不同**（身高 466~482px），要整張等比縮到舊素材身高（512 畫布裡 391px、腳底 y=474），不然換動作時角色會忽大忽小
- **每格都是整隻重畫**，腳底對齊後下半身仍有差異；用「腳底往上 120px」做像素位移搜尋（±5px）對齊
- **talking 只取臉部變化區貼回第 1 格身體**（差異 >45 的區域膨脹 15px、羽化 5px），身體才會完全不動
- **所有動作要同一個起始姿勢**，不然換動作時手會跳位置（Cooper 這版 greeting／goodbye／guide_left 起始姿勢不同，使用者確認接受）
- **短於 0.5 秒的 idle 空檔要併進相鄰動作**，不然會閃一格
- **去背殘影**：Max goodbye 每格尾巴旁都有一塊半透明灰影，黃色背景上看得到。用 alpha>128 分塊（門檻低的話，殘影會透過 20~60 的淡邊跟尾巴連成一塊），比最大塊小 2% 的碎塊連同外圍 15px 淡邊一起清掉，身體外 2px 內的抗鋸齒邊保留。PIL 的 `Image.fromarray` 產生的圖是唯讀，`ImageDraw.floodfill` 會不生效又不報錯，要先 `.copy()`


---

## 組裝動畫

### 外觀一律用 `tools/lib/sketch.mjs`（手繪教室風）

字卡外形、對話框、等待鬧鐘、版面常數、SVG 濾鏡都在 `tools/lib/sketch.mjs`，**新課直接 import，不要自己畫一套**：

```js
import { LAYOUT, SKETCH_DEFS, sketchCss, makeSketchKit, clockHtml, clockTimelineJS, bubbleHtml, bubbleTimelineJS }
  from '../../../tools/lib/sketch.mjs';
const { fx, fxOut, card } = makeSketchKit(hit);   // 收斂過：3 色字卡、pop／rise／stamp 三種動畫
```

規則與理由看 [`references/visual-style.md`](references/visual-style.md)；`guides()`（手繪圈選）與 `titles()`（標題帶）的寫法參考 2A1 的 `build-composition.mjs`（用上方 git 指令取回）。

### 動畫與字卡一律套共用模組，不要重寫

`sketch.mjs` 底下用的是 `fx.mjs`／`cards.mjs`／`pointers.mjs` 三個共用模組，**寫 `build-composition.mjs` 時直接引用，不要重寫**：

```js
import { makeFx, makeFxOut, fxRuntimeJS } from '../../../tools/lib/fx.mjs';
import { makeCard, hi, CARD_CSS, FONT_CSS } from '../../../tools/lib/cards.mjs';
import { makePointers, POINTER_CSS } from '../../../tools/lib/pointers.mjs';
const fx = makeFx(hit), fxOut = makeFxOut(hit);
const card = makeCard(fx, fxOut);
const { arrow, circle, underline } = makePointers(fx, fxOut);
```

- **能用的效果以 `sketch.mjs` 的 `FX_ALLOWED` 為準**：進場只用 `pop`／`rise`／`stamp`，另有 `fadeIn`、`draw`（圈選描線）、`pulse`（箭頭）、`countdown*`。`fx.mjs` 裡其他效果（`slideL`、`bounce`、`flip`⋯）是給舊課用的，新課不要用
- 離場：`fadeOut` `popOut`（用 `fxOut()`，且**必須搭配一個進場**）
- 字卡：一種外形、**三色**（橘＝重點、藍＝提示、綠＝正確），其他顏色會被 `TONE_MAP` 映射掉
- 關鍵字：`hi('詞')` 放大 22% ＋ 換色，**一句只標一個**；倍率與顏色可覆寫（`hi('詞', { color: '#FF00AA', scale: 1.9 })`），整片預設改 `HI_DEFAULT`
- 視線引導：`arrow` 指一個小目標／`circle` 圈一小群／`underline` 畫一行字，**同一時間只能有一個**
- 字型：內嵌 `FONT_CSS`，只用圓體與黑體，**禁止新細明體、細明體、標楷體**

**不要把投影片整頁貼上去當畫面。** 教案的 PPT 是內容來源，不是畫面來源——
低年級學生不讀畫面上的字，只看會動的東西。概念要用 CSS 畫的示意圖逐項進場，
程式截圖要配 `circle()` 圈出正在講的那塊，講「按左上角那個」就要有 `arrow()` 指過去。

**動手寫版面之前先跑 `node tools/preview-kit.mjs` 看過一輪**——效果名稱看字面猜不出差別。
完整用法與清單見 [`tools/README.md`](../../../tools/README.md#動畫與字卡模組)。

要新增效果就改 `tools/lib/fx.mjs` 的 `FX`，全部課程一起受惠；**不要在課程的版面碼裡自己寫一套**。

渲染器是 **HyperFrames CLI**（`hyperframes-project/package.json` 固定 `hyperframes@0.7.90`，用 `npx` 執行，不需要另外的 Skill）。組裝時：

- 專案位置固定在 `hyperframes-project/`，composition 寫成 **`hyperframes-project/index.html`**（`hyperframes render .` 的入口）。
  **全產線只有這一份**，每門課的 build 都整份覆寫它——所以兩門課不能同時組建或渲染，
  詳見 [`tools/README.md`](../../../tools/README.md#多門課共用一個包)
- 角色用 keyframe PNG（見「角色動作對照表」），`data-track-index` 給角色一個固定軌（例如軌 1），文字/字幕另開軌（例如軌 2）
- 依講稿的「字幕分段」逐句加上對話框，時長用實際語音長度（見「接進時間軸」）
- 依「畫面提示」加上對應的標題卡/示意圖/積木圖示動畫

### 背景音樂

每支教學影片都要有墊底的背景音樂。**不要用慢板的音樂盒**——2A1 第一版用 16 秒、慢速、單音琶音、長衰減的音樂盒，使用者回報「太讓人想睡覺了」。
風格與參數（116 BPM 木琴輕快版）見 [`references/visual-style.md`](references/visual-style.md) 第七節。
`tools/produce/mk-bgm.py` 純合成、不用外部素材，`run-pipeline` 在缺音樂或音樂比片短時自動跑。

接進 composition 的方式：

```html
<audio id="bgm" class="clip" data-start="0" data-duration="<全片長>" data-track-index="8"
  src="assets/bgm.m4a" data-volume="0.68"></audio>
```

`data-volume` 固定 0.68——`mk-audio-bed.py` 的 `BGM_GAIN` 照這個值補償音效音量，改了兩邊要一起改。它是靜態基準音量，要做淡入淡出或閃避就在 timeline 上 tween `volume`（不要換 `data-volume`）。片頭／片尾的 ACLE 影片有原音，`timeline.mjs` 已經在片頭期間把 BGM 壓到 0、片頭結束淡入、片尾前淡出。

### 浮水印（每支影片必加，不可省略）

每個 composition 都要在右下角疊加 CodePro 標誌浮水印，`data-duration` 等於整支影片總長（從頭到尾常駐），素材位於 `assets/codepro_logo_white.webp`：

```html
<img
  id="codepro-watermark"
  class="clip"
  data-start="0"
  data-duration="<整支影片總秒數>"
  data-track-index="9"
  src="assets/codepro_logo_white.webp"
  style="position: absolute; right: 40px; bottom: 40px; width: 160px; height: 50px; opacity: 0.85; z-index: 999"
/>
```

- `data-track-index` 給浮水印固定用最高的軌號（例如 9），確保永遠疊在最上層、不被其他畫面元素蓋住
- 不需要動畫進場/離場，維持靜態常駐即可
- 尺寸與透明度可依畫面調整，但不可拿掉或改放其他位置
- **`width` 和 `height` 都要明確指定**（原圖比例約 2084:650，例如 160×50），只設 `width` 會讓 HyperFrames 版面計算錯誤、渲染成直向拉伸/旋轉的錯誤畫面（已實測驗證過這個坑）


---

## 渲染前的畫面檢查

```bash
cd hyperframes-project
npx hyperframes lint .                                  # 先看結構錯誤
npx hyperframes check . --at <各段中點> --timeout 20000  # 版面／對比／動態驗證
npx hyperframes snapshot . --at <各段中點> -o <暫存目錄> # 一定要親眼看過畫面再渲染
npx hyperframes render . -o ../lessons/<slug>/output/gradeN.mp4 --fps 30
```

`check` / `render` 吃的是專案目錄與 `index.html`，`--composition` 只接受檔案路徑（如 `compositions/x.html`），不是 composition id。lint 剩下的 `composition_file_too_large`、`timeline_track_too_dense`、`duplicate_media_discovery_risk` 屬提醒等級，不影響渲染。

**一定要親眼看過畫面才能渲染。** 只跑 lint / check 會漏掉一整類問題——它們在技術上合法，但畫面很醜。這次實際踩到的：

- 視覺元素全部擠在畫面上半部，教室綠板下半整片空著 → 視覺容器要垂直置中（`top` + 固定 `height` + `justify-content: center`），不要每段各給一個 `top`
- 積木、卡片、角色在 1920 畫布下都比想像中小，積木上的字完全看不清 → 積木統一放大約 1.45 倍，舞台裡的角色要 150px 以上
- 同一個舞台裡的兩個角色初始位置重疊，動畫結束回到原點後疊在一起 → 靜止狀態也要排得好看
- 卡片一排排太寬會撞到左右的對話框 → 四張以上改 2×2 排列

流程：`lint` → `snapshot` 看每段中點 → 修版面 → 再 `check` → 渲染。抓中點的方式是用講稿資料重算各段起訖，取 `start + dur/2`。

常見 lint 錯誤與修法：

- `gsap_exit_missing_hard_kill`：每個淡出 tween 之後補一個 `tl.set(sel, { autoAlpha: 0 }, <淡出結束時間>)`。
- `overlapping_clips_same_track`：時間累加務必先四捨五入到小數 2 位再輸出，否則 `toFixed(2)` 會讓前一個 clip 的結尾比下一個開頭大 0.01 秒。
- `font_family_without_font_face`：系統中文字型要補 `@font-face { font-family: "PingFang TC"; src: local("PingFang TC"); }`。
- `video_missing_muted`：片頭這類要保留聲音的影片加 `data-has-audio="true"`，靜音影片才加 `muted`。


---

## 畫面音效

每個進場動畫配一顆音效，畫面才有「打到點」的感覺。音效可以用 Python 合成（正弦波 + 諧波 + 指數衰減包絡），不必找素材：

| 動畫 | 音效 | 長度 | 音量 |
|---|---|---|---|
| pop / flip（圖卡彈出） | 短促上行 blip | 0.16s | 0.30 |
| rise（積木滑入） | 低通噪音 swoosh | 0.34s | 0.22 |
| stamp（蓋章／答對） | 明亮雙音鈴 | 0.85s | 0.28 |
| countdown（每秒） | 木魚感短音 | 0.10s | 0.18 |
| float / twinkle | 三顆上行小星星 | 0.70s | 0.26 |
| qmark | 上揚疑問二音 | 0.45s | 0.30 |

倒數圈是每秒一聲滴答、數完補一聲鈴。

### 音效必須預混進背景音樂，不能逐顆掛 audio

**composition 的元素數量有上限。** 實測：語音 260 句已經逼近極限，再多掛一個長音訊元素（不管檔案多小）頁面就會超過 puppeteer 的導覽逾時。所以：

- 音效**不要**逐顆掛 `<audio class="clip">`（上百顆必定爆）
- 也**不要**單獨開一條音效軌（多一個長音訊元素就爆）
- 正解：`build-composition.mjs` 只輸出 `sfx-cues.json`（觸發時間 + 音量），再由 `mk-audio-bed.py` 把音樂與所有音效離線混成單一 `assets/bgm.m4a`。純音樂保留在 `assets/bgm-music.m4a` 當混音來源。
- 混音時音效增益要除以 composition 給 `#bgm` 的音量（0.68），播出來才是設計音量。
- 混完檢查峰值，超過 0.98 就整軌等比衰減，不要硬切（會爆音）。

如果元素數量真的下不來，加大逾時：

```bash
PRODUCER_PAGE_NAVIGATION_TIMEOUT_MS=180000 PRODUCER_PLAYER_READY_TIMEOUT_MS=180000 \
  npx hyperframes render . --browser-timeout 180 -o out.mp4
```

`snapshot` 沒有 `--browser-timeout` 參數，只能靠環境變數（它的 `--timeout` 是 runtime 初始化，管不到導覽）。

## 章節段落感

每一個章節開頭都要有一張**大圖卡滑進畫面 + 語音唸出章名**，讓學生知道「換單元了」。沒有這個，17 分鐘的影片會糊成一片。

作法：在 `script-data.mjs` 每一部分的第一段前面插一段獨立的章節卡：

```js
{ id: 'c4', title: '章節卡：寫老鼠的程式', part: '第四部分：偵測滑鼠與老鼠的程式',
  vis: 'chapter', chapter: true, chapNo: '4', chapTitle: '寫老鼠的程式', lines: [
  { who: 'Cooper', action: 'talking', text: '第四章，寫老鼠的程式。' },
]},
```

`chapter: true` 的段落要**不出角色、不出對話框**，只有大圖卡與旁白；背景換成鮮明的斜紋漸層，跟教室黑板明顯區隔。動畫是從左滑入、停住、再從右滑出：

```js
tl.fromTo('#<id>-card', { x: -1500 }, { x: 0, duration: 0.9, ease: 'power3.out' }, S);
tl.to('#<id>-card', { x: 1500, duration: 0.7, ease: 'power3.in' }, S + E - 0.8);
```

章名要用小朋友聽得懂的講法（「寫老鼠的程式」），不要照抄內部的分部名稱（「第四部分：偵測滑鼠與老鼠的程式」）。

## 講到工具介面，一定要用教案裡的真實截圖

**不要自己畫介面示意圖。** 學生是照著影片操作的，自繪的示意圖跟他螢幕上的畫面對不起來就會卡住。教案 PPT 裡通常已經有：

- Scratch 舞台與控制列（綠旗／暫停／停止）
- 角色與背景的選擇卡
- 單塊積木的實際截圖

先把 pptx 解壓（`unzip` 後看 `ppt/media/`），挑出介面截圖存進 `assets/code/ui_*.png`，用 `shot()` 以指定高度放置，寬度由原始比例換算。

兩個處理要點：

- **截圖多半是黑底**（PPT 去背殘留），要把純黑挖成透明再存，否則貼在白卡上會出現黑框。
- **只框得到 5% 的小東西就先裁再放大**。例如綠旗在整張舞台截圖裡只佔 3%，圈上去根本看不見；把控制列裁出來成獨立素材。
- **裁完不要預先放大存檔**。把 230×60 的區域存成 920×240 只會得到一張糊掉的圖；維持原生解析度存檔，在版面上最多放大到 2 倍，超過就會看出馬賽克。
- **整張編輯器截圖不能當一張圖用**。1920 畫布上的示範卡最多約 1000px 寬，整個 Scratch 編輯器塞進去後，程式區只剩約 350px、積木字高只剩約 10px，完全不能讀。**每一張都要先裁到該步驟真正要看的區域**（積木清單／程式區／舞台／跳出的小視窗／右下角按鈕），裁完長寬比會每張都不同，所以卡片要固定大小、圖片用 `background-size: contain` 置中，不要 `cover`（會把重點裁掉）。裁切後紅框多半就不需要了——裁切本身就是最強的重點提示。
- **低解析度的程式截圖救不回來，要拆**。2A4 的加速程式原圖只有 217px 寬，整張放到滿版字還是糊的。正解是拆成兩張高解析原圖並排（出發五塊＋加速迴圈）；課程尾聲的總覽同理，用三段並排取代把整支程式縮成一條。
- **積木截圖不要套白卡**。積木本身有形狀和顏色，白底卡只會多出一圈礙眼的白框。只有淺色底的截圖（例如淺藍底的控制列）放在深色背景上時才需要白卡。
### 教案沒有的步驟圖，開瀏覽器實機拍

教案只有靜態結果圖，「怎麼一步一步做出來」要到 CodeBrainy 練習場用 `mcp__chrome-devtools__*` 邊做邊拍（帳密由使用者自己輸入）。
完整流程見 [`references/codebrainy-capture.md`](references/codebrainy-capture.md)，Agent 分工見 [`references/agent-orchestration.md`](references/agent-orchestration.md)（Agent A）。

## 圈選與箭頭

講到哪一塊就圈哪一塊，這是教學影片最有效的引導手段。用 `pointers.mjs` 的 `circle()`（圈一小群）、`arrow()`（指一個小目標）、`underline()`（畫一行字），
**同一時間只能有一個**。2A1 的 `guides(L, rect, items)` 把它們包成「座標用圖片百分比、時間綁台詞」：

```js
${guides(L, r, [
  { kw: '右下角這顆按鈕', k: 'circle', box: [82, 71, 16, 28] },   // box = 圖片的 [x, y, w, h] 百分比
  { kw: '按一下綠旗', k: 'arrow', at: [12, 8], dir: 'left' },
])}
```

### 綁台詞內容，不要綁索引

```js
// 依台詞內容找句子，插句子、搬句子都不會錯位
const say = (L, kw) => {
  const ln = L.find((l) => l.text.includes(kw));
  if (!ln) throw new Error(`圈選對不到台詞：「${kw}」`);   // 找不到要當場爆掉，不要靜默略過
  return ln;
};
```

關鍵字挑台詞裡獨一無二的片段就好。找不到就丟例外，讓 build 直接失敗——比渲染 20 分鐘後才發現框錯行便宜太多。

### 對位不要目測

- 用 PIL 把截圖疊上網格輸出成圖片，直接讀百分比（列與列的差距只有 3~4%，網格要畫到 4% 才夠細）。這個迴圈比渲染影片快得多。
- 程式截圖先裁到內容邊界（`Image.getbbox()`），否則透明邊會讓百分比座標全部失準。
- build 完跑 `node ../../../tools/qc/check-frames.mjs`，它會抽出**每個圈選／箭頭出現的那一格**；逐張放大確認——框偏一列在縮圖上看不出來。


## 開課前先播專題成品

**動手做之前，要先讓學生看到「做完長什麼樣子」。** 沒有這一段，學生做到一半不知道自己在做什麼。

教案 pptx 裡通常附了成品錄影，解壓後在 `ppt/media/` 找 `media*.mp4` / `*.mov`。抽出來轉成 h264 mp4 放進 `assets/`，安排在第一部分結尾、進入正式教學之前，搭配「你看，貓咪一直追著老鼠跑」這類旁白指出重點。

注意 `ppt/media/` 裡也常有卡通、電影片段之類的版權素材（例如整段湯姆貓與傑利鼠），那些不要放進成品。

成品影片是 `<video class="clip">`，沒有音軌就要加 `muted`（否則 lint 報 `video_missing_muted`）。

## 講程式的地方，畫面就要出現程式

這是整份 skill 最重要的一條：**只要在講程式，畫面上就要出現真的積木或真的程式截圖，不要用中文字描述。**

最容易犯的是複習題：

```
✗  讓角色 ＿＿ 到滑鼠游標     ← 純中文填空，學生對不回 Scratch 畫面
✓  放出整段程式截圖 → 問「這是誰的程式？在做什麼？」→ 逐段圈選解答
```

總結卡也一樣：「如果／迴圈／變數」三張卡不要放自己畫的圖示，直接放 `control_if`、`control_forever`、`data_setvariableto` 三塊積木，學生看到的就是他等下要在 Scratch 裡找的東西。

### 複習題的正確形式：一次一塊積木 → 猜用途 → 說出答案

複習不是挖空考單字，也不是丟一整段程式讓學生讀。**一次放大顯示一塊教過的積木，問「這個程式是用來做什麼的呢？」，停頓讓學生想，再由配角說出用途，Cooper 確認並完整覆述一次。**

```
畫面：  ？
        [ turn ↻ (15) degrees ]      ← 放大到 190px 高，不加白卡
        (5)                          ← 倒數圈，配 hold: 5

Cooper：最後一個，這塊你認得嗎？
Cora：  是讓角色轉圈圈的！
Cooper：對，沒錯！這個程式是用來讓角色向右旋轉十五度的。
        → 同時蓋出答案卡「讓角色向右旋轉十五度 ✓」
```

一塊積木一個段落，教過幾塊就複習幾塊（4 塊左右剛好）。答案卡的文字寫在講稿資料裡，畫面與旁白共用同一份事實：

```js
{ id: 's32c', vis: 'reviewQ', teach: true, quiz: true,
  blockKey: 'turn15', answer: '讓角色向右旋轉十五度',
  qLine: 0, aLine: 2, lines: [ ... ] },
```

`qLine` / `aLine` **要明確寫出哪一句在提問、哪一句公布答案**，不要用 `L.length - 2` 這類位置推算——只要某一段多加或少加一句話，倒數圈和答案卡就會對錯時間點。

## 動畫要符合直覺

示意動畫要動「該動的東西」。例如用操場跑步解釋迴圈時，**應該是跑者繞著跑道跑，不是整個跑道在轉**——後者做起來比較省事（旋轉一個元素就好），但學生看了會困惑。

如果軌跡是圓形的，容器就要是正圓（`border-radius: 50%` 且長寬相等），旋轉外層 wrapper 帶著跑者走，軌跡才會貼合跑道線。橢圓跑道配旋轉會讓跑者跑到跑道外面。


## Scratch 積木尺寸

**積木 SVG 的長寬比彼此差很多**（實測 0.29~0.71：`sensing_mousedown` 是 158×46、`control_if` 是 166×118），所以絕對不能套一個固定比例算高度——那會同時造成「被壓扁」和「大小不一」兩個問題。

正解是從 SVG 的 `viewBox` 讀原始尺寸，全部乘同一個放大倍率，積木上的字級才會一致：

```js
const BLOCK_UNIT = 2.15;
const viewBox = (p) => readFileSync(...).match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
const block = (path, scale = 1) => { const [w0, h0] = viewBox(path); /* w0*UNIT*scale × h0*UNIT*scale */ };
```

`scale` 只在版面真的塞不下時才調小（例如選項卡內、積木堆疊區），不要拿來當「這塊比較重要所以放大」用。

**積木素材要用英文版。** 中文版積木跟學生螢幕上的 Scratch（多半是英文介面）對不起來。素材換成英文版後 viewBox 會變（英文字比較長），但只要尺寸是從 viewBox 換算的就會自動適應，不用改任何座標。

## 不用 Remotion

這個專案包只帶 HyperFrames。對話框、問號、星星等裝飾一律用 CSS/GSAP 在 composition 裡實作。
