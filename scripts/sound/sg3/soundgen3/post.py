"""The finish every take gets: silent lead-in trimmed, a short fade-out, and
one constant gain. Nothing here reshapes a take (no filter, noise removal or
limiter) - a take that sounds wrong is re-rolled or re-prompted instead."""

import subprocess
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

# A raw take peaking this far under full scale is a noise floor with
# nothing on it; turning it up would ship a burst of static.
EMPTY_PEAK_DBFS = -40.0

#: Where a take's loudest 400 ms lands, unless the sound sets `levelDb`.
#: Held lower when that would pass the peak ceiling.
LIGHT_LEVEL_DB = -20.0
LIGHT_PEAK_CEILING_DB = -1.0
LIGHT_TRIM_DB = -45.0
LIGHT_FADE_OUT_MS = 15.0
LIGHT_WINDOW_S = 0.4


@dataclass
class TakeStats:
    raw_peak_dbfs: float
    duration_s: float
    empty: bool
    lufs: float | None = None
    true_peak_dbfs: float | None = None


def _db(x: float) -> float:
    return 20.0 * np.log10(max(float(x), 1e-9))


def to_mono(samples: np.ndarray) -> np.ndarray:
    x = np.nan_to_num(np.asarray(samples, dtype=np.float32))
    if x.ndim > 2:
        x = x.reshape(-1, x.shape[-1])
    if x.ndim == 2:
        x = x.mean(axis=1 if x.shape[1] < x.shape[0] else 0)
    return x.astype(np.float32)


def trim_leading_silence(x: np.ndarray, threshold_db: float = LIGHT_TRIM_DB) -> np.ndarray:
    peak = float(np.abs(x).max()) if x.size else 0.0
    if peak <= 0:
        return x
    above = np.flatnonzero(np.abs(x) > peak * 10 ** (threshold_db / 20))
    return x[above[0] :] if above.size else x


def is_empty(raw: np.ndarray) -> bool:
    peak = float(np.abs(raw).max()) if raw.size else 0.0
    return _db(peak) < EMPTY_PEAK_DBFS


def _sos(b0, b1, b2, a0, a1, a2) -> np.ndarray:
    return np.array([[b0 / a0, b1 / a0, b2 / a0, 1.0, a1 / a0, a2 / a0]])


def high_shelf(x: np.ndarray, rate: int, f0: float, gain_db: float, slope: float = 1.0) -> np.ndarray:
    if abs(gain_db) < 1e-6:
        return x
    A = 10 ** (gain_db / 40)
    w0 = 2 * np.pi * f0 / rate
    alpha = np.sin(w0) / 2 * np.sqrt((A + 1 / A) * (1 / slope - 1) + 2)
    c = np.cos(w0)
    sq = 2 * np.sqrt(A) * alpha
    sos = _sos(
        A * ((A + 1) + (A - 1) * c + sq), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - sq),
        (A + 1) - (A - 1) * c + sq, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - sq,
    )
    return signal.sosfilt(sos, x, axis=-1).astype(np.float32)


# ---- Loudness (ITU-R BS.1770-4) and true peak


