import numpy as np

from soundgen3 import qc


RATE = 48000


def test_dull_take_is_flagged_and_bright_one_is_not():
    rng = np.random.default_rng(1)
    bright = (rng.standard_normal(RATE) * 0.1).astype(np.float32)
    assert "dull" not in qc.measure(bright, RATE, loop=False)["flags"]
    t = np.arange(RATE) / RATE
    dull = (0.3 * np.sin(2 * np.pi * 120 * t)).astype(np.float32)  # a pure low tone
    assert "dull" in qc.measure(dull, RATE, loop=False)["flags"]


def test_dropout_is_detected_and_edges_are_ignored():
    rng = np.random.default_rng(2)
    x = (rng.standard_normal(RATE * 4) * 0.1).astype(np.float32)
    x[RATE * 2 : RATE * 2 + int(0.3 * RATE)] *= 0.001  # 300 ms hole in the middle
    assert qc.dropout_s(x, RATE) >= 0.25
    y = (rng.standard_normal(RATE * 4) * 0.1).astype(np.float32)
    y[: int(0.3 * RATE)] *= 0.001  # a quiet lead-in is not a dropout
    assert qc.dropout_s(y, RATE) == 0.0


def test_subsonic_share_flags_rumble():
    t = np.arange(RATE * 2) / RATE
    rumble = (0.5 * np.sin(2 * np.pi * 15 * t)).astype(np.float32)
    assert "subsonic" in qc.measure(rumble, RATE, loop=False)["flags"]


def test_seam_step_only_for_loops():
    x = np.linspace(-0.5, 0.5, RATE, dtype=np.float32)  # big step across the loop point
    assert "seam" in qc.measure(x, RATE, loop=True)["flags"]
    assert "seam" not in qc.measure(x, RATE, loop=False)["flags"]


def test_white_noise_is_noisy_and_a_tone_is_not():
    rng = np.random.default_rng(3)
    noise = (rng.standard_normal(RATE * 2) * 0.1).astype(np.float32)
    assert "noisy" in qc.measure(noise, RATE, loop=False)["flags"]
    t = np.arange(RATE * 2) / RATE
    tone = (0.3 * np.sin(2 * np.pi * 440 * t) * np.exp(-t)).astype(np.float32)
    assert "noisy" not in qc.measure(tone, RATE, loop=False)["flags"]


def test_faint_raw_take_is_flagged():
    rng = np.random.default_rng(4)
    x = (rng.standard_normal(RATE) * 0.1).astype(np.float32)
    assert "faint" in qc.measure(x, RATE, loop=False, raw_peak_dbfs=-36.0)["flags"]
    assert "faint" not in qc.measure(x, RATE, loop=False, raw_peak_dbfs=-6.0)["flags"]


def test_music_tolerates_rests_but_not_long_holes():
    rng = np.random.default_rng(5)
    x = (rng.standard_normal(RATE * 10) * 0.1).astype(np.float32)
    x[RATE * 4 : RATE * 4 + int(0.8 * RATE)] *= 0.001  # an 800 ms rest
    assert "dropout" not in qc.measure(x, RATE, loop=False, music=True)["flags"]
    assert "dropout" in qc.measure(x, RATE, loop=False, music=False)["flags"]
    x[RATE * 6 : RATE * 6 + int(2.5 * RATE)] *= 0.001  # a 2.5 s hole
    assert "dropout" in qc.measure(x, RATE, loop=False, music=True)["flags"]


def _hit_on_floor(floor_dbfs: float, seed: int = 7) -> np.ndarray:
    rng = np.random.default_rng(seed)
    t = np.arange(int(RATE * 1.0)) / RATE
    hit = (0.4 * np.sin(2 * np.pi * 520 * t) * np.exp(-5 * t)).astype(np.float32)
    x = np.concatenate([np.zeros(int(0.2 * RATE), np.float32), hit, np.zeros(int(0.5 * RATE), np.float32)])
    return (x + rng.standard_normal(x.size) * 10 ** (floor_dbfs / 20)).astype(np.float32)


def test_hiss_is_flagged_on_a_one_shot_whose_quiet_parts_are_noise():
    report = qc.measure(_hit_on_floor(-35.0), RATE, loop=False)
    assert "hiss" in report["flags"]
    assert report["floorDb"] > -40
    clean = qc.measure(_hit_on_floor(-90.0), RATE, loop=False)
    assert "hiss" not in clean["flags"]
    assert clean["floorDb"] < -60


def test_hiss_is_not_a_loop_or_music_flag():
    x = _hit_on_floor(-35.0)
    assert "hiss" not in qc.measure(x, RATE, loop=True)["flags"]
    assert "hiss" not in qc.measure(x, RATE, loop=False, music=True)["flags"]


def test_a_quiet_tonal_tail_is_not_hiss():
    t = np.arange(RATE * 2) / RATE
    bell = (0.5 * np.sin(2 * np.pi * 880 * t) * np.exp(-2 * t)).astype(np.float32)  # decays 35 dB, tonal all the way
    assert "hiss" not in qc.measure(bell, RATE, loop=False)["flags"]
