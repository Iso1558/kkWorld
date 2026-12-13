#!/usr/bin/env python3
"""
单词音节切分离线脚本（二期-音节切词）。

数据源：CMU Pronouncing Dictionary（cmudict.dict，约 13 万词，ARPAbet 音标）。
每个单词的每条发音是一个音素序列，其中「元音音素」带数字重音标记
（如 AH0 / AH1 / UW1），元音音素即音节核心（nucleus）。

音节切分算法：
  1. 按元音音素把音素序列切成 N 个「核」；
  2. 相邻两核之间的辅音按 Maximal Onset Principle（最大起始原则）
     归入后一个音节，但保证每个音节至少保留一个辅音簇可拼读；
  3. 音素 -> 字母的对齐采用「贪心左对齐」：逐字母扫描，用音素序列
     的发音对应关系把每个音素映射到实际字母区间，从而得到字母级
     切分点（如 utensil -> u·ten·sil）。

兜底：CMU 未收录的词，用基于拼写的启发式规则（VCV / VCCV / 词缀）切分。

输出：public/data/syllables.json，结构 { "<word>": {"syllables": ["u","ten","sil"]} }

用法：
  python scripts/fetch_syllables.py [--dict PATH] [--out PATH] [--cache PATH]
"""

import argparse
import json
import re
import urllib.request
from pathlib import Path

# 默认配置
DICT_URL = "https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict"
DEFAULT_CACHE = "_cmudict.dict"
OUT_FILE = "public/data/syllables.json"

# ARPAbet 元音音素（含重音数字后缀 0/1/2）
VOWELS = {
    "AA", "AE", "AH", "AO", "AW", "AY",
    "EH", "ER", "EY",
    "IH", "IY",
    "OW", "OY",
    "UH", "UW",
}

# 短元音（lax）：后接辅音时形成闭音节，辅音归前
LAX_VOWELS = {"AE", "AH", "EH", "IH", "UH"}

# 词缀（用于规则兜底，优先在词缀边界切分）
PREFIXES = [
    "un", "re", "pre", "pro", "sub", "in", "im", "il", "ir", "dis", "mis",
    "non", "over", "under", "inter", "anti", "counter", "trans", "ex", "de",
]
SUFFIXES = [
    "ing", "ed", "er", "est", "tion", "sion", "ment", "ness", "ful", "less",
    "able", "ible", "ous", "al", "ly", "ize", "ise", "ism", "ist", "ity",
]


def is_vowel(phoneme: str) -> bool:
    """判断一个 ARPAbet 音素是否为元音（去掉重音数字）。"""
    return phoneme.rstrip("012") in VOWELS


def load_words(dict_path: str) -> list[str]:
    """从 dictionary.full.json 读取全库单词（去重、保序）。"""
    data = json.load(open(dict_path, encoding="utf-8"))
    seen: set[str] = set()
    words: list[str] = []
    for root in data["roots"]:
        for w in root["words"]:
            if w["word"] not in seen:
                seen.add(w["word"])
                words.append(w["word"])
    return words


def load_cmudict(cache_path: str, url: str = DICT_URL) -> dict[str, list[list[str]]]:
    """加载 CMU 词典（本地缓存优先，无缓存则下载）。返回 {word: [[音素...], ...]}"""
    if Path(cache_path).exists():
        raw = Path(cache_path).read_text(encoding="utf-8", errors="ignore")
    else:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        raw = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "ignore")
        Path(cache_path).write_text(raw, encoding="utf-8")

    cmu: dict[str, list[list[str]]] = {}
    for line in raw.splitlines():
        if not line or line.startswith(";;;"):
            continue
        # 形如 "UTENSIL  Y UW2 T EH1 N S AH0 L"（单词与音素间为 1+ 空格）
        m = re.match(r"^(\S+)\s+(.+)$", line)
        if not m:
            continue
        word = m.group(1).strip()
        phones = m.group(2).strip().split()
        if not phones:
            continue
        # 去掉带括号的发音编号（UTENSIL(1) -> UTENSIL）
        base = re.sub(r"\(\d+\)$", "", word)
        cmu.setdefault(base, []).append(phones)
    return cmu


