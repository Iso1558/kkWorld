#!/usr/bin/env python3
"""
全库整词发音音频补齐脚本（三期 · 路线 B 本地预打包）。

背景：二期 fetch_audio.py 仅下载了「带音素字段（可切片）」的 1754 词，
用于闪卡音节切片发音。整词发音按钮（PronunciationButton）仍走有道在线直连。
三期目标：把全库 2223（去重约 2121）个单词的整词英音全部预下载到
public/audio/，让整词发音也 0 联网。

本脚本：
- 数据源：public/data/dictionary.json（全库单词，含无音素的生僻/短词）
- 对比 public/audio/ 已下载文件，仅抓缺口
- 断点续传 + 失败重试 + 限流，逻辑复用 fetch_audio.py
- 输出：public/audio/<word>.mp3（word 原样小写作文件名，与前端对齐）

用法：
  python scripts/fetch_audio_full.py [--limit N] [--interval S]
"""

import argparse
import time
import urllib.request
from pathlib import Path
import json

DEFAULT_INTERVAL = 0.2  # 词间间隔（秒）
DEFAULT_RETRY = 3       # 每词最大重试次数
DEFAULT_TIMEOUT = 10    # 单次请求超时（秒）
DICT_FILE = "public/data/dictionary.json"
OUT_DIR = "public/audio"

AUDIO_URL = "https://dict.youdao.com/dictvoice?audio={word}&type={type}"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Referer": "https://dict.youdao.com/",
}


def load_all_words(path: str) -> list[str]:
    """从 dictionary.json 读全库单词（小写、去重、保序）。"""
    data = json.load(open(path, encoding="utf-8"))
    seen = set()
    words = []
    for root in data.get("roots", []):
        for w in root.get("words", []):
            key = w["word"].lower()
            if key and key not in seen:
                seen.add(key)
                words.append(key)
    return words


def download(url: str, dest: Path, retry: int, timeout: int) -> bool:
    """下载单个音频到 dest，成功返回 True。"""
    for attempt in range(1, retry + 1):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = resp.read()
            # 有效性校验：非空且是 mp3（0xFF 同步字 或 ID3 头）
            if len(data) < 200:
                return False
            if not (data[:3] == b"ID3" or data[0] == 0xFF):
                return False
            dest.write_bytes(data)
            return True
        except Exception:
            if attempt < retry:
                time.sleep(1.0)
            continue
    return False


def main():
    parser = argparse.ArgumentParser(description="全库整词发音音频补齐")
    parser.add_argument("--dict", default=DICT_FILE, help="词典数据路径")
    parser.add_argument("--outdir", default=OUT_DIR, help="音频输出目录")
    parser.add_argument("--type", type=int, default=1, choices=[1, 2], help="1=英音 2=美音")
    parser.add_argument("--limit", type=int, default=0, help="仅抓前 N 缺口词（0=全量）")
    parser.add_argument("--interval", type=float, default=DEFAULT_INTERVAL, help="词间间隔秒")
    parser.add_argument("--retry", type=int, default=DEFAULT_RETRY, help="每词重试次数")
    args = parser.parse_args()

    all_words = load_all_words(args.dict)
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)

    # 缺口 = 全库 - 已下载
    missing = [w for w in all_words if not (outdir / f"{w}.mp3").exists()]
    if args.limit > 0:
        missing = missing[: args.limit]

    total = len(missing)
    print(f"全库去重单词：{len(all_words)} 个，已下载：{len(all_words) - total} 个，缺口：{total} 个")

    ok = 0
    fail = 0
    failed_words = []
    t0 = time.time()
    for i, word in enumerate(missing, 1):
        dest = outdir / f"{word}.mp3"
        url = AUDIO_URL.format(word=word, type=args.type)
        if download(url, dest, args.retry, DEFAULT_TIMEOUT):
            ok += 1
        else:
            fail += 1
            failed_words.append(word)

        if i % 50 == 0 or i == total:
            elapsed = time.time() - t0
            processed = ok + fail
            speed = elapsed / processed if processed > 0 else 0
            remaining = total - processed
            print(
                f"  进度 {i}/{total} | 成功 {ok} 失败 {fail} | "
                f"均速 {speed:.2f}s/词 | 剩余约 {speed * remaining:.0f}s"
            )
        time.sleep(args.interval)

    elapsed = time.time() - t0
    print(f"\n补齐完成：成功 {ok} 失败 {fail}，总耗时 {elapsed:.0f}s")
    if failed_words:
        print(f"失败词（{len(failed_words)}）：{', '.join(failed_words)}")
    total_files = sum(1 for f in outdir.glob("*.mp3"))
    print(f"输出目录：{outdir}/（共 {total_files} 个 mp3）")


if __name__ == "__main__":
    main()
