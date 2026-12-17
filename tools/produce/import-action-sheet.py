#!/usr/bin/env python3
"""ChatGPT 角色動作表 → 產線用的逐格素材（keyframes/keyframe_0N.png ＋ timing.json）。

用法（在專案根目錄或任何地方都可以，不依賴 cwd）：
  python3 tools/produce/import-action-sheet.py Cooper ~/Downloads/cooper-action-sheets
  python3 tools/produce/import-action-sheet.py Cora ~/Downloads/cora-sheets --only idle,talking
  python3 tools/produce/import-action-sheet.py Max ~/Downloads/max-sheets --dry      只檢查、不寫入

輸入：資料夾裡每個動作一張 PNG，檔名 <角色小寫>-<動作>.png（例如 cooper-guide-left.png → 動作 guide_left）。
      每張是 ChatGPT 生的透明背景動作表，3 欄 × 2 列共 6 格，播放順序左上 → 右下。
輸出：hyperframes-project/assets/characters/<角色>/<動作>/keyframes/keyframe_01~06.png（512×512）＋ timing.json
      <輸入資料夾>/_preview/ 底下每個動作一張 GIF 與聯絡表，給人目視檢查

處理步驟（理由見 references/composition-rules.md「用 ChatGPT 動作表做新素材」）：
  1. 檢查：尺寸、真透明、每格有角色且沒被格子切到、各動作第 1 格姿勢是否一致；清掉跟身體分開的去背殘影
  2. 整張等比縮到該角色現有素材的身高（各張表的角色大小不同，不縮會忽大忽小）
  3. 腳底中心對齊 (256, 474)，再用下半身像素做 ±5px 位移微調
  4. FACE_ONLY 裡的動作（talking）只取臉部變化區貼回第 1 格身體，身體完全不動
  5. 依 ORDERS 寫 timing.json（12fps）
"""
import argparse
import glob
import json
import os
import re
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CHAR_DIR = os.path.join(ROOT, 'hyperframes-project', 'assets', 'characters')
TIMELINE = os.path.join(ROOT, 'tools', 'lib', 'timeline.mjs')

SIZE, FOOT_Y, CX = 512, 474, 256      # 與 v3_Anchored 舊素材相同的 512 畫布、腳底高度、水平中心
COLS, ROWS = 3, 2
FPS = 12
FACE_ONLY = {'talking'}               # 只換臉、不換身體的動作
# 臉部範圍下緣（角色身高的比例，領巾以上）；只在這範圍內找會變的臉部像素
FACE_BOTTOM = {'Cooper': 0.45, 'Cora': 0.55, 'Max': 0.47}
ZH = {'idle': '待機', 'talking': '說話嘴型', 'listening': '聆聽點頭', 'thinking': '思考', 'greeting': '打招呼',
      'goodbye': '再見揮手', 'guide_left': '向左指導', 'guide_right': '向右指導', 'encourage': '鼓勵比讚',
      'eureka': '恍然大悟', 'surprised': '驚訝', 'oops': '猜錯'}


def seq(*holds):
    """每格停幾個影格 → keyframe_order_zero_based"""
    return [k for k, n in enumerate(holds) for _ in range(n)]


# 播放節奏（每格停幾個 1/12 秒）。表上沒有的動作用 DEFAULT_ORDER（每格 4 影格，共 2 秒）
ORDERS = {
    'idle':        seq(12, 6, 2, 2, 2, 6),   # 大部分時間睜眼，眨眼那幾格快速帶過
    'talking':     seq(3, 3, 3, 3, 3, 3),    # 嘴型換快一點才像在講話
    'greeting':    seq(3, 3, 3, 3, 3, 3),
    'thinking':    seq(3, 3, 9, 3, 3, 3),    # 停在摸下巴那格
    'guide_left':  seq(3, 3, 3, 9, 3, 3),    # 停在手伸直那格
    'guide_right': seq(3, 3, 3, 9, 3, 3),
    'encourage':   seq(3, 3, 6, 6, 3, 3),
    'eureka':      seq(3, 3, 6, 6, 3, 3),
    'surprised':   seq(3, 3, 6, 6, 3, 3),
    'oops':        seq(3, 3, 6, 6, 3, 3),
}
DEFAULT_ORDER = seq(4, 4, 4, 4, 4, 4)