# ARPAbet 音素 -> 常见字母（用于贪心对齐，按多字母优先排列）
PHONE_TO_LETTERS: dict[str, list[str]] = {
    "AA": ["a", "o"],
    "AE": ["a"],
    "AH": ["a", "o", "u", "e", "i"],
    "AO": ["o", "a", "au", "aw"],
    "AW": ["ou", "ow", "au"],
    "AY": ["i", "y", "ai", "igh", "ie"],
    "EH": ["e", "a"],
    "ER": ["er", "ir", "ur", "or", "ar", "re"],
    "EY": ["a", "ai", "ay", "ei", "ey", "ea"],
    "IH": ["i", "e", "y"],
    "IY": ["ee", "ea", "ie", "y", "e", "i", "ey"],
    "OW": ["o", "oa", "ow", "oe", "ou"],
    "OY": ["oi", "oy"],
    "UH": ["u", "oo", "ou"],
    "UW": ["u", "oo", "ou", "ew", "ue", "ui", "o"],
    # 辅音
    "B": ["b"], "CH": ["ch", "tch", "t"], "D": ["d"], "DH": ["th"],
    "F": ["f", "ph", "gh"], "G": ["g", "gg", "x"], "HH": ["h"],
    "JH": ["j", "g", "dge", "d", "ge"],
    "K": ["k", "c", "ck", "ch", "q"], "L": ["l", "ll"], "M": ["m", "mm"],
    "N": ["n", "nn"], "NG": ["ng", "n"], "P": ["p", "pp"], "R": ["r", "rr"],
    "S": ["s", "ss", "c"], "SH": ["sh", "ti", "ci", "si", "t"], "T": ["t", "tt"],
    "TH": ["th"], "V": ["v"], "W": ["w", "wh"], "Y": ["y", "i", "u"],
    "Z": ["z", "zz", "s"], "ZH": ["si", "s", "g", "zh"],
}


def _phone_matches(phone: str, letters: str, pos: int) -> int:
    """返回音素 phone 在 letters[pos:] 处能匹配的字母个数（0=不匹配）。"""
    base = phone.rstrip("012")
    candidates = PHONE_TO_LETTERS.get(base, [])
    for cand in sorted(candidates, key=len, reverse=True):
        if letters.startswith(cand, pos):
            return len(cand)
    return 0


def align_phones(word: str, phones: list[str]) -> list[int] | None:
    """
    贪心把音素序列对齐到字母序列，返回每个音素匹配的字母长度列表。
    对齐失败返回 None（触发规则兜底）。
    """
    letters = word.lower()
    pos = 0
    result: list[int] = []
    for p in phones:
        n = _phone_matches(p, letters, pos)
        if n == 0:
            return None
        result.append(n)
        pos += n
    if pos != len(letters):
        return None
    return result


def count_syllables_from_phones(phones: list[str]) -> int:
    """由音素序列数音节（元音核数量，CMU 权威）。"""
    return sum(1 for p in phones if is_vowel(p))


def _vowel_groups(word: str) -> list[tuple[int, int]]:
    """
    返回单词中每个「元音字母组」的 [start, end) 区间（含 y 作元音、不含结尾静音 e）。
    连续元音字母（如 ea、ou）先当作一个组；元音 + r（r 化元音，如 er/ir/ur/ar/or）
    把 r 并入该组。后续按 CMU 核数拆分。
    """
    letters = word.lower()
    n = len(letters)
    vowel = "aeiouy"
    groups: list[tuple[int, int]] = []
    i = 0
    while i < n:
        if letters[i] in vowel:
            j = i
            while j < n and letters[j] in vowel:
                j += 1
            # r 化元音：若组后紧跟 r，且该 r 后面不是元音，则 r 并入此核
            if j < n and letters[j] == 'r' and (j + 1 >= n or letters[j + 1] not in vowel):
                j += 1
            # 结尾静音 e：单个 e 且不发音（前面已有核），并入前一核
            if j - i == 1 and letters[i] == 'e' and j == n and groups:
                groups[-1] = (groups[-1][0], j)
            else:
                groups.append((i, j))
            i = j
        else:
            i += 1
    return groups


def _is_lax_vowel(phone: str) -> bool:
    """判断音素是否为短元音（lax）。"""
    return phone.rstrip("012") in LAX_VOWELS


