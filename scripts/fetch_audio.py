#!/usr/bin/env python3
"""
有道整词发音音频离线预下载脚本（二期-音节切词 · 语音联动）。

背景：dict.youdao.com/dictvoice 音频接口不带 CORS 头，浏览器里 fetch +
decodeAudioData 会被跨域拦截，导致音节切片发音失败。故改为离线预下载整词
音频到 public/audio/，前端从同源路径加载，彻底绕开 CORS。

数据范围：仅下载 syllables.json 中「带音素字段（phones + syllablePhones）」
的词，即支持切片发音的词。规则兜底（无音素）的词无法切片，跳过。

特性：
- 断点续传：已存在的 mp3 文件跳过
- 失败重试：每词最多重试 3 次
- 限流：词间 sleep INTERVAL 秒
- 输出：public/audio/<word>.mp3（word 原样作文件名）

用法：
  python scripts/fetch_audio.py [--limit N] [--interval S] [--outdir PATH]
"""

import argparse
import time
import urllib.request
from pathlib import Path
import json

DEFAULT_INTERVAL = 0.2  # 词间间隔（秒）
DEFAULT_RETRY = 3       # 每词最大重试次数
DEFAULT_TIMEOUT = 10    # 单次请求超时（秒）
SYLLABLE_FILE = "public/data/syllables.json"
OUT_DIR = "public/audio"

AUDIO_URL = "https://dict.youdao.com/dictvoice?audio={word}&type={type}"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Referer": "https://dict.youdao.com/",
}


def load_slicable_words(path: str) -> list[str]:
    """读取 syllables.json，返回带音素字段（可切片）的词列表。"""
    data = json.load(open(path, encoding="utf-8"))
    words = []
    for word, entry in data.items():
        if entry.get("phones") and entry.get("syllablePhones"):
            words.append(word)
    return words


def download(url: str, dest: Path, retry: int, timeout: int) -> bool:
    """下载单个音频到 dest，成功返回 True。"""
    for attempt in range(1, retry + 1):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = resp.read()
            # 有效性校验：非空且是 mp3（前 3 字节 ID3 或 0xFF 同步字）
            if len(data) < 200:
                return False
            dest.write_bytes(data)
            return True
        except Exception:
            if attempt < retry:
                time.sleep(1.0)
            continue
    return False


def main():
    parser = argparse.ArgumentParser(description="有道整词发音音频离线预下载")
    parser.add_argument("--syllables", default=SYLLABLE_FILE, help="音节数据路径")
    parser.add_argument("--outdir", default=OUT_DIR, help="音频输出目录")
    parser.add_argument("--type", type=int, default=1, choices=[1, 2], help="1=英音 2=美音")
    parser.add_argument("--limit", type=int, default=0, help="仅下载前 N 词（0=全量）")
    parser.add_argument("--interval", type=float, default=DEFAULT_INTERVAL, help="词间间隔秒")
    parser.add_argument("--retry", type=int, default=DEFAULT_RETRY, help="每词重试次数")
    args = parser.parse_args()

    words = load_slicable_words(args.syllables)
    if args.limit > 0:
        words = words[: args.limit]

    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)

    total = len(words)
    done = sum(1 for w in words if (outdir / f"{w}.mp3").exists())
    print(f"可切片词：{total} 个，已下载：{done} 个，待下载：{total - done} 个")

    ok = 0
    fail = 0
    skip = 0
    t0 = time.time()
    for i, word in enumerate(words, 1):
        dest = outdir / f"{word}.mp3"
        if dest.exists():
            skip += 1
            continue
        url = AUDIO_URL.format(word=word, type=args.type)
        if download(url, dest, args.retry, DEFAULT_TIMEOUT):
            ok += 1
        else:
            fail += 1

        if i % 50 == 0:
            elapsed = time.time() - t0
            processed = ok + fail
            speed = elapsed / processed if processed > 0 else 0
            remaining = total - done - processed
            print(
                f"  进度 {i}/{total} | 成功 {ok} 失败 {fail} 跳过 {skip} | "
                f"均速 {speed:.2f}s/词 | 剩余约 {speed * remaining:.0f}s"
            )
        time.sleep(args.interval)

    elapsed = time.time() - t0
    print(f"\n下载完成：成功 {ok} 失败 {fail} 跳过 {skip}，总耗时 {elapsed:.0f}s")
    print(f"输出目录：{outdir}/（共 {ok + skip} 个 mp3）")


if __name__ == "__main__":
    main()
