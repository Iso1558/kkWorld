#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
词根词缀讲义 PDF -> 结构化 JSON 解析器 v4
策略：词根白名单 + 多格式兼容

关键改进：
1. 从目录索引区提取所有合法词根名（白名单），避免普通单词被误判为词根
2. 兼容两种词根标题格式：
   - "act/ag 做、行动、驱动"（前半本）
   - "55 bio = life 生命"（后半本，含英文释义）
3. 兼容两种单词格式：
   - "agent/ˈeɪdʒənt/n.代理人"（音标紧跟单词）
   - "biology /baɪˈɒlədʒi/ 释义：n. 生物学"（音标前有空格 + 释义：前缀）
"""

import re
import json
import sys
from pathlib import Path

def clean_line(line):
    line = line.strip()
    if not line:
        return ""
    if line == "A01 阿鱼词根词缀带背讲义":
        return ""
    if re.fullmatch(r"\d{1,3}", line):
        return ""
    return line

def merge_hyphen_breaks(lines):
    """合并 PDF 硬换行打断的英文单词"""
    merged = []
    i = 0
    while i < len(lines):
        cur = lines[i]
        if i + 1 < len(lines):
            nxt = lines[i + 1]
            if cur and nxt and cur[-1].isalpha() and cur[-1].isascii() \
               and nxt[0].islower() and nxt[0].isascii():
                merged.append(cur + nxt)
                i += 2
                continue
        merged.append(cur)
        i += 1
    return merged

def extract_root_whitelist(raw_markdown):
    """
    从"字根总览区"提取词根名白名单 + 词根名→释义映射。
    总览区 = 每个 "### 字根 X" 标记之后、直到正文开始的内容（跨多页）。
    兼容词根名的各种形态：字母/-/=/()/前缀连字符。
    注意：只从总览区提取（不引入目录区），避免目录区"词根名 vs 单词名"的歧义。
    返回 (whitelist, meaning_map)：meaning_map 用于回填正文标题行缺失的中文释义。
    """
    whitelist = set()
    meaning_map = {}  # 词根名(小写) -> 中文释义

    def add_name(name, meaning):
        name = name.strip().rstrip("-")
        if not name:
            return
        # 去掉 = 英文释义部分
        pure = re.split(r"\s*=\s*", name)[0].strip()
        if pure and len(pure) >= 2:
            whitelist.add(pure)
            if meaning and pure.lower() not in meaning_map:
                meaning_map[pure.lower()] = meaning

    # 总览区词根行：词根名后可能直接跟中文（含"（前缀）"标注）
    # 关键特征：总览区词根行以 ⭐ 结尾（星级标注），正文词根行不含 ⭐。
    # 因此只需提取"含 ⭐ 的行"中的词根名，即可精确覆盖整个跨页总览区，且不误吞正文。
    # 释义 = 词根名之后、助记之前的第一个中文片段。
    overview_re = re.compile(
        r"^([a-zA-Z][a-zA-Z/\-]*(?:\([a-z]+\))?[a-zA-Z\-]*)\s*(?:（前缀）)?\s*(?:=\s*[a-zA-Z][a-zA-Z,\s]*)?\s*([\u4e00-\u9fff][\u4e00-\u9fff、，；;·（）()]*|$)"
    )
    blocks = re.split(r"### 字根 [A-Z]", raw_markdown)
    for block in blocks[1:]:
        for line in block.split("\n"):
            line = line.strip()
            if not line:
                continue
            # 只有含 ⭐ 的行才是总览区词根行（助记可能换行，但星级必在）
            if "⭐" not in line:
                continue
            if line.startswith(("核心字根", "字根", "词根", "字根 / 词缀")):
                continue
            m = overview_re.match(line)
            if m:
                add_name(m.group(1), m.group(2).strip())

    return whitelist, meaning_map

def parse_markdown(md_path):
    raw = Path(md_path).read_text(encoding="utf-8")

    # 按页分割，保留页码信息
    page_blocks = re.split(r"<!-- Page (\d+) -->", raw)
    # page_blocks 结构：[空串, "1", 内容1, "2", 内容2, ...]
    pages = []  # (页码, 内容)
    for i in range(1, len(page_blocks), 2):
        num = int(page_blocks[i])
        content = page_blocks[i + 1]
        pages.append((num, content))

    # 目录区 = Page 1-13，正文区 = Page 15 起
    # 跳过"字根总览区"（### 字根 X 区块）——它们穿插在正文中，含词根名+助记+星级，会污染解析
    # 总览区行特征：含 ⭐、是"### 字根 X"标题、是表头行
    body_lines = []  # 正文行（Page >= 15，且非总览区）
    for num, content in pages:
        if num < 15:
            continue
        for ln in content.split("\n"):
            ln = clean_line(ln)
            if not ln:
                continue
            # 跳过总览区：标题行、表头行、含星级的词根行
            if ln.startswith("### 字根"):
                continue
            if "⭐" in ln:
                continue
            if re.match(r"^(核心字根|字根\s+核心含义)", ln):
                continue
            body_lines.append(ln)

    body_lines = merge_hyphen_breaks(body_lines)

    # 提取词根白名单 + 释义映射（从字根总览区，直接对原始 markdown 操作）
    whitelist, meaning_map = extract_root_whitelist(raw)
    wl_lower = {w.lower() for w in whitelist}

    roots = []
    cur_root = None
    cur_word = None
    in_body = False

    # 词根标题行（正文）兼容多种格式：
    #   "act/ag 做、行动、驱动"                    （纯中文释义结尾）
    #   "55 bio = life 生命"                       （含 = 英文释义）
    #   "226 her/hes = stick 粘附；her = inherit"  （多个 = 号）
    #   "26 anim 生命、精神 溯源故事：..."          （标题+溯源故事同行）
    #   "233 hyster(o)- 子宫；引申歇斯底里情绪"     （词根名带括号）
    # 策略：提取行首的"词根名候选"（字母/-/=/(/)/前缀连字符），去白名单查证

    def match_root_title(line):
        stripped = re.sub(r"^\d{1,3}\s+", "", line).strip()
        # 去掉标题前可能的"前缀"/"后缀"标注（如 "前缀 hemi- 半，一半"）
        stripped = re.sub(r"^(前缀|后缀)\s*", "", stripped).strip()
        # 排除单词行：含真实音标（音标含特殊字符如 ˈ ˌ ː ɒ ʊ 等，而词根名的"/"分段是纯字母）
        # 如 "/ˈspekteɪtər/" 含 ˈ 是音标；"/cas/" 是词根名分段，不是音标
        if re.search(r"/[^/\s]*[ˈˌːɒɔəɛɪʊʌæɑɜθðʃʒŋ][^/\s]*/", stripped):
            return None, None, None
        # 词根名候选：行首的字母组合（含 / - = ( ) 前缀-）
        # 形如 "her/hes"、"hyster(o)-"、"bio"、"act/ag"、"cap/capt/cept/..."
        m = re.match(r"^([a-zA-Z][a-zA-Z/\-]*(?:\([a-z]*\))?[a-zA-Z\-]*)\s*", stripped)
        if not m:
            return None, None, None
        candidate = m.group(1).strip()
        # 去掉词根名末尾的连字符（如 "hyster(o)-" -> "hyster(o)"）
        candidate_clean = candidate.rstrip("-")
        # 白名单校验（大小写不敏感，且要匹配"纯词根名"部分，去掉 = 后的英文）
        pure = re.split(r"\s*=\s*", candidate_clean)[0].strip()
        pure_lower = pure.lower()
        # 匹配策略：精确匹配 或 "/" 分段的任意一段在白名单（处理"总览区ball vs 正文bal/ball"的差异）
        if pure_lower not in wl_lower:
            segments = [s.strip() for s in pure_lower.split("/") if s.strip()]
            if not any(seg in wl_lower for seg in segments):
                return None, None, None
        # 提取中文释义：词根名之后的文本，直到"溯源故事"/"⭐"/行尾
        rest = stripped[len(candidate):].strip()
        # 去掉可能的前导 "= 英文释义"
        rest = re.sub(r"^=\s*[a-zA-Z][a-zA-Z,\s]*(?=\s|$)", "", rest).strip()
        # 截断到"溯源故事"或 ⭐
        meaning = re.split(r"溯源故事[:：]|⭐", rest)[0].strip()
        # 关键判别：释义部分必须以中文开头（否则可能是单词的误判）
        if meaning and not re.match(r"^[\u4e00-\u9fff]", meaning):
            return None, None, None
        # 提取同行溯源故事
        inline_etym = ""
        et_m = re.search(r"溯源故事[:：]\s*(.*)$", line)
        if et_m:
            inline_etym = et_m.group(1).strip()
        return pure, meaning, inline_etym

    etymology_re = re.compile(r"^溯源故事[:：]\s*(.*)$")
    # 字段标签：兼容"真题原句"/"真题"/"例句"三种，且可带冒号、可同一行多个字段
    field_re = re.compile(
        r"【(词根词缀|助记|固定搭配|真题原句|真题|例句|补充注意)】[:：]?\s*([^【]*)"
    )
    # 单词行：兼容 "agent/ˈeɪdʒənt/n." 和 "biology /baɪˈɒlədʒi/ 释义：n."
    word_line_re = re.compile(
        r"^([a-zA-Z][a-zA-Z\-']*)\s*(/[\u0250-\u02af\u00e0-\u00ffA-Za-zˈˌːɡɡŋʃʒθð\s]*?/)\s*(?:释义[:：]\s*)?(.*)$"
    )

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

    for line in body_lines:
        em = etymology_re.match(line)
        if em:
            in_body = True
            if cur_root is not None:
                cur_root["etymology"] = em.group(1)
            continue

        if not in_body:
            name, meaning, _etym = match_root_title(line)
            if name:
                in_body = True
            else:
                continue

        # 词根标题
        name, meaning, inline_etym = match_root_title(line)
        if name:
            flush_word()
            flush_root()
            # 若正文标题行无中文释义，从总览区回填
            if not meaning:
                meaning = meaning_map.get(name.lower(), "")
            cur_root = {
                "id": f"root_{name.replace('/', '_')}",
                "root": name,
                "meaning": meaning,
                "etymology": "",
                "variants": [],
                "words": [],
            }
            if inline_etym:
                cur_root["etymology"] = inline_etym
            continue

        # 字段标签行：可能同一行含多个字段（如"【真题原句】... 【补充注意】..."）
        if "【" in line and cur_word is not None:
            # 行首是否是字段标签
            if line.startswith("【"):
                fms = list(field_re.finditer(line))
                if fms:
                    for fm in fms:
                        apply_field(cur_word, fm.group(1), fm.group(2))
                    continue
            else:
                # 行首是单词（单词 + 内嵌字段），交给单词行处理
                pass

        # 单词行（先去行首的页码/序号前缀，如 "43 ballot/..."）
        word_line_for_match = re.sub(r"^\d{1,3}\s+", "", line)
        wm = word_line_re.match(word_line_for_match)
        if wm and cur_root is not None:
            w = wm.group(1)
            phonetic = wm.group(2)
            rest = wm.group(3).strip()
            pos = ""
            meaning = rest
            # 词性兼容多种格式：
            #   带点号"n."（前半本，后直接跟中文无空格） 不带点号"n"（后半本，后跟空格）
            #   组合"v.&n."、"n.&v."、"adj.&adv."
            pos_m = re.match(
                r"^((?:n|v|adj|adv|prep|conj|num|pron|art|int|vt|vi|abbr|a)\.?(?:&(?:n|v|adj|adv|prep|conj|num|pron|art|int|vt|vi|abbr|a)\.?)?)",
                rest
            )
            if pos_m:
                raw_pos = pos_m.group(1)
                # 规范化：给每个词性缩写补点号（如 "n" -> "n.", "v.&n" -> "v.&n."）
                parts = [p if p.endswith(".") else p + "." for p in re.split(r"&", raw_pos)]
                pos = "&".join(parts)
                meaning = rest[len(raw_pos):].lstrip()
            flush_word()
            cur_word = {
                "id": f"word_{w}",
                "word": w,
                "phonetic": phonetic,
                "pos": pos,
                "meaning": meaning,
                "breakdown": "",
                "mnemonic": "",
                "collocations": [],
                "exampleSentence": "",
                "exampleSource": "",
                "notes": "",
            }
            if "【" in meaning:
                first_idx = meaning.index("【")
                cur_word["meaning"] = meaning[:first_idx].strip()
                for fm2 in field_re.finditer(meaning[first_idx:]):
                    apply_field(cur_word, fm2.group(1), fm2.group(2).strip())
            continue

        # 真题出处提取（含"考研阅读高频"等非年份出处时跳过，仅提取带年份的）
        src_m = re.search(r"[（(](\d{4}\s*英语[一二]\s*(?:Text\d+|完形|阅读|翻译|新题型)[^）)]*)[）)]", line)
        if src_m and cur_word is not None and not cur_word["exampleSource"]:
            cur_word["exampleSource"] = src_m.group(1).strip()

    flush_word()
    flush_root()

    # 后处理：合并同名词根（总览区残留导致的重复），并过滤 0 词的空词根
    merged = {}
    for r in roots:
        key = r["root"].lower()
        if key not in merged:
            merged[key] = r
        else:
            # 合并：优先保留有单词的，其次保留有溯源故事的
            existing = merged[key]
            if len(r["words"]) > len(existing["words"]):
                # 用单词更多的替换，但保留已有的溯源故事
                if not r.get("etymology") and existing.get("etymology"):
                    r["etymology"] = existing["etymology"]
                merged[key] = r
            elif r.get("etymology") and not existing.get("etymology"):
                existing["etymology"] = r["etymology"]
    # 过滤掉 0 词的词根（总览区残留误判）
    roots = [r for r in merged.values() if len(r["words"]) > 0]
    return roots, whitelist


def main():
    md_path = sys.argv[1] if len(sys.argv) > 1 else "/tmp/pdf-read.nsbnIA/content.md"
    out_path = sys.argv[2] if len(sys.argv) > 2 else "D:/词根词缀/data/roots.sample.json"

    roots, whitelist = parse_markdown(md_path)

    sample = roots[:30]
    result = {
        "version": "1.0.0",
        "generatedAt": "2026-12-08T00:00:00Z",
        "totalRoots": len(roots),
        "whitelistCount": len(whitelist),
        "roots": sample,
    }

    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    Path(out_path).write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

    total_words = sum(len(r["words"]) for r in roots)
    print(f"词根白名单：{len(whitelist)} 个")
    print(f"解析词根：{len(roots)} 个，单词：{total_words} 个")
    print(f"样例输出前 {len(sample)} 个词根 -> {out_path}")
    print()
    for i, r in enumerate(sample, 1):
        print(f"{i:2d}. [{r['root']:14s}] {r['meaning'][:16]:18s} 单词={len(r['words'])}")


if __name__ == "__main__":
    main()