def syllabify_from_phones(word: str, phones: list[str]) -> list[str]:
    """
    由 CMU 音素序列切分单词为音节。

    算法：
      1. 音节数 N = CMU 元音核数量（权威）；
      2. 元音字母组（_vowel_groups）从左到右承载 N 个核，
         核的 lax/tense 性质按顺序取自 CMU 元音核音素；
      3. 边界：VCCV 中间切；VCV 单辅音按前核元音长短决定归属
         （lax 短元音 -> 辅音归前；tense 长元音 -> 辅音归后）；
         多辅音优先词缀边界。
    """
    target = count_syllables_from_phones(phones)
    if target <= 1:
        return [word]

    groups = _vowel_groups(word)

    # 把 groups 调整为 target 个核（合并多余组 / 拆分不足组）
    nuclei = _fit_groups_to_target(groups, target)
    if len(nuclei) != target:
        return split_core(word)

    # 按顺序取 CMU 元音核音素（用于 lax/tense 与 r 化元音判断）
    phone_vowels = [p for p in phones if is_vowel(p)]

    # r 化元音修正：若核的音素是 ER，把紧随其后的 r 并入该核
    for k in range(target):
        pv = phone_vowels[k] if k < len(phone_vowels) else ""
        if pv.rstrip("012") == "ER":
            s, e = nuclei[k]
            if e < len(word) and word[e] == 'r':
                nuclei[k] = (s, e + 1)

    # 每个核的 lax/tense 性质
    lax_flags: list[bool] = []
    for k in range(target):
        pv = phone_vowels[k] if k < len(phone_vowels) else phone_vowels[-1]
        lax_flags.append(_is_lax_vowel(pv))

    # 边界切分
    cuts: list[int] = []
    for k in range(1, target):
        prev_s, prev_e = nuclei[k - 1]
        curr_s, curr_e = nuclei[k]
        prev_lax = lax_flags[k - 1]
        gl = curr_s - prev_e  # 中间辅音数

        if gl == 0:
            cuts.append(curr_s)  # 核紧邻
        elif gl == 1:
            # VCV 单辅音：先查词缀边界，否则按前核元音长短
            cut = _affix_cut(word, prev_e, curr_s, prev_e + 1 if prev_lax else prev_e)
            cuts.append(cut)
        elif gl == 2:
            # VCCV：先查词缀边界，否则中间切
            cut = _affix_cut(word, prev_e, curr_s, prev_e + 1)
            cuts.append(cut)
        else:
            # 多辅音：词缀边界优先，否则后音节取最大起始
            cut = _affix_cut(word, prev_e, curr_s, curr_s - 1)
            cuts.append(cut)

    # 依切分点拆音节
    syllables: list[str] = []
    start = 0
    for cp in cuts:
        if cp <= start:
            continue
        syllables.append(word[start:cp])
        start = cp
    syllables.append(word[start:])
    return [s for s in syllables if s]


def _fit_groups_to_target(
    groups: list[tuple[int, int]], target: int
) -> list[tuple[int, int]]:
    """把元音字母组调整为目标核数（合并或拆分）。"""
    if len(groups) == target:
        return list(groups)

    if len(groups) > target:
        # 需要合并：合并「可合并的相邻组」。优先合并复合元音（如 ea/oa）
        # 简化：从左到右合并相邻组，直到数量达标。
        nuclei = list(groups)
        while len(nuclei) > target:
            # 找最短的相邻组合并（通常是复合元音误分）
            best = 0
            best_len = (nuclei[0][1] - nuclei[0][0]) + (nuclei[1][1] - nuclei[1][0])
            for i in range(1, len(nuclei) - 1):
                ln = (nuclei[i][1] - nuclei[i][0]) + (nuclei[i + 1][1] - nuclei[i + 1][0])
                if ln < best_len:
                    best = i
                    best_len = ln
            merged = (nuclei[best][0], nuclei[best + 1][1])
            nuclei = nuclei[:best] + [merged] + nuclei[best + 2:]
        return nuclei

    # 需要拆分：从左到右把多余核分配到连续元音组
    nuclei: list[tuple[int, int]] = []
    deficit = target - len(groups)
    for (s, e) in groups:
        span = e - s
        extra = min(span - 1, deficit)
        for k in range(extra):
            nuclei.append((s + k, s + k + 1))
        nuclei.append((s + extra, e))
        deficit -= extra
        if deficit <= 0 and len(nuclei) >= target:
            # 已拆分够，剩余组原样追加
            break
    # 追加剩余未处理的组
    if len(nuclei) < len(groups):
        # 需要补上后面未遍历的组
        pass
    return nuclei


