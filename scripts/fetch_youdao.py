#!/usr/bin/env python3
"""
有道词典数据离线预拉取脚本（二期-05b）。

从 dict.youdao.com/jsonapi_s 批量抓取全库单词的增强数据：
- 词源/词根拆解（etym：中英文词源故事 + 词缀拆解）
- 常用搭配（phrs.phrs：headword + translation）
- 双语例句（blng_sents_part.sentence-pair：英中对照）
- 音标（ec.word.ukphone 英音 / usphone 美音）

特性：
- 断点续传：进度写入 _progress.json，中断后重跑跳过已抓词
- 失败重试：每词最多重试 3 次
- 限流：词间 sleep INTERVAL 秒，避免被封
- 输出：public/data/youdao-enrich.json（仅存成功且非空的词）

用法：
  python scripts/fetch_youdao.py [--limit N] [--interval S] [--out PATH]
"""

import argparse
import json
import sys
import time
import urllib.request
from pathlib import Path

# 默认配置
DEFAULT_INTERVAL = 0.3  # 词间间隔（秒）
DEFAULT_RETRY = 3       # 每词最大重试次数
DEFAULT_TIMEOUT = 10    # 单次请求超时（秒）
PROGRESS_FILE = "_fetch_progress.json"
OUT_FILE = "public/data/youdao-enrich.json"

API = "https://dict.youdao.com/jsonapi_s?doctype=json&jsonversion=4&q={word}"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Referer": "https://dict.youdao.com/",
}


def load_words(dict_path: str):
    """从 dictionary.full.json 读取全库单词（去重、保序）。"""
    data = json.load(open(dict_path, encoding="utf-8"))
    seen = set()
    words = []
    for root in data["roots"]:
        for w in root["words"]:
            if w["word"] not in seen:
                seen.add(w["word"])
                words.append(w["word"])
    return words


def load_progress(path: str) -> dict:
    """加载进度文件（已完成的词 -> 结果）。"""
    if Path(path).exists():
        return json.load(open(path, encoding="utf-8"))
    return {}


def save_progress(path: str, progress: dict) -> None:
    """原子写入进度文件。"""
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(progress, f, ensure_ascii=False)
    Path(tmp).replace(path)


def fetch_word(word: str, retry: int, timeout: int) -> dict | None:
    """抓取单个单词的有道数据，失败返回 None。"""
    url = API.format(word=word)
    for attempt in range(1, retry + 1):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            # 判断有效：有 ec 字段（英中词典）才视为成功
            if "ec" not in data:
                return None
            return extract(data, word)
        except Exception:
            if attempt < retry:
                time.sleep(1.0)  # 重试前等待
            continue
    return None


def extract(data: dict, word: str) -> dict:
    """从有道原始响应抽取所需字段，精简存储。"""
    result: dict = {"word": word}

    # 音标（ec.word）
    ec_word = data.get("ec", {}).get("word", {})
    if ec_word.get("ukphone"):
        result["ukphone"] = ec_word["ukphone"]
    if ec_word.get("usphone"):
        result["usphone"] = ec_word["usphone"]

    # 词源/词缀拆解（etym.etyms）
    etym = data.get("etym", {}).get("etyms", {})
    # 英文拆解（如 photo- + -graph）
    en_etym = etym.get("en", [])
    if en_etym:
        result["etymEn"] = en_etym[0].get("value", "")
    # 中文词源故事（含词根意思）
    zh_etym = etym.get("zh", [])
    if zh_etym:
        result["etymZh"] = zh_etym[0].get("value", "")

    # 常用搭配（phrs.phrs）
    phrs = data.get("phrs", {}).get("phrs", [])
    if phrs:
        result["phrases"] = [
            {"phrase": p.get("headword", ""), "meaning": p.get("translation", "")}
            for p in phrs[:10]  # 最多存 10 条，控制体积
            if p.get("headword")
        ]

    # 双语例句（blng_sents_part.sentence-pair）
    sents = data.get("blng_sents_part", {}).get("sentence-pair", [])
    if sents:
        examples = []
        for s in sents[:3]:  # 最多存 3 条例句，控制体积
            en = s.get("sentence", "")
            zh = s.get("sentence-translation", "")
            if en and zh:
                examples.append({"en": en, "zh": zh})
        if examples:
            result["examples"] = examples

    return result


def main():
    parser = argparse.ArgumentParser(description="有道词典数据离线预拉取")
    parser.add_argument("--dict", default="data/dictionary.full.json", help="词典数据路径")
    parser.add_argument("--out", default=OUT_FILE, help="输出 JSON 路径")
    parser.add_argument("--progress", default=PROGRESS_FILE, help="进度文件路径")
    parser.add_argument("--limit", type=int, default=0, help="仅抓前 N 词（0=全量）")
    parser.add_argument("--interval", type=float, default=DEFAULT_INTERVAL, help="词间间隔秒")
    parser.add_argument("--retry", type=int, default=DEFAULT_RETRY, help="每词重试次数")
    args = parser.parse_args()

    words = load_words(args.dict)
    if args.limit > 0:
        words = words[: args.limit]

    progress = load_progress(args.progress)
    done = len(progress)
    total = len(words)
    print(f"全库单词：{total} 个，已抓：{done} 个，待抓：{total - done} 个")

    ok = 0
    fail = 0
    t0 = time.time()
    for i, word in enumerate(words, 1):
        if word in progress:
            continue  # 断点续传：跳过已抓
        result = fetch_word(word, args.retry, DEFAULT_TIMEOUT)
        progress[word] = result  # 记录结果（含 None，避免重复抓失败词）
        if result is not None:
            ok += 1
        else:
            fail += 1

        # 每 50 词保存一次进度 + 打印统计
        if i % 50 == 0:
            save_progress(args.progress, progress)
            elapsed = time.time() - t0
            speed = elapsed / (ok + fail) if (ok + fail) > 0 else 0
            print(
                f"  进度 {i}/{total} | 成功 {ok} 失败 {fail} | "
                f"均速 {speed:.2f}s/词 | 剩余约 {speed * (total - done - ok - fail):.0f}s"
            )
        time.sleep(args.interval)

    # 最终保存进度
    save_progress(args.progress, progress)

    # 生成输出文件（仅成功项）
    enriched = {w: r for w, r in progress.items() if r is not None}
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(enriched, f, ensure_ascii=False, indent=0)

    elapsed = time.time() - t0
    print(f"\n抓取完成：成功 {ok} 失败 {fail}，总耗时 {elapsed:.0f}s")
    print(f"输出：{args.out}（{len(enriched)} 词）")


if __name__ == "__main__":
    main()
