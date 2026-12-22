"""The ear gate: what every finished take is measured against, and the
flags a designer sees.

  sharpness   DIN 45692 (mosqito), acum. Above ~3.2 listeners call a
              sound shrill; coin/sparkle cues were the classic offenders.
  subsonic    share of energy under 30 Hz; a loop that was 96% rumble
              once shipped. Over 2% is a flag.
  hf share    energy above 5 kHz as a fraction of the whole, in dB. The
              "underwater" take is one with almost nothing up there:
              below -38 dB is flagged dull.
  dropouts    a hole deeper than 25 dB under the file's own median for
              longer than 150 ms (away from the edges): a decode glitch.
  seam        loops only: level step across the loop point relative to
              the peak; over 1.0 (x peak) means an audible click.
  floor       how far the quietest 50 ms windows sit under the loudest,
              in dB -70 is clean, -30 is a hiss bed. A
              one-shot whose floor is within 40 dB of its peak AND whose
              quiet windows are noise-like (flatness over 0.3) is "hiss":
              the generator left noise under it, or the sound
              itself is a wash. Loops and music are exempt: a bed's
              quiet is its texture, a mix's quiet is a mix's quiet.
"""

import contextlib
import io

import numpy as np

SHARPNESS_MAX_ACUM = 3.2
SUBSONIC_BELOW_HZ = 30.0
SUBSONIC_MAX_SHARE = 0.02
HF_ABOVE_HZ = 5000.0
HF_DULL_DB = -38.0
DROPOUT_DEPTH_DB = 25.0
DROPOUT_MAX_S = 0.15
# Music has rests and breakdowns; only a hole longer than this counts.
MUSIC_DROPOUT_MAX_S = 2.0
DROPOUT_EDGE_S = 0.5
DROPOUT_WINDOW_S = 0.05
SEAM_STEP_MAX_RATIO = 1.0
# A raw take peaking under this (before the level stage) is mostly the
# model's noise floor; normalising it to target just makes the floor loud.
FAINT_PEAK_DBFS = -30.0
# Spectral flatness (geometric / arithmetic mean of the power spectrum)
# is ~1 for white noise and near 0 for anything tonal or structured.
# Sound effects with a source sit well under 0.4; a take over this is
# hiss with a vague shape. Measured on the mid band, 200 Hz to 8 kHz.
NOISY_FLATNESS = 0.45
# A one-shot's floor closer than this to its peak, with noise-like quiet
# windows, is hiss. A clean take sits at -55 or better.
HISS_FLOOR_DB = -40.0
HISS_FLATNESS = 0.3
#: The quietest tenth of windows are the floor; frames this close to it count.
FLOOR_PERCENTILE = 10
FLOOR_BAND_DB = 6.0


def _mono(x: np.ndarray) -> np.ndarray:
    return x.mean(axis=0) if x.ndim == 2 else x


def sharpness_acum(x: np.ndarray, rate: int) -> float | None:
    try:
        from mosqito.sq_metrics import sharpness_din_st
    except Exception:  # noqa: BLE001
        return None
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            return float(sharpness_din_st(_mono(x).astype(np.float64), rate, weighting="din"))
    except Exception:  # noqa: BLE001
        return None


def band_shares(x: np.ndarray, rate: int) -> tuple[float, float]:
    """(subsonic share, high-band share in dB)."""
    mono = _mono(x).astype(np.float64)
    if mono.size == 0:
        return 0.0, -120.0
    spectrum = np.abs(np.fft.rfft(mono)) ** 2
    freqs = np.fft.rfftfreq(mono.size, 1 / rate)
    total = float(spectrum.sum())
    if total <= 0:
        return 0.0, -120.0
    sub = float(spectrum[freqs < SUBSONIC_BELOW_HZ].sum() / total)
    hf = float(spectrum[freqs >= HF_ABOVE_HZ].sum() / total)
    return sub, 10 * np.log10(max(hf, 1e-12))