def _k_weight(x: np.ndarray, rate: int) -> np.ndarray:
    # Stage 1: +4 dB high shelf at ~1.68 kHz; stage 2: RLB high-pass ~38 Hz.
    y = high_shelf(x, rate, 1681.974450955533, 3.999843853973347, slope=1.0)
    w0 = 2 * np.pi * 38.13547087602444 / rate
    q = 0.5003270373238773
    alpha = np.sin(w0) / (2 * q)
    c = np.cos(w0)
    sos = _sos((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + alpha, -2 * c, 1 - alpha)
    return signal.sosfilt(sos, y, axis=-1).astype(np.float32)


def integrated_lufs(x: np.ndarray, rate: int) -> float:
    """Gated integrated loudness; mono (N,) or stereo (2, N), channel powers
    summed as BS.1770 does. Short clips (< 400 ms) are one block."""
    if x.size == 0:
        return -70.0
    k = _k_weight(x, rate).astype(np.float64)
    power = (k ** 2).sum(axis=0) if k.ndim == 2 else k ** 2  # per-sample power summed over channels
    block = int(0.4 * rate)
    hop = int(0.1 * rate)
    if power.size <= block:
        return -0.691 + 10 * np.log10(max(float(np.mean(power)), 1e-12))
    starts = range(0, power.size - block + 1, hop)
    powers = np.array([np.mean(power[s : s + block]) for s in starts])
    loud = -0.691 + 10 * np.log10(np.maximum(powers, 1e-12))
    keep = loud > -70.0
    if not keep.any():
        return -70.0
    rel = -0.691 + 10 * np.log10(max(float(np.mean(powers[keep])), 1e-12)) - 10.0
    keep = keep & (loud > rel)
    if not keep.any():
        return -70.0
    return float(-0.691 + 10 * np.log10(max(float(np.mean(powers[keep])), 1e-12)))


def true_peak_dbfs(x: np.ndarray, rate: int) -> float:
    if x.size == 0:
        return -120.0
    over = signal.resample_poly(x.astype(np.float64), 4, 1, axis=-1)
    return _db(float(np.abs(over).max()))


def loudest_window_db(x: np.ndarray, rate: int, window_s: float = LIGHT_WINDOW_S) -> float:
    """RMS of the loudest window (the whole clip when shorter), dBFS -
    the level measure for short cues, where integrated LUFS misreads."""
    mono = to_mono(x).astype(np.float64)
    if mono.size == 0:
        return -120.0
    size = min(int(rate * window_s), mono.size)
    sums = np.cumsum(np.concatenate(([0.0], mono * mono)))
    return _db(float(np.sqrt(max((sums[size:] - sums[:-size]).max(), 0.0) / size)))


def finish_light(raw: np.ndarray, rate: int, loop: bool, level_db: float = LIGHT_LEVEL_DB, trim_db: float = LIGHT_TRIM_DB) -> tuple[np.ndarray, TakeStats]:
    """Lead-in trim and a fade-out on one-shots (a loop keeps every
    sample: its seam is the take's own ends), then one constant gain. No
    filter, no floor stage, no loudness target, no limiter."""
    mono = to_mono(raw).astype(np.float32)
    raw_peak = float(np.abs(mono).max()) if mono.size else 0.0
    empty = is_empty(mono)
    x = mono if loop else trim_leading_silence(mono, trim_db)
    peak = float(np.abs(x).max()) if x.size else 0.0
    if peak > 0 and not empty:
        wanted = 10 ** ((level_db - loudest_window_db(x, rate)) / 20)
        x = (x * min(wanted, 10 ** (LIGHT_PEAK_CEILING_DB / 20) / peak)).astype(np.float32)
    if not loop:
        n = min(int(rate * LIGHT_FADE_OUT_MS / 1000), x.shape[-1] // 2)
        if n > 0:
            x = x.copy()
            if trim_db > LIGHT_TRIM_DB:  # a cut inside the sound: 2 ms ramp, so it cannot click
                m = min(int(rate * 0.002), n)
                x[:m] *= np.linspace(0.0, 1.0, m, dtype=np.float32)
            x[-n:] *= np.linspace(1.0, 0.0, n, dtype=np.float32)
    return x, TakeStats(
        raw_peak_dbfs=_db(raw_peak), duration_s=x.shape[-1] / rate, empty=empty,
        lufs=round(integrated_lufs(x, rate), 2) if x.size else None,
        true_peak_dbfs=round(true_peak_dbfs(x, rate), 2),
    )


def write_wav(path: Path, x: np.ndarray, rate: int) -> None:
    if x.size == 0:
        raise ValueError("refusing to write an empty take")
    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(path), np.nan_to_num(x), int(rate), subtype="PCM_16", format="WAV")


def encode_m4a(wav_path: Path, m4a_path: Path, bitrate: str = "160k") -> None:
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error", "-i", str(wav_path),
            "-c:a", "aac", "-b:a", bitrate, "-movflags", "+faststart", str(m4a_path),
        ],
        check=True,
    )