def alpha_box(a, thr=128):
    ys, xs = np.where(a > thr)
    return (xs, ys) if len(ys) else (None, None)


def check_sheet(path, im):
    """回傳 (錯誤清單, 警告清單)"""
    errs, warns = [], []
    if im.size != (1536, 1024):
        warns.append(f'尺寸 {im.size[0]}×{im.size[1]}，預期 1536×1024（仍照 3×2 切）')
    a = np.array(im)[:, :, 3]
    if (a == 0).mean() < 0.3:
        errs.append('不是真的透明背景（透明像素不到 30%），請 ChatGPT 重生')
    cw, ch = im.size[0] // COLS, im.size[1] // ROWS
    for i in range(COLS * ROWS):
        r, c = divmod(i, COLS)
        cell = a[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw] > 20
        if not cell.any():
            errs.append(f'第 {i + 1} 格是空的')
        elif cell[0].any() or cell[-1].any() or cell[:, 0].any() or cell[:, -1].any():
            warns.append(f'第 {i + 1} 格角色碰到格子邊緣，可能被切到')
    return errs, warns


def cells(im):
    cw, ch = im.size[0] // COLS, im.size[1] // ROWS
    return [im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)) for r in range(ROWS) for c in range(COLS)]


STRAY_RATIO = 0.02  # 比最大塊小 2% 以下、又跟身體分開的碎塊視為去背殘影


def strip_strays(cell):
    """新增：清掉跟角色身體分開的小碎塊（Max goodbye 尾巴旁的半透明殘影），回傳 (清好的格, 清掉的像素數)"""
    a = np.array(cell)
    # 用 alpha>128 分塊：殘影跟身體之間常有一圈 20~60 的淡邊連著，門檻太低會被當成同一塊
    # copy：fromarray 的圖是唯讀，floodfill 會靜默不生效
    lab = Image.fromarray(((a[:, :, 3] > 128) * 255).astype(np.uint8)).copy()
    sizes = {}
    for k in range(1, 255):  # floodfill 逐塊標號：255＝還沒標的前景
        ys, xs = np.where(np.array(lab) == 255)
        if not len(ys):
            break
        ImageDraw.floodfill(lab, (int(xs[0]), int(ys[0])), k)
        sizes[k] = int((np.array(lab) == k).sum())
    if len(sizes) < 2:
        return cell, 0
    big = max(sizes.values())
    L = np.array(lab)
    small = [k for k, n in sizes.items() if n < big * STRAY_RATIO]
    if not small:
        return cell, 0
    dil = lambda m, px: np.array(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(px * 2 + 1))) > 0
    # 碎塊連同外圍 15px 的淡邊一起清，但身體（alpha>128 的大塊）外 2px 以內的抗鋸齒邊要留著
    drop = dil(np.isin(L, small), 15) & ~dil(np.isin(L, [k for k in sizes if k not in small]), 2) & (a[:, :, 3] > 0)
    a[drop, 3] = 0
    return Image.fromarray(a), int(drop.sum())


def place(cell, scale):
    """縮放後把腳底中心貼到 (CX, FOOT_Y)"""
    w, h = round(cell.size[0] * scale), round(cell.size[1] * scale)
    im = cell.resize((w, h), Image.LANCZOS)
    xs, ys = alpha_box(np.array(im)[:, :, 3])
    bot = ys.max()
    feet = xs[ys > bot - 25]
    can = Image.new('RGBA', (SIZE, SIZE))
    can.paste(im, (round(CX - (feet.min() + feet.max()) / 2), FOOT_Y - bot), im)
    return can


def shift(im, dx, dy):
    return im.transform(im.size, Image.AFFINE, (1, 0, -dx, 0, 1, -dy))


def refine(ref, img, r=5):
    """用腳底往上 120px（短褲＋鞋，手不會出現的區域）找與第 1 格最小差異的位移"""
    R = np.array(ref).astype(float)[FOOT_Y - 120:FOOT_Y + 4]
    best = (1e9, 0, 0)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            d = np.abs(np.array(shift(img, dx, dy)).astype(float)[FOOT_Y - 120:FOOT_Y + 4] - R).mean()
            if d < best[0]:
                best = (d, dx, dy)
    return shift(img, best[1], best[2]), best


