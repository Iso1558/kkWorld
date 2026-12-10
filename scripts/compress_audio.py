#!/usr/bin/env python3
"""
有道整词发音音频压缩脚本（二期-音节切词 · 体积优化）。

有道 dictvoice type=1（英音）返回高码率 mp3（约 128kbps），1754 词总约 56MB。
本脚本用 PyAV（自带 ffmpeg 库）把音频重编码为 32kbps 单声道、32kHz 采样，
语音内容完全够用，总体积可压到约 2.5MB。

特性：
- 原地覆盖或输出到独立目录（--outdir），断点续传（已存在跳过）
- 容错：个别文件 PyAV 解码失败时跳过并记录
- 无需系统 ffmpeg（PyAV 自带 ffmpeg 库）

用法：
  python scripts/compress_audio.py [--indir PATH] [--outdir PATH] [--bitrate N]
"""

import argparse
import sys
import time
from pathlib import Path

import av

DEFAULT_BITRATE = 32000  # 32kbps，语音足够
DEFAULT_SAMPLE_RATE = 32000  # 32kHz


def compress_one(src: Path, dest: Path, bitrate: int, sample_rate: int) -> bool:
    """转码单个 mp3，成功返回 True。"""
    try:
        inp = av.open(str(src))
        out_cont = av.open(str(dest), "w", format="mp3")
        ost = out_cont.add_stream("mp3", rate=bitrate)
        try:
            ost.layout = "mono"
        except Exception:
            pass  # 单声道设置失败则保留原声道
        ost.codec_context.bit_rate = bitrate
        try:
            ost.codec_context.sample_rate = sample_rate
        except Exception:
            pass

        for frame in inp.decode(audio=0):
            frame.pts = None
            for pkt in ost.encode(frame):
                out_cont.mux(pkt)
        for pkt in ost.encode(None):
            out_cont.mux(pkt)
        out_cont.close()
        inp.close()
        return True
    except Exception as e:
        try:
            inp.close()
        except Exception:
            pass
        try:
            out_cont.close()
        except Exception:
            pass
        # 转码失败则清理半成品
        if dest.exists():
            dest.unlink()
        print(f"  跳过 {src.name}: {e}")
        return False


def main():
    parser = argparse.ArgumentParser(description="压缩有道整词音频")
    parser.add_argument("--indir", default="public/audio", help="输入音频目录")
    parser.add_argument("--outdir", default="public/audio", help="输出目录（默认原地覆盖）")
    parser.add_argument("--bitrate", type=int, default=DEFAULT_BITRATE, help="目标码率 bps")
    parser.add_argument("--sample-rate", type=int, default=DEFAULT_SAMPLE_RATE, help="目标采样率 Hz")
    args = parser.parse_args()

    indir = Path(args.indir)
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)

    files = sorted(indir.glob("*.mp3"))
    total = len(files)
    print(f"待压缩音频：{total} 个（{args.bitrate}bps 单声道，{args.sample_rate}Hz）")

    ok = 0
    fail = 0
    skip = 0
    t0 = time.time()

    for i, src in enumerate(files, 1):
        dest = outdir / src.name
        if args.indir == args.outdir:
            # 原地覆盖：无法用「已存在」判断续传，需标记。这里直接覆盖。
            pass
        else:
            if dest.exists():
                skip += 1
                continue

        # 原地覆盖时，先写临时文件再替换，避免中断留下半成品
        tmp = dest.with_suffix(".mp3.tmp")
        if compress_one(src, tmp, args.bitrate, args.sample_rate):
            tmp.replace(dest)
            ok += 1
        else:
            if tmp.exists():
                tmp.unlink()
            fail += 1

        if i % 100 == 0:
            elapsed = time.time() - t0
            speed = elapsed / i if i > 0 else 0
            remaining = total - i
            print(f"  进度 {i}/{total} | 成功 {ok} 失败 {fail} | 均速 {speed*1000:.0f}ms/词 | 剩余约 {speed*remaining:.0f}s")

    elapsed = time.time() - t0
    print(f"\n压缩完成：成功 {ok} 失败 {fail} 跳过 {skip}，总耗时 {elapsed:.0f}s")


if __name__ == "__main__":
    main()