def _affix_cut(word: str, prev_e: int, curr_s: int, default: int) -> int:
    """在多辅音间隙中，优先在词缀边界切分。"""
    lower = word.lower()
    # 常见前缀尾（间隙属于前缀）
    for pre in ["trans", "inter", "under", "over", "counter", "dis", "sub", "ex"]:
        seg = lower[:curr_s]
        if seg.endswith(pre):
            cut = curr_s - len(pre)
            if cut > prev_e:
                return cut
    # 常见后缀首（间隙属于后缀）
    for suf in ["tion", "sion", "ment", "ness", "ful", "ity", "able", "ing",
                "ate", "age", "ise", "ize", "ist", "ous", "al", "er", "ly",
                "ity", "ive", "ure"]:
        seg = lower[prev_e:]
        if seg.startswith(suf):
            return prev_e
    return default


def syllabify_rule(word: str) -> list[str]:
    """
    基于拼写的启发式规则切分（CMU 未命中时兜底）。
    规则：直接 VCV（辅音归后）/ VCCV（中间切）。
    """
    return split_core(word)


def syllabify_phone_indices(phones: list[str]) -> list[list[int]]:
    """
    在音素层面切分音节，返回每个音节的音素索引列表（用于前端时间戳估算）。

    规则（Maximal Onset）：
      1. 元音核音素是音节核心；
      2. 两个核之间的辅音按「最大起始原则」尽量归后一音节，
         但短元音（lax）后需保留 coda（闭音节）；
      3. 音节边界在音素序列上，最终每段恰好包含一个元音核。
    """
    n = len(phones)
    vowel_idx = [i for i, p in enumerate(phones) if is_vowel(p)]
    if len(vowel_idx) <= 1:
        # 单音节，返回全部音素
        return [list(range(n))] if n > 0 else []

    # 每个音节的音素区间 [start, end)
    result: list[list[int]] = []
    # 第 k 个音节的起始音素索引
    starts: list[int] = [0]
    for k in range(1, len(vowel_idx)):
        prev_v = vowel_idx[k - 1]
        curr_v = vowel_idx[k]
        # 两核之间的辅音（prev_v+1 .. curr_v-1）
        gap = curr_v - prev_v - 1  # 中间辅音个数
        prev_lax = _is_lax_vowel(phones[prev_v])

        if gap == 0:
            # 核紧邻（复合元音拆两核）
            starts.append(curr_v)
        elif gap == 1:
            # 单辅音：tense 归后（onset，切在辅音前），lax 归前（coda，切在辅音后）
            starts.append(prev_v + 1 if not prev_lax else prev_v + 2)
        else:
            # 多辅音：中间切（前若干归前 coda，其余归后 onset）
            # 切点取中间：gap//2 个辅音归前
            cut = prev_v + 1 + gap // 2
            starts.append(cut)

    # 依 starts 生成区间
    for k in range(len(vowel_idx)):
        s = starts[k]
        e = starts[k + 1] if k + 1 < len(vowel_idx) else n
        result.append(list(range(s, e)))

    return result


# 词级白名单：覆盖算法切分不准的词（构词前缀边界）。
# 值 = 正确的字母音节切分列表；音素切分若需同步指定，用 MANUAL_PHONE_SPLITS。
# 触发词：trans- 前缀（s 归前缀）、agitate 等构词边界，
# 以及 r 化元音（ar/er/or/ir/ur）被 _vowel_groups 拆碎成无元音碎片的词
# （如 article 被切成 a·rt·icle，correct 应为 ar·ti·cle）。
MANUAL_OVERRIDES: dict[str, list[str]] = {
    "transaction": ["trans", "ac", "tion"],
    "transit": ["trans", "it"],
    "transmigrate": ["trans", "mi", "grate"],
    "transmute": ["trans", "mute"],
    "transplant": ["trans", "plant"],
    "transition": ["trans", "i", "tion"],
    "transient": ["trans", "ient"],
    "agitate": ["ag", "i", "tate"],
    # r 化元音 + 成音节辅音/静音 e 导致的切碎修复
    "article": ["ar", "ti", "cle"],
    "circle": ["cir", "cle"],
    "erroneous": ["er", "ro", "ne", "ous"],
    "horrible": ["hor", "ri", "ble"],
    "hypothermia": ["hy", "po", "ther", "mi", "a"],
    "irresponsible": ["ir", "re", "spon", "si", "ble"],
    "comfortable": ["com", "fort", "a", "ble"],
    "intermediate": ["in", "ter", "me", "di", "ate"],
    "microorganism": ["mi", "cro", "or", "gan", "ism"],
    "organism": ["or", "gan", "ism"],
    "particle": ["par", "ti", "cle"],
    "portable": ["por", "ta", "ble"],
    "terrible": ["ter", "ri", "ble"],
    "tortuous": ["tor", "tu", "ous"],
    "verbiage": ["ver", "bi", "age"],
}

