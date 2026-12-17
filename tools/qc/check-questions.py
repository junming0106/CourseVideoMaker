# 複查講稿：題目有沒有收尾、鬧鐘有沒有用錯、開場／結尾結構、太幼的用語。
#
# 為什麼要這支：
#   - Cooper 問一句、留了 hold 秒數給學生想，如果下一句直接換話題，學生會停在那裡不知道答案（實際踩過 7 次）
#   - 鬧鐘只給題目（quiz: true）；跟著操作、寒暄出鐘，使用者回報很怪
#   - 開場要三個角色打招呼、結尾要三個角色道別；觀眾是小三到國一，不要「小朋友」這類太幼的稱呼
#
# 「沒有收尾」有兩種情況不算，會自動排除：
#   1. 帶做時的確認語（「你也打開了嗎？」）——停頓是給學生跟上，本來就沒有標準答案
#   2. Cooper 自己接答案（「答對了，就是⋯」）——不一定要學生角色來回答
#
# 用法：node gen-script-md.mjs grade3-7.md && python3 check-questions.py
# 改：原本只檢查「thinking＋停頓」有沒有收尾；新增鬧鐘、開場結尾、用語、學習目標、程式總檢查的檢查
import re
import sys

import sys as _sys, os as _os
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "lib"))
from course import cfg, here

MD = sys.argv[1] if len(sys.argv) > 1 else here(cfg["scriptMd"])

# Cooper 自己給答案／收尾時會用到的詞
CLOSERS = ["答對", "沒錯", "就是", "你們都", "可以呀", "不行", "很棒", "完全正確"]
# 帶做時的確認語，不需要答案、也不出鐘；各課程不同，寫在 course.json 的 checkIns
CHECK_INS = cfg["checkIns"]
# 對小三到國一太幼的用語
CHILDISH = ["小朋友", "好棒棒", "好不好呀", "寶貝", "乖乖", "貓咪咪", "狗狗狗"]
CHARS = ["Cooper", "Cora", "Max"]

lines = open(MD, encoding="utf-8").read().split("\n")
DLG = re.compile(r"^- \*\*(\w+)\*\*（(\w+)）：「(.*)」")
dlg = [(i, m) for i, ln in enumerate(lines) if (m := DLG.match(ln))]

errors, warns = [], []

# ① 有停頓的提問要有收尾（題目一定要；其他帶問號的停頓也要）
for i, ln in enumerate(lines):
    if "停頓" not in ln or not DLG.match(ln):
        continue
    is_quiz = "（出鐘）" in ln
    if not is_quiz and "？" not in ln:
        continue
    if any(k in ln for k in CHECK_INS):
        continue
    nxt = [x for x in lines[i + 1:i + 4] if x.startswith("- **")][:2]
    answered = any(("Max" in x or "Cora" in x) for x in nxt) or any(k in "".join(nxt) for k in CLOSERS)
    if not answered:
        errors.append(f"有停頓卻沒有收尾：{ln.strip()[:60]}")

# ② 鬧鐘用錯：帶做確認語不出鐘；出鐘的句子要是問句
for i, ln in enumerate(lines):
    if "（出鐘）" not in ln:
        continue
    if any(k in ln for k in CHECK_INS):
        errors.append(f"跟著操作不要出鐘（拿掉 quiz）：{ln.strip()[:60]}")
    elif "？" not in DLG.match(ln).group(3):
        warns.append(f"出鐘的句子不是問句，確認是不是題目：{ln.strip()[:60]}")

# ③ 開場：前 8 句內三個角色都打招呼；結尾：最後 6 句內三個角色都道別
head = [m for _, m in dlg[:8]]
tail = [m for _, m in dlg[-6:]]
for who in CHARS:
    if not any(m.group(1) == who and m.group(2) == "greeting" for m in head):
        errors.append(f"開場前 8 句沒有 {who} 打招呼（greeting）")
    if not any(m.group(1) == who and m.group(2) == "goodbye" for m in tail):
        errors.append(f"結尾最後 6 句沒有 {who} 道別（goodbye）")

# ④ 用語：太幼的稱呼
for _, m in dlg:
    hit = [w for w in CHILDISH if w in m.group(3)]
    if hit:
        errors.append(f"太幼的用語 {hit}：{m.group(3)[:40]}")

# ⑤ 學習目標要標 goal: true（build 才量得到開口秒數）；程式總檢查頁
if not any("學習目標" in ln for ln in lines if DLG.match(ln)):
    warns.append("沒有台詞標 goal: true（學習目標），build 會改用 goalSeg 段落第一句量")
if not any("`codeCheck`" in ln for ln in lines):
    warns.append("沒有程式總檢查頁（vis: 'codeCheck'）；有角色程式的課，播完整專題前要逐個角色檢查")

quizzes = sum("（出鐘）" in ln for ln in lines)
print(f"題目（出鐘）：{quizzes} 題　錯誤：{len(errors)}　提醒：{len(warns)}")
for e in errors:
    print("  ✖", e)
for w in warns:
    print("  ⚠", w)
sys.exit(1 if errors else 0)
