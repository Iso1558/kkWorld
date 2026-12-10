#!/usr/bin/env python3
"""
音节发音时间戳生成（二期·静音定界 + 权重内插）。

对齐策略（务实精确，零重型依赖）：
  1. 静音定界：能量阈值定位真实发音段 [t0, t1]，吸收有道词首/尾
     的静音（这是「发音不对」的主因——词首 0.3~0.7s 静音）；
  2. 权重内插：发音段内部按音素权重比例分配每个音节的时间区间。

说明：曾尝试能量谷边界，但连续英语语音音节间无清晰能量谷，
     反而把音节切碎（如 activity 的 tiv 90ms），故最终采用
     「静音定界 + 权重内插」，稳定且明显优于旧固定 6% padding。

输入：
  - public/data/syllables.json（含 phones + syllablePhones）
  - public/audio/<word>.mp3
输出：
  - public/data/syllable_times.json  {"<word>": {"times": [[s,e],...], "total": dur}}
"""
import argparse
import json
from pathlib import Path

import av
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SYLLABLES = ROOT / "public" / "data" / "syllables.json"
AUDIO = ROOT / "public" / "audio"
OUT = ROOT / "public" / "data" / "syllable_times.json"

PRIMARY, SECONDARY, UNSTRESSED, CONSONANT = 1.8, 1.3, 1.0, 0.7
VOWELS = {"AA", "AE", "AH", "AO", "AW", "AY", "EH", "ER", "EY",
          "IH", "IY", "OW", "OY", "UH", "UW"}

FRAME_MS = 5
SMOOTH_FRAMES = 7
SPEECH_THRESH_DB = -45
PAD_MS = 15  # 发音段两端各留 15ms 呼吸余量，避免首音被切掉


def is_vowel(p):
    return p.rstrip("012") in VOWELS


def phone_weight(p):
    if not is_vowel(p):
        return CONSONANT
    s = int(p[-1]) if p[-1].isdigit() else 0
    return PRIMARY if s == 1 else (SECONDARY if s == 2 else UNSTRESSED)


def load_audio(word):
    p = AUDIO / f"{word}.mp3"
    if not p.exists():
        return None, None
    c = av.open(str(p))
    s = c.streams.audio[0]
    r = av.AudioResampler(format="fltp", layout="mono", rate=s.rate)
    fs = []
    for f in c.decode(s):
        for rf in r.resample(f):
            fs.append(rf.to_ndarray())
    if not fs:
        return None, None
    return np.concatenate(fs, axis=1)[0].astype(np.float32), s.rate


def rms_env(audio, sr, hop):
    n = len(audio)
    out = []
    for i in range(0, n - hop + 1, hop):
        seg = audio[i:i + hop]
        out.append(float(np.sqrt(np.mean(seg * seg) + 1e-12)))
    return np.array(out, dtype=np.float32)


def smooth(x, win):
    if win <= 1 or len(x) < win:
        return x.copy()
    k = np.ones(win, dtype=np.float32) / win
    return np.convolve(x, k, mode="same")


def speech_bounds(env, sr, hop, thresh_db=SPEECH_THRESH_DB, pad_ms=PAD_MS):
    """返回真实发音段 (start_sec, end_sec)，含两端呼吸余量。"""
    if env.size == 0:
        return 0.0, 0.0
    peak = float(env.max())
    if peak <= 0:
        return 0.0, len(env) * hop / sr
    env_db = 20 * np.log10(env / peak + 1e-12)
    idx = np.where(env_db > thresh_db)[0]
    if len(idx) == 0:
        return 0.0, len(env) * hop / sr
    frame_sec = hop / sr
    pad = pad_ms / 1000.0
    s = max(0.0, float(idx[0] * frame_sec) - pad)
    e = min(len(env) * frame_sec, float((idx[-1] + 1) * frame_sec) + pad)
    return s, e


def align_times(entry, audio, sr):
    phones = entry["phones"]
    syl_phones = entry["syllablePhones"]
    hop = max(1, int(sr * FRAME_MS / 1000))
    env = rms_env(audio, sr, hop)
    env_s = smooth(env, SMOOTH_FRAMES)
    t0, t1 = speech_bounds(env_s, sr, hop)

    if t1 <= t0:
        t1 = t0 + 0.01

    ws = [phone_weight(p) for p in phones]
    total = sum(ws) or 1.0
    out = []
    acc = 0.0
    for idxs in syl_phones:
        seg = sum(ws[i] for i in idxs)
        s = t0 + acc / total * (t1 - t0)
        acc += seg
        e = t0 + acc / total * (t1 - t0)
        out.append((round(s, 4), round(e, 4)))
    return out


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default=str(OUT))
    parser.add_argument("--words", nargs="*", help="只处理指定词（调试用）")
    args = parser.parse_args()

    data = json.load(open(SYLLABLES, encoding="utf-8"))
    words = args.words if args.words else list(data.keys())

    result = {}
    ok = skip = 0
    for w in words:
        entry = data.get(w)
        if not entry or "phones" not in entry or "syllablePhones" not in entry:
            skip += 1
            continue
        audio, sr = load_audio(w)
        if audio is None:
            skip += 1
            continue
        times = align_times(entry, audio, sr)
        result[w] = {"times": times, "total": round(len(audio) / sr, 4)}
        ok += 1

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=0)

    print(f"完成：{ok} 词，{skip} 跳过")
    print(f"输出：{out}")
    for w in ["utensil", "activity", "reaction", "agent", "transaction"]:
        if w in result:
            syls = data[w]["syllables"]
            print(f"\n{w}:")
            for syl, (s, e) in zip(syls, result[w]["times"]):
                print(f"  {syl:8s} {s:.2f}s ~ {e:.2f}s ({(e-s)*1000:.0f}ms)")


if __name__ == "__main__":
    main()