# 白名单词的音素切分（每个音节包含的音素索引列表），
# 与 MANUAL_OVERRIDES 的字母切分一一对应。仅对有 phones 字段的词需要。
# 若某词未在此指定，则尝试用字母切分重推音素切分；推不出则省略 phones 字段。
MANUAL_PHONE_SPLITS: dict[str, list[list[int]]] = {
    "transaction": [[0, 1, 2, 3, 4], [5, 6], [7, 8, 9]],  # T R AE0 N Z | AE1 K | SH AH0 N
    "transit": [[0, 1, 2, 3, 4], [5, 6]],                # T R AE1 N Z | IH0 T
    "transplant": [[0, 1, 2, 3, 4], [5, 6, 7, 8, 9]],    # T R AE0 N S | P L AE1 N T
    "transition": [[0, 1, 2, 3, 4], [5, 6], [7, 8]],     # T R AE0 N Z | IH1 SH | AH0 N
    "transient": [[0, 1, 2, 3, 4], [5, 6, 7]],           # T R AE1 N ZH | AH0 N T
    "agitate": [[0, 1, 2], [3, 4], [5]],                 # AE1 JH AH0 | T EY2 | T
    # r 化元音修复词（音素切分保持按元音核 + 最大起始原则）
    "article": [[0, 1], [2, 3], [4, 5, 6]],              # AA1 R | T AH0 | K AH0 L
    "circle": [[0, 1], [2, 3, 4]],                       # S ER1 | K AH0 L
    "erroneous": [[0, 1], [2], [3, 4], [5, 6]],          # EH0 R | OW1 | N IY0 | AH0 S
    "horrible": [[0, 1, 2], [3], [4, 5, 6]],             # HH AO1 R | AH0 | B AH0 L
    "hypothermia": [[0, 1], [2, 3], [4, 5], [6, 7], [8]],  # HH AY2 | P AH0 | TH ER1 | M IY0 | AH0
    "irresponsible": [[0, 1], [2, 3], [4, 5, 6], [7, 8], [9, 10, 11]],  # IH2 R | AH0 S | P AA1 N | S AH0 | B AH0 L
    "comfortable": [[0, 1, 2], [3, 4], [5, 6], [7, 8, 9]],  # K AH1 M | F ER0 | T AH0 | B AH0 L
    "intermediate": [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]],  # IH2 N | T ER0 | M IY1 | D IY0 | IH0 T
    "microorganism": [[0, 1, 2], [3, 4], [5, 6], [7, 8, 9], [10, 11, 12, 13]],  # M AY2 K | R OW0 | AO1 R | G AH0 N | IH2 Z AH0 M
    "organism": [[0, 1], [2, 3, 4], [5, 6, 7, 8]],     # AO1 R | G AH0 N | IH2 Z AH0 M
    "particle": [[0, 1, 2], [3, 4], [5, 6, 7]],          # P AA1 R | T AH0 | K AH0 L
    "portable": [[0, 1, 2], [3, 4], [5, 6, 7]],          # P AO1 R | T AH0 | B AH0 L
    "terrible": [[0, 1, 2], [3], [4, 5, 6]],             # T EH1 R | AH0 | B AH0 L
    "tortuous": [[0, 1, 2], [3, 4], [5, 6, 7]],          # T AO1 R | CH AH0 | W AH0 S
    "verbiage": [[0, 1], [2, 3], [4, 5]],                # V ER1 | B IY0 | IH0 JH
}


def _has_vowelless_syllable(syllables: list[str]) -> bool:
    """判断切分结果是否含「无元音字母」的音节（音节必须有元音核）。"""
    vowel = "aeiouy"
    return any(not any(c in vowel for c in s.lower()) for s in syllables)


