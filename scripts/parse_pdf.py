#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
词根词缀讲义 PDF -> 结构化 JSON 解析器 v7（适配 md-plain 版面归组提取）

输入源：workbuddy-pdf -f md-plain 提取的 Markdown（版面归组，比 -f md 更规整）

md-plain 产物结构特征（与旧 -f md 完全不同）：
1. 页码标记：`<!-- page N -->`（小写，无空格），共 788 页
2. 版面语义标记：`<!-- header -->` / `<!-- footer -->` / `<!-- watermark -->` 独立注释块
3. 目录区：真正的制表符表格 `字根A\t14`
4. 总览区词根行：恒定 4 列表格 `| act/ag | 做、行动、驱动 | 啊gogogo | ⭐⭐⭐⭐⭐ |`
5. 正文词根标题：`| act/ag做、行动、驱动 |`（词根名+释义同一单元格，无 = 干扰）
6. 溯源故事：`| 溯源故事：... |` 独立单元格
7. 单词：`| agent/.../n.释义<br>【词根词缀】...<br>【助记】...<br>... |`（字段用 <br> 分隔）

相比 v6（针对 -f md）的核心优势：
- 页码不再粘连单词（根除 216 词丢失问题）
- 总览区是 4 列表格，词根名/释义精确可提取（无需正则猜测边界）
- 单词字段用 <br> 规整分隔，字段标签统一
"""

import re
import json
import sys
from pathlib import Path

# 字段标签 -> JSON 字段映射（md-plain 统一为这些标签）
FIELD_MAP = {
    "词根词缀": "breakdown",
    "助记": "mnemonic",
    "固定搭配": "collocations",
    "真题原句": "exampleSentence",
    "真题": "exampleSentence",
    "例句": "exampleSentence",
    "补充注意": "notes",
}

# 字段标签正则（支持带/不带冒号）
FIELD_RE = re.compile(r"【(词根词缀|助记|固定搭配|真题原句|真题|例句|补充注意)】[:：]?\s*")


def detect_kind(name_cell):
    """
    识别词根的 kind（root / prefix / suffix）。

    仅依据总览区的排版级标注（权威、可靠）：
    1. 括号标注：（前缀）/（后缀）
    2. 连字符位置：xxx- 为前缀（prefix），-xxx 为后缀（suffix）
    不使用释义关键词（「前缀型构词」等字样会误伤词根）。

    返回 'prefix' / 'suffix' / 'root'。
    """
    cell = name_cell
    # 1. 括号标注：（前缀）/（后缀）
    if "（前缀）" in cell or "(前缀)" in cell:
        return "prefix"
    if "（后缀）" in cell or "(后缀)" in cell:
        return "suffix"
    # 2. 连字符位置（去掉括号标注后判断首尾连字符）
    name_only = re.sub(r"[（(](前缀|后缀)[）)]", "", cell).strip()
    if name_only.startswith("-"):
        return "suffix"
    if name_only.endswith("-"):
        return "prefix"
    return "root"


def extract_root_whitelist(raw_markdown):
    """
    从总览区提取词根名白名单 + 词根名→释义映射 + 词根名→kind 映射。
    md-plain 中总览区词根行是恒定 4 列表格：| 词根名 | 释义 | 助记 | 星级 |
    ⭐ 是总览区词根行的唯一特征（正文词根行、单词行都不含 ⭐）。
    返回 (whitelist, meaning_map, kind_map)。
    """
    whitelist = set()
    meaning_map = {}
    kind_map = {}

    for line in raw_markdown.split("\n"):
        line = line.strip()
        if "⭐" not in line:
            continue
        # 4 列表格：| 词根名 | 释义 | 助记 | 星级 |
        cells = [c.strip() for c in line.strip("|").split("|")]
        if len(cells) < 2:
            continue
        name = cells[0].strip()
        meaning = cells[1].strip() if len(cells) > 1 else ""

        # 识别 kind（用原始 name 单元格，含括号/连字符标注）
        kind = detect_kind(name)

        name = name.strip().rstrip("-")
        if not name:
            continue
        # 去掉 = 英文释义部分 和 （前缀）（后缀）标注
        pure = re.split(r"\s*=\s*", name)[0].strip()
        pure = re.sub(r"[（(](前缀|后缀)[）)]", "", pure).strip().rstrip("-")
        if pure and len(pure) >= 2:
            whitelist.add(pure)
            if meaning and pure.lower() not in meaning_map:
                meaning_map[pure.lower()] = meaning
            # 记录 kind 映射（分段也继承同 kind）
            # 关键：同时记录「带连字符」和「去连字符」两种形态作 key，
            # 因为正文词根标题的连字符可能被排版吃掉（如总览区 -tent 对应正文 tent）
            for key_form in {pure.lower(), pure.lower().lstrip("-").rstrip("-")}:
                if key_form not in kind_map:
                    kind_map[key_form] = kind
            for seg in pure.lower().split("/"):
                seg = seg.strip()
                if len(seg) >= 2:
                    seg_clean = seg.lstrip("-").rstrip("-")
                    for key_form in {seg, seg_clean}:
                        if key_form not in kind_map:
                            kind_map[key_form] = kind
                    if seg not in meaning_map:
                        meaning_map[seg] = meaning

    return whitelist, meaning_map, kind_map


def parse_markdown(md_path):
    raw = Path(md_path).read_text(encoding="utf-8")

    # 按页分割（md-plain 用小写 page 标记）
    page_blocks = re.split(r"<!-- page (\d+) -->", raw)
    # page_blocks 结构：[前置内容, "1", 内容1, "2", 内容2, ...]
    pages = []
    for i in range(1, len(page_blocks), 2):
        num = int(page_blocks[i])
        content = page_blocks[i + 1]
        pages.append((num, content))

    # 目录区 = Page 1-13，正文区 = Page 15 起
    body_lines = []
    for num, content in pages:
        if num < 15:
            continue
        for ln in content.split("\n"):
            ln = ln.strip()
            if not ln:
                continue
            # 跳过版面语义标记行（header/footer/watermark 是注释块，取其内容行时会残留文字，
            # 但 md-plain 已把它们包裹在 <!-- --> 注释里，这里只跳过纯注释行）
            if ln.startswith("<!--"):
                continue
            # 跳过总览区词根行（含 ⭐，正文不包含 ⭐）
            if "⭐" in ln:
                continue
            # 跳过表格分隔行
            if ln == "|---|" or re.fullmatch(r"\|[\s\-|]*\|", ln):
                continue
            body_lines.append(ln)

    # 提取词根白名单 + 释义映射 + kind 映射
    whitelist, meaning_map, kind_map = extract_root_whitelist(raw)
    wl_lower = {w.lower() for w in whitelist}
    # 白名单分段集合：把 "circ/cyc" 展开为 {circ, cyc}，用于正文标题的分段匹配
    # 处理 "circ/cyc/circum"（正文）vs "circ/cyc"（白名单）这类斜杠组合不完全对齐的情况
    wl_segments = set()
    for w in wl_lower:
        wl_segments.add(w)
        for seg in w.split("/"):
            seg = seg.strip()
            if len(seg) >= 2:
                wl_segments.add(seg)

    roots = []
    cur_root = None
    cur_word = None
    root_seq = 0  # 词根首次出现序号，用于 order 字段（按讲义顺序稳定排序）

    def flush_word():
        nonlocal cur_word
        if cur_word and cur_word.get("word") and cur_root is not None:
            cur_root["words"].append(cur_word)
        cur_word = None

    def flush_root():
        nonlocal cur_root
        if cur_root and cur_root.get("root"):
            roots.append(cur_root)
        cur_root = None

    def strip_cell(line):
        """去掉单元格包裹的 | 和首尾空白。"""
        line = line.strip()
        if line.startswith("|"):
            line = line[1:]
        if line.endswith("|"):
            line = line[:-1]
        return line.strip()

    # 音标特征字符（用于排除单词行被误判为词根标题）
    PHONETIC_CHARS = set("ˈˌːɒɔəɛɪʊʌæɑɜθðʃʒŋ")

    def is_word_cell(text):
        """判断单元格内容是否为单词（含真实音标 /.../）。"""
        return bool(re.search(r"/[^/\s]*[ˈˌːɒɔəɛɪʊʌæɑɜθðʃʒŋ][^/\s]*/", text))

    def match_root_title(text):
        """
        从正文词根标题单元格提取 (词根名, 释义)。
        md-plain 中词根标题 = "act/ag做、行动、驱动"（词根名+中文释义，无分隔符）。
        区别于单词行：单词含真实音标 /.../。
        """
        # 排除单词单元格
        if is_word_cell(text):
            return None, None
        # 词根名候选：行首字母组合（含 / - = ( )）
        m = re.match(r"^([a-zA-Z][a-zA-Z/\-]*(?:\([a-z]*\))?[a-zA-Z\-]*)\s*", text)
        if not m:
            return None, None
        candidate = m.group(1).strip()
        candidate_clean = candidate.rstrip("-")
        pure = re.split(r"\s*=\s*", candidate_clean)[0].strip()
        pure_lower = pure.lower()
        # 白名单校验：精确匹配，或 / 分段任一段在白名单（双向：正文分段 vs 白名单分段集合）
        if pure_lower not in wl_lower:
            segments = [s.strip() for s in pure_lower.split("/") if s.strip()]
            if not any(seg in wl_segments for seg in segments):
                return None, None
        # 释义 = 词根名之后的内容，截断到"溯源故事"
        rest = text[len(candidate):].strip()
        rest = re.sub(r"^=\s*[a-zA-Z][a-zA-Z,\s]*(?=\s|$)", "", rest).strip()
        meaning = re.split(r"溯源故事[:：]", rest)[0].strip()
        # 释义必须以中文开头
        if meaning and not re.match(r"^[\u4e00-\u9fff]", meaning):
            meaning = ""
        return pure, meaning

    for line in body_lines:
        cell = strip_cell(line)
        if not cell:
            continue

        # 裸字段行（独立成行，非单元格）：【助记】/【固定搭配】等，追加到当前单词
        # 注意：一行内可能含多个字段（双空格分隔），用 finditer 遍历全部
        if cell.startswith("【") and cur_word is not None:
            fms = list(FIELD_RE.finditer(cell))
            if fms:
                for i, fm in enumerate(fms):
                    field = fm.group(1)
                    val_start = fm.end()
                    val_end = fms[i + 1].start() if i + 1 < len(fms) else len(cell)
                    val = cell[val_start:val_end].strip()
                    apply_field(cur_word, field, val)
                continue

        # 溯源故事单元格
        if cell.startswith("溯源故事"):
            m = re.match(r"溯源故事[:：]\s*(.*)$", cell)
            if m and cur_root is not None:
                cur_root["etymology"] = m.group(1).strip()
            continue

        # 词根标题单元格
        name, meaning = match_root_title(cell)
        if name:
            flush_word()
            flush_root()
            if not meaning:
                # 回填：精确匹配，或分段匹配（curr -> curr/curs 的分段映射）
                meaning = meaning_map.get(name.lower(), "")
                if not meaning:
                    for seg in name.lower().split("/"):
                        seg = seg.strip()
                        if seg in meaning_map:
                            meaning = meaning_map[seg]
                            break
            root_seq += 1
            # 回填 kind：精确匹配 → 分段匹配，缺省 root
            kind = kind_map.get(name.lower(), "root")
            if kind == "root":
                for seg in name.lower().split("/"):
                    seg = seg.strip()
                    if seg in kind_map:
                        kind = kind_map[seg]
                        break
            cur_root = {
                "id": f"root_{name.replace('/', '_')}",
                "root": name,
                "meaning": meaning,
                "etymology": "",
                "variants": [],
                "kind": kind,
                "order": root_seq,
                "words": [],
            }
            continue

        # 单词单元格（含真实音标）
        if is_word_cell(cell) and cur_root is not None:
            flush_word()
            # 用 <br> 切分字段，但音标和词性在第一个 <br> 之前
            parts = cell.split("<br>")
            head = parts[0].strip()

            # 解析单词头部：word /phonetic/ pos 释义
            wm = re.match(
                r"^([a-zA-Z][a-zA-Z\-']*)\s*(/[\u0250-\u02af\u00e0-\u00ffA-Za-zˈˌːɡŋʃʒθð\s]*?/)\s*(?:释义[:：]\s*)?(.*)$",
                head,
            )
            if not wm:
                continue
            w = wm.group(1)
            phonetic = wm.group(2)
            rest = wm.group(3).strip()

            pos = ""
            meaning_text = rest
            pos_m = re.match(
                r"^((?:n|v|adj|adv|prep|conj|num|pron|art|int|vt|vi|abbr|a)\.?(?:&(?:n|v|adj|adv|prep|conj|num|pron|art|int|vt|vi|abbr|a)\.?)?)",
                rest,
            )
            if pos_m:
                raw_pos = pos_m.group(1)
                parts_pos = [p if p.endswith(".") else p + "." for p in re.split(r"&", raw_pos)]
                pos = "&".join(parts_pos)
                meaning_text = rest[len(raw_pos):].lstrip()

            # 处理 meaning_text 中行尾紧跟的字段（如 "敌意【词根词缀】：anim...")
            if "【" in meaning_text:
                # 找到第一个字段标签的位置
                fm_head = FIELD_RE.search(meaning_text)
                if fm_head:
                    head_meaning = meaning_text[:fm_head.start()].strip()
                    cur_word = {
                        "id": f"word_{w}",
                        "word": w,
                        "phonetic": phonetic,
                        "pos": pos,
                        "meaning": head_meaning,
                        "breakdown": "",
                        "mnemonic": "",
                        "collocations": [],
                        "exampleSentence": "",
                        "exampleSource": "",
                        "notes": "",
                    }
                    # 用 FIELD_RE 遍历 meaning_text 中的所有字段
                    for fm2 in FIELD_RE.finditer(meaning_text):
                        field = fm2.group(1)
                        val_start = fm2.end()
                        val_end = len(meaning_text)
                        nxt = FIELD_RE.search(meaning_text, val_start)
                        if nxt:
                            val_end = nxt.start()
                        val = meaning_text[val_start:val_end].strip()
                        apply_field(cur_word, field, val)
                    # 继续处理 <br> 分隔的字段（如果还有）
                    for seg in parts[1:]:
                        seg = seg.strip()
                        if not seg:
                            continue
                        fm = FIELD_RE.match(seg)
                        if fm:
                            field = fm.group(1)
                            val = seg[fm.end():].strip()
                            apply_field(cur_word, field, val)
                        else:
                            if cur_word.get("exampleSentence"):
                                cur_word["exampleSentence"] += " " + seg
                    continue
            cur_word = {
                "id": f"word_{w}",
                "word": w,
                "phonetic": phonetic,
                "pos": pos,
                "meaning": meaning_text,
                "breakdown": "",
                "mnemonic": "",
                "collocations": [],
                "exampleSentence": "",
                "exampleSource": "",
                "notes": "",
            }

            # 解析 <br> 分隔的字段
            for seg in parts[1:]:
                seg = seg.strip()
                if not seg:
                    continue
                fm = FIELD_RE.match(seg)
                if fm:
                    field = fm.group(1)
                    val = seg[fm.end():].strip()
                    apply_field(cur_word, field, val)
                else:
                    # 非字段标签的续行（如例句的译文续行），附加到 exampleSentence
                    if cur_word.get("exampleSentence"):
                        cur_word["exampleSentence"] += " " + seg
            continue

    flush_word()
    flush_root()

    # 后处理：合并同名词根，过滤 0 词词根，保留首次出现顺序（order）
    merged = {}
    for r in roots:
        key = r["root"].lower()
        if key not in merged:
            merged[key] = r
        else:
            existing = merged[key]
            if len(r["words"]) > len(existing["words"]):
                if not r.get("etymology") and existing.get("etymology"):
                    r["etymology"] = existing["etymology"]
                # 保留首次出现的 order
                r["order"] = existing.get("order", r.get("order", 0))
                merged[key] = r
            elif r.get("etymology") and not existing.get("etymology"):
                existing["etymology"] = r["etymology"]
    roots = [r for r in merged.values() if len(r["words"]) > 0]
    # 按 order 排序（讲义出现顺序），缺失 order 的兜底到末尾
    roots.sort(key=lambda r: r.get("order", 10**9))
    return roots, whitelist


def apply_field(word, field, val):
    val = val.strip()
    if field == "词根词缀":
        word["breakdown"] = val
    elif field == "助记":
        word["mnemonic"] = val
    elif field == "固定搭配":
        word["collocations"] = [c.strip() for c in re.split(r"[；;]", val) if c.strip()]
    elif field in ("真题原句", "真题", "例句"):
        word["exampleSentence"] = val
    elif field == "补充注意":
        word["notes"] = val


def main():
    md_path = sys.argv[1] if len(sys.argv) > 1 else "data/讲义原文提取-mdplain.md"
    out_path = sys.argv[2] if len(sys.argv) > 2 else "data/roots.sample.json"
    # --full 参数：输出全量词根（否则默认前 30 个样例）
    full = "--full" in sys.argv

    roots, whitelist = parse_markdown(md_path)

    output_roots = roots if full else roots[:30]
    result = {
        "version": "1.0.0",
        "generatedAt": "2026-12-09T00:00:00Z",
        "totalRoots": len(roots),
        "whitelistCount": len(whitelist),
        "roots": output_roots,
    }

    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    Path(out_path).write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

    total_words = sum(len(r["words"]) for r in roots)
    # 统计 kind 分布
    kind_count = {}
    for r in roots:
        k = r.get("kind", "root")
        kind_count[k] = kind_count.get(k, 0) + 1

    print(f"词根白名单：{len(whitelist)} 个")
    print(f"解析词根：{len(roots)} 个，单词：{total_words} 个")
    print(f"kind 分布：{kind_count}")
    print(f"输出 {'全量' if full else '前 30 个样例'} -> {out_path}")
    print()
    for i, r in enumerate(output_roots[:30], 1):
        print(f"{i:2d}. [{r['root']:14s}] {r['meaning'][:16]:18s} kind={r.get('kind','root'):7s} 单词={len(r['words'])}")


if __name__ == "__main__":
    main()