def spectral_flatness(x: np.ndarray, rate: int) -> float:
    """Median per-frame spectral flatness over 200 Hz-8 kHz, 0 (tonal) to 1 (white noise)."""
    mono = _mono(x).astype(np.float64)
    n = 2048
    if mono.size < n:
        return 0.0
    frames = mono[: (mono.size // n) * n].reshape(-1, n) * np.hanning(n)
    spec = np.abs(np.fft.rfft(frames, axis=1)) ** 2 + 1e-12
    freqs = np.fft.rfftfreq(n, 1 / rate)
    band = (freqs >= 200) & (freqs <= 8000)
    spec = spec[:, band]
    flat = np.exp(np.mean(np.log(spec), axis=1)) / np.mean(spec, axis=1)
    # only frames with energy count (silence has undefined flatness)
    energy = spec.sum(axis=1)
    keep = energy > energy.max() * 1e-3
    return float(np.median(flat[keep])) if keep.any() else 0.0


def level_windows(x: np.ndarray, rate: int) -> tuple[np.ndarray, int]:
    mono = _mono(x)
    hop = max(1, int(DROPOUT_WINDOW_S * rate))
    n = mono.size // hop
    if n == 0:
        return np.array([]), hop
    frames = mono[: n * hop].reshape(n, hop)
    rms = np.sqrt(np.mean(frames.astype(np.float64) ** 2, axis=1))
    return 20 * np.log10(np.maximum(rms, 1e-9)), hop


def dropout_s(x: np.ndarray, rate: int, min_s: float = DROPOUT_MAX_S) -> float:
    levels, hop = level_windows(x, rate)
    if levels.size == 0:
        return 0.0
    median = float(np.median(levels))
    below = levels < median - DROPOUT_DEPTH_DB
    edge = int(DROPOUT_EDGE_S / DROPOUT_WINDOW_S)
    if edge:
        below[:edge] = False
        below[max(below.size - edge, 0) :] = False
    longest = run = 0
    for b in below:
        run = run + 1 if b else 0
        longest = max(longest, run)
    seconds = longest * DROPOUT_WINDOW_S
    return seconds if seconds >= min_s else 0.0


def floor_under_peak_db(x: np.ndarray, rate: int) -> float:
    """How far the quietest windows sit under the loudest (negative dB)."""
    levels, _ = level_windows(x, rate)
    if levels.size == 0:
        return 0.0
    return float(np.percentile(levels, FLOOR_PERCENTILE) - levels.max())


def quiet_flatness(x: np.ndarray, rate: int) -> float:
    """Median spectral flatness (200 Hz-8 kHz) of the frames that sit at the
    floor: near 0 for a quiet tone, 0.3-1 for hiss."""
    mono = _mono(np.asarray(x, dtype=np.float64))
    n = 2048
    if mono.size < n * 2:
        return 0.0
    frames = mono[: (mono.size // n) * n].reshape(-1, n) * np.hanning(n)
    spec = np.abs(np.fft.rfft(frames, axis=1)) ** 2 + 1e-18
    freqs = np.fft.rfftfreq(n, 1 / rate)
    spec = spec[:, (freqs >= 200) & (freqs <= 8000)]
    energy_db = 10 * np.log10(spec.sum(axis=1))
    floor_db = float(np.percentile(energy_db, FLOOR_PERCENTILE))
    quiet = energy_db <= floor_db + FLOOR_BAND_DB
    flat = np.exp(np.mean(np.log(spec[quiet]), axis=1)) / np.mean(spec[quiet], axis=1)
    return float(np.median(flat)) if flat.size else 0.0


def seam_step_ratio(x: np.ndarray) -> float:
    mono = _mono(x)
    if mono.size < 2:
        return 0.0
    peak = float(np.abs(mono).max()) or 1.0
    return float(abs(mono[0] - mono[-1]) / peak)


def measure(x: np.ndarray, rate: int, loop: bool, raw_peak_dbfs: float | None = None, music: bool = False) -> dict:
    sub, hf_db = band_shares(x, rate)
    sharp = sharpness_acum(x, rate)
    drop = dropout_s(x, rate, MUSIC_DROPOUT_MAX_S if music else DROPOUT_MAX_S)
    seam = seam_step_ratio(x) if loop else None
    flat = spectral_flatness(x, rate)
    floor_db = floor_under_peak_db(x, rate)
    quiet_flat = quiet_flatness(x, rate)
    flags: list[str] = []
    if not loop and not music and floor_db > HISS_FLOOR_DB and quiet_flat > HISS_FLATNESS:
        flags.append("hiss")
    if raw_peak_dbfs is not None and raw_peak_dbfs < FAINT_PEAK_DBFS:
        flags.append("faint")
    if flat > NOISY_FLATNESS:
        flags.append("noisy")
    if sharp is not None and sharp > SHARPNESS_MAX_ACUM:
        flags.append("sharp")
    if sub > SUBSONIC_MAX_SHARE:
        flags.append("subsonic")
    if hf_db < HF_DULL_DB and not music:  # a soft piano piece is allowed to be dark
        flags.append("dull")
    if drop > 0:
        flags.append("dropout")
    if seam is not None and seam > SEAM_STEP_MAX_RATIO:
        flags.append("seam")
    out = {
        "subsonicShare": round(sub, 4),
        "hfShareDb": round(hf_db, 1),
        "dropoutS": round(drop, 2),
        "flatness": round(flat, 3),
        "floorDb": round(floor_db, 1),
        "flags": flags,
    }
    if raw_peak_dbfs is not None:
        out["rawPeakDbfs"] = round(raw_peak_dbfs, 1)
    if sharp is not None:
        out["sharpnessAcum"] = round(sharp, 2)
    if seam is not None:
        out["seamStep"] = round(seam, 3)
    return out


#: Faults no listener would accept. Every other flag is advisory: it
#: describes the take, ships with it and is reported.
HARD_FLAGS = {"dropout", "faint", "seam"}

#: What to change when every take trips the same flag; shown in the sound's error.
FIX_PATH = {
    "silent": "give the subject a concrete source and a slightly longer duration",
    "dull": "almost nothing above 5 kHz (the underwater sound): name a brighter prop and drop soft or muffled words",
    "faint": "the model answered quietly: ask for a close, present source, not a distant or gentle one",
    "noisy": "hiss with a vague shape: name a concrete prop and one clear action",
    "hiss": "a hiss bed under the sound: name a single dry close-miked prop",
    "dropout": "a hole in the audio: re-roll, or try a simpler gesture",
    "subsonic": "mostly rumble under 30 Hz: name a smaller, higher prop",
    "seam": "the loop clicks at its seam: ask for a steadier, more even texture",
}