def build_syllable_map(words: list[str], cmu: dict) -> dict:
    """构建 word -> syllables 映射。CMU 优先，白名单覆盖，规则兜底。"""
    result: dict = {}
    hit = 0
    miss = 0
    override_hit = 0
    for word in words:
        key = word.lower()

        # 词级白名单优先（覆盖算法切分不准的词）
        if word in MANUAL_OVERRIDES:
            entry: dict = {"syllables": MANUAL_OVERRIDES[word]}
            # 若该词在 CMU 中且有音素切分白名单，附带切片发音字段
            if key in cmu and word in MANUAL_PHONE_SPLITS:
                phones = cmu[key][0]
                splits = MANUAL_PHONE_SPLITS[word]
                # 校验音素切分覆盖全部音素
                flat = [i for seg in splits for i in seg]
                if len(flat) == len(phones) and flat == list(range(len(phones))):
                    entry["phones"] = phones
                    entry["syllablePhones"] = splits
            result[word] = entry
            override_hit += 1
            continue

        if key in cmu:
            # 取第一条发音（最常用）
            phones = cmu[key][0]
            sylls = syllabify_from_phones(word, phones)
            # 兜底：若切出无元音音节（如 r 化元音被拆碎），改用拼写规则切分
            if _has_vowelless_syllable(sylls):
                fallback = split_core(word)
                if len(fallback) >= 2:
                    sylls = fallback
            if len(sylls) >= 2:
                phone_idx = syllabify_phone_indices(phones)
                entry: dict = {"syllables": sylls}
                # 仅当音素切分与字母切分段数一致时，才附带切片发音所需字段
                # （不一致时退化为整词发音，避免切片与展示错位）
                if len(phone_idx) == len(sylls):
                    entry["phones"] = phones
                    entry["syllablePhones"] = phone_idx
                result[word] = entry
                hit += 1
                continue
        # 规则兜底（无音素信息，仅展示用，不切片发音）
        sylls = syllabify_rule(word)
        if len(sylls) >= 2:
            result[word] = {"syllables": sylls}
            miss += 1
        # 单音节词不写入（无需切分）
    print(f"CMU 命中 {hit} 词，白名单覆盖 {override_hit} 词，规则兜底 {miss} 词，共 {len(result)} 词可切分")
    return result


def split_core(core: str) -> list[str]:
    """对单词做基于拼写的音节切分（VCV / VCCV / 词缀）。"""
    if len(core) <= 1:
        return [core] if core else []

    vowels = "aeiouy"
    # 找到所有元音字母位置
    vpos = [i for i, ch in enumerate(core) if ch in vowels]
    if len(vpos) <= 1:
        return [core] if core else []

    cuts: list[int] = []
    for k in range(1, len(vpos)):
        a = vpos[k - 1]
        b = vpos[k]
        gap = b - a  # 两元音字母之间的字母数（含中间辅音）
        if gap == 1:
            # 相邻元音字母（如 ea/oa/ai），可能是一个复合元音核，
            # 不切（是否切由 CMU 音节数决定）
            continue
        elif gap == 2:
            # VCV：单辅音，按 Maximal Onset 归后一音节（切在辅音前）
            cuts.append(a + 1)
        else:
            # VCCV 或更多辅音：在中间切。
            # 常见规则：两个辅音时中间切（hap·py）；更多时尽量切在
            # 偏后位置（让后音节获得最大起始）。
            cuts.append(a + gap // 2)

    # 去重并排序
    cuts = sorted(set(cuts))
    out: list[str] = []
    start = 0
    for c in cuts:
        if c <= start:
            continue
        out.append(core[start:c])
        start = c
    out.append(core[start:])
    return [s for s in out if s]


def main():
    parser = argparse.ArgumentParser(description="单词音节切分离线生成")
    parser.add_argument("--dict", default="data/dictionary.full.json", help="词典数据路径")
    parser.add_argument("--out", default=OUT_FILE, help="输出 JSON 路径")
    parser.add_argument("--cache", default=DEFAULT_CACHE, help="CMU 词典本地缓存路径")
    args = parser.parse_args()

    words = load_words(args.dict)
    cmu = load_cmudict(args.cache)
    print(f"全库单词：{len(words)} 个；CMU 词典词条：{len(cmu)} 个")

    syllable_map = build_syllable_map(words, cmu)

    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(syllable_map, f, ensure_ascii=False, indent=0)

    print(f"\n输出：{args.out}（{len(syllable_map)} 词）")

    # 打印示例，便于人工核验
    for w in ["agent", "utensil", "activity", "reaction", "transaction", "acute"]:
        if w in syllable_map:
            print(f"  {w} -> {'·'.join(syllable_map[w]['syllables'])}")


if __name__ == "__main__":
    main()
