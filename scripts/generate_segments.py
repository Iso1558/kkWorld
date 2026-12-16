#!/usr/bin/env python3
"""生成词根词缀切分字段 `word.segments`（原地分段高亮用）。

输入：data/dictionary.full.json
输出：data/dictionary.full.json + public/data/dictionary.json（两份保持一致）

运行：
    python3 scripts/generate_segments.py          # 仅统计、抽样，不写盘
    python3 scripts/generate_segments.py --write  # 统计抽样后写盘

算法（best-effort）：
1. 解析 breakdown 中 `→` / `->` 之前的 token 序列（字母 token + 中文含义）。
2. 用全局字符对齐（Needleman-Wunsch）把 token 串对齐到原词，得到每个
   token 在原词上的字面片段；片段间缺口并入前一片段，保证各片段严格
   按序拼接等于原词（用于处理 active+ity→activity、ag+ent+cy→agency
   这类词形变化）。
3. 按 root/prefix/suffix/other 归类（root 依据词根变体匹配）。
4. 仅当得到 >=2 个非空片段时写入 word.segments，否则不写该字段。
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FULL = ROOT / "data" / "dictionary.full.json"
PUBLIC = ROOT / "public" / "data" / "dictionary.json"

TOKEN_RE = re.compile(r"^\s*([A-Za-z][A-Za-z\-]*)\s*(.*)$", re.DOTALL)


def parse_tokens(breakdown: str) -> list[dict]:
    """从 breakdown 中解析出 (token, meaning) 序列。"""
    before = re.split(r"->|→", breakdown)[0]
    tokens: list[dict] = []
    for part in before.split("+"):
        part = part.strip()
        if not part:
            continue
        m = TOKEN_RE.match(part)
        if not m:
            continue  # 纯中文说明，无字母 token
        raw = m.group(1)
        rest = m.group(2).strip()
        token = re.sub(r"[^a-z]", "", raw.lower())
        if not token:
            continue
        meaning = ""
        pm = re.search(r"[（(]([^）)]*)[）)]", rest)
        if pm:
            meaning = pm.group(1).strip()
        else:
            cm = re.search(r"[\u4e00-\u9fff][\u4e00-\u9fff，,、:：;；\s]*", rest)
            if cm:
                meaning = cm.group(0).strip("，,、:：;； ")
        tokens.append({"token": token, "meaning": meaning})
    return tokens


def align(conc: str, word: str) -> list[int | None]:
    """全局对齐；返回 conc 每个字符映射到的 word 下标（None 表示被删除）。"""
    n, m = len(conc), len(word)
    MATCH, MIS, GAP = 2, -1, -1
    dp = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        dp[i][0] = dp[i - 1][0] + GAP
    for j in range(1, m + 1):
        dp[0][j] = dp[0][j - 1] + GAP
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            s = MATCH if conc[i - 1] == word[j - 1] else MIS
            dp[i][j] = max(dp[i - 1][j - 1] + s, dp[i - 1][j] + GAP, dp[i][j - 1] + GAP)

    mapping: list[int | None] = [None] * n
    i, j = n, m
    while i > 0 and j > 0:
        s = MATCH if conc[i - 1] == word[j - 1] else MIS
        if dp[i][j] == dp[i - 1][j - 1] + s:
            mapping[i - 1] = j - 1
            i -= 1
            j -= 1
        elif dp[i][j] == dp[i - 1][j] + GAP:
            mapping[i - 1] = None
            i -= 1
        else:
            j -= 1
    return mapping


def root_variants(root_text: str, variants: list[str]) -> list[str]:
    vs: list[str] = []
    for part in re.split(r"[/,，、\s]+", root_text or ""):
        v = re.sub(r"[^a-z]", "", part.lower())
        if v:
            vs.append(v)
    for v in variants or []:
        v2 = re.sub(r"[^a-z]", "", str(v).lower())
        if v2 and v2 not in vs:
            vs.append(v2)
    return vs


def build_segments(word: str, tokens: list[dict]) -> list[dict] | None:
    conc = "".join(t["token"] for t in tokens)
    mapping = align(conc, word.lower())
    raw: list[dict] = []
    pos = 0
    for t in tokens:
        length = len(t["token"])
        idxs = [mapping[k] for k in range(pos, pos + length) if mapping[k] is not None]
        pos += length
        if idxs:
            raw.append({"token": t, "start": min(idxs), "end": max(idxs)})

    if len(raw) < 2:
        return None

    # 缺口并入前一片段，保证覆盖整个原词且无重叠。
    segments: list[dict] = []
    for idx, seg in enumerate(raw):
        s, e = seg["start"], seg["end"]
        if idx == 0:
            s = 0
        if idx == len(raw) - 1:
            e = len(word) - 1
        else:
            nxt = raw[idx + 1]["start"]
            if nxt > e + 1:
                e = nxt - 1
        segments.append({"token": seg["token"], "start": s, "end": e})
    return segments


def classify(segments: list[dict], variants: list[str]) -> list[str]:
    def is_root(tok: str) -> bool:
        for v in variants:
            if tok == v:
                return True
            if len(v) >= 2 and len(tok) >= 2 and (v in tok or tok in v):
                return True
        return False

    kinds: list[str] = []
    n = len(segments)
    for i, seg in enumerate(segments):
        if is_root(seg["token"]["token"]):
            kinds.append("root")
        elif i == 0:
            kinds.append("prefix")
        elif i == n - 1:
            kinds.append("suffix")
        else:
            kinds.append("other")
    return kinds


def segment_word(word: str, breakdown: str, variants: list[str]) -> list[dict] | None:
    tokens = parse_tokens(breakdown)
    if len(tokens) < 2:
        return None
    segs = build_segments(word, tokens)
    if not segs:
        return None
    kinds = classify(segs, variants)
    out: list[dict] = []
    for seg, kind in zip(segs, kinds):
        text = word[seg["start"] : seg["end"] + 1]
        if not text:
            return None
        item: dict = {"text": text, "kind": kind}
        meaning = (seg["token"]["meaning"] or "").strip()
        if meaning:
            item["meaning"] = meaning
        out.append(item)
    if "".join(s["text"] for s in out).lower() != word.lower():
        return None
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true", help="写回两个 dictionary.json")
    args = parser.parse_args()

    data = json.loads(FULL.read_text(encoding="utf-8"))

    total = 0
    with_segments = 0
    samples: list[dict] = []
    kinds_counter = {"root": 0, "prefix": 0, "suffix": 0, "other": 0}

    for root in data["roots"]:
        variants = root_variants(root.get("root", ""), root.get("variants", []))
        for word in root["words"]:
            total += 1
            segs = segment_word(word["word"], word.get("breakdown", ""), variants)
            if segs:
                with_segments += 1
                for s in segs:
                    kinds_counter[s["kind"]] += 1
            if args.write:
                if segs:
                    word["segments"] = segs
                else:
                    word.pop("segments", None)
            if len(samples) < 20 and segs:
                samples.append({"word": word["word"], "breakdown": word["breakdown"], "segments": segs})

    print(f"单词总数：{total}")
    print(f"生成 segments 的词：{with_segments}（{with_segments / total * 100:.1f}%）")
    print(f"片段类型统计：{kinds_counter}")
    print("抽样示例：")
    for s in samples:
        display = " · ".join(f"{x['text']}({x['kind']})" for x in s["segments"])
        print(f"  {s['word']:14s} {display}")
        print(f"    breakdown: {s['breakdown']}")

    if args.write:
        FULL.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        shutil.copyfile(FULL, PUBLIC)
        print("已写回：")
        print(f"  {FULL}")
        print(f"  {PUBLIC}")
    else:
        print("（未写盘，确认无误后加 --write 重新运行）")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001
        print(f"错误：{exc}", file=sys.stderr)
        sys.exit(1)