def face_only(frames, face_bottom):
    """第 2 格以後只保留臉部有變化的區域，其餘用第 1 格身體"""
    base = np.array(frames[0]).astype(float)
    _, ys = alpha_box(base[:, :, 3])
    top, h = ys.min(), ys.max() - ys.min()
    out = [frames[0]]
    for f in frames[1:]:
        arr = np.array(f).astype(float)
        d = np.abs(arr - base).max(axis=2)
        d[:top] = 0
        d[int(top + h * face_bottom):] = 0
        m = Image.fromarray(((d > 45) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(5))
        k = np.array(m).astype(float)[:, :, None] / 255
        out.append(Image.fromarray((arr * k + base * (1 - k)).round().astype(np.uint8)))
    return out


def clean(im):
    """清掉幾乎透明的殘點、把 ChatGPT 的 254 補成完全不透明"""
    a = np.array(im)
    al = a[:, :, 3]
    al[al < 8] = 0
    al[al > 245] = 255
    return Image.fromarray(a)


def ref_height(who):
    """該角色現有 talking 第 1 格的身高；動作表第 1 格是同一個站姿，縮到一樣高"""
    p = os.path.join(CHAR_DIR, who, 'talking', 'keyframes', 'keyframe_01.png')
    if not os.path.exists(p):
        sys.exit(f'找不到 {p}，請用 --height 指定目標身高（512 畫布內的像素）')
    _, ys = alpha_box(np.array(Image.open(p).convert('RGBA'))[:, :, 3])
    return ys.max() - ys.min()


def write_preview(name, frames, order, outdir):
    os.makedirs(outdir, exist_ok=True)
    flat = []
    for f in frames:
        bg = Image.new('RGBA', f.size, (120, 160, 120, 255))
        bg.alpha_composite(f)
        flat.append(bg.convert('RGB'))
    seq_frames = [flat[i] for i in order] * 3
    seq_frames[0].save(os.path.join(outdir, f'{name}.gif'), save_all=True, append_images=seq_frames[1:],
                       duration=round(1000 / FPS), loop=0)
    sheet = Image.new('RGB', (SIZE * len(flat), SIZE))
    for i, f in enumerate(flat):
        sheet.paste(f, (i * SIZE, 0))
    sheet.save(os.path.join(outdir, f'{name}-frames.png'))


def known_actions(who):
    """讀 timeline.mjs 的 ACTIONS，提醒新動作要登記（沒登記的動作 build 會報錯）"""
    src = open(TIMELINE, encoding='utf-8').read()
    m = re.search(rf"^\s*{who}:\s*\[([^\]]*)\]", src, re.M)
    return set(re.findall(r"'([a-z_]+)'", m.group(1))) if m else set()


def main():
    ap = argparse.ArgumentParser(description='ChatGPT 角色動作表 → 產線逐格素材')
    ap.add_argument('who', choices=sorted(FACE_BOTTOM))
    ap.add_argument('sheets', help='動作表資料夾（<角色小寫>-<動作>.png）')
    ap.add_argument('--only', help='只處理這些動作，逗號分隔（例如 idle,talking）')
    ap.add_argument('--height', type=int, help='目標身高（預設讀該角色現有 talking 第 1 格）')
    ap.add_argument('--dry', action='store_true', help='只檢查，不寫入素材')
    args = ap.parse_args()

    prefix = args.who.lower() + '-'
    files = sorted(f for f in glob.glob(os.path.join(os.path.expanduser(args.sheets), prefix + '*.png')))
    only = set(args.only.split(',')) if args.only else None
    jobs = []
    for f in files:
        act = os.path.basename(f)[len(prefix):-4].replace('-', '_')
        if not only or act in only:
            jobs.append((act, f))
    if not files:
        sys.exit(f'{args.sheets} 裡沒有 {prefix}*.png')
    if not jobs:
        sys.exit(f'--only 指定的動作在資料夾裡都找不到對應檔案：{args.only}')

    # 先讀目標身高：talking 若在這批裡，寫入後再讀就會讀到自己
    target_h = args.height or ref_height(args.who)
    print(f'{args.who}：{len(jobs)} 個動作，目標身高 {target_h}px（512 畫布）')

    failed, first_masks = [], {}
    for act, f in jobs:
        im = Image.open(f).convert('RGBA')
        errs, warns = check_sheet(f, im)
        for w in warns:
            print(f'  ⚠ {act}：{w}')
        if errs:
            for e in errs:
                print(f'  ✗ {act}：{e}')
            failed.append(act)
            continue

        cs, stray = [], []
        for i, c in enumerate(cells(im)):
            c, n = strip_strays(c)
            cs.append(c)
            if n:
                stray.append(f'{i + 1}')
        if stray:
            print(f'  · {act}：第 {"、".join(stray)} 格清掉跟身體分開的小碎塊（去背殘影），請看 _preview 確認沒刪到該留的東西')
        _, ys = alpha_box(np.array(cs[0])[:, :, 3])
        scale = target_h / (ys.max() - ys.min())
        frames = [place(c, scale) for c in cs]
        aligned = [frames[0]]
        worst = 0
        for fr in frames[1:]:
            g, (d, _, _) = refine(frames[0], fr)
            aligned.append(g)
            worst = max(worst, d)
        if act in FACE_ONLY:
            aligned = face_only(aligned, FACE_BOTTOM[args.who])
        aligned = [clean(x) for x in aligned]
        first_masks[act] = np.array(aligned[0])[:, :, 3] > 128

        order = ORDERS.get(act, DEFAULT_ORDER)
        note = '（只換臉）' if act in FACE_ONLY else ''
        # 下半身差異 >3 代表腳或褲子每格不同，播起來會抖
        print(f'  ✓ {act}{note}：縮放 {scale:.3f}、下半身最大差異 {worst:.1f}{"  ⚠ 偏高，下半身可能會抖" if worst > 3 else ""}、'
              f'{len(order) / FPS:.2f} 秒')
        write_preview(f'{args.who.lower()}_{act}', aligned, order, os.path.join(os.path.dirname(f), '_preview'))

        if args.dry:
            continue
        kd = os.path.join(CHAR_DIR, args.who, act, 'keyframes')
        os.makedirs(kd, exist_ok=True)
        for old in glob.glob(os.path.join(kd, 'keyframe_*.png')):
            os.remove(old)  # 舊版 4 格要清掉，不然多出來的檔案會混淆
        for i, x in enumerate(aligned):
            x.save(os.path.join(kd, f'keyframe_{i + 1:02d}.png'))
        tm = {'character': args.who, 'action': act, 'label_zh_tw': ZH.get(act, act), 'fps': FPS,
              'duration_seconds': round(len(order) / FPS, 3), 'frame_count': len(order),
              'keyframe_order_zero_based': order, 'loop': True}
        with open(os.path.join(CHAR_DIR, args.who, act, 'timing.json'), 'w', encoding='utf-8') as fp:
            json.dump(tm, fp, ensure_ascii=False, indent=2)

    # 起始姿勢一致性：各動作第 1 格的輪廓和多數不同，換動作時手會跳位置
    if len(first_masks) > 1:
        ref_act = 'idle' if 'idle' in first_masks else next(iter(first_masks))
        ref = first_masks[ref_act]
        odd = [a for a, m in first_masks.items() if (m & ref).sum() / (m | ref).sum() < 0.9]
        if odd:
            print(f'  ⚠ 起始姿勢跟 {ref_act} 不同：{"、".join(odd)}（換動作時手會跳一下）')

    missing = sorted({a for a, _ in jobs if a not in failed} - known_actions(args.who))
    if missing:
        print(f'  → 新動作要加進 tools/lib/timeline.mjs 的 ACTIONS.{args.who}，以及 SKILL.md 動作對照表：{"、".join(missing)}')
    print(f'預覽：{os.path.join(os.path.dirname(jobs[0][1]), "_preview")}')
    if failed:
        print(f'失敗 {len(failed)} 個：{"、".join(failed)}')
        sys.exit(1)


if __name__ == '__main__':
    main()
