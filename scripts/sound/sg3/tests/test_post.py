import numpy as np

from soundgen3.post import EMPTY_PEAK_DBFS, finish_light, integrated_lufs, is_empty, trim_leading_silence

RATE = 48000


def tone(hz: float, seconds: float, amp: float = 0.5) -> np.ndarray:
    t = np.arange(int(RATE * seconds)) / RATE
    return (amp * np.sin(2 * np.pi * hz * t)).astype(np.float32)


def test_trim_leading_silence_keeps_attack():
    x = np.concatenate([np.zeros(RATE // 2, dtype=np.float32), tone(440, 0.5)])
    y = trim_leading_silence(x)
    assert y.size < x.size
    assert abs(y[:10]).max() > 0


def test_empty_take_is_flagged_not_normalised_into_static():
    floor = (np.random.default_rng(0).standard_normal(RATE) * 10 ** ((EMPTY_PEAK_DBFS - 6) / 20) / 4).astype(np.float32)
    assert is_empty(floor)
    _, stats = finish_light(floor, RATE, loop=False)
    assert stats.empty


def test_integrated_lufs_of_a_known_sine():
    rate = 48000
    # A -20 dBFS 1 kHz sine measures about -23 LUFS (K-weighting is ~0 dB at 1 kHz; -0.691 offset; rms = peak-3 dB).
    x = (np.sin(2 * np.pi * 1000 * np.arange(rate * 3) / rate) * 10 ** (-20 / 20)).astype(np.float32)
    assert abs(integrated_lufs(x, rate) - (-23.7)) < 1.0


def test_sharpness_is_actually_measured():
    # mosqito fails to import without matplotlib, and qc swallows that
    # into "no reading" - which silently switches the sharpness gate off.
    from soundgen3 import qc

    assert qc.sharpness_acum(tone(3000, 0.5), RATE) is not None


from soundgen3 import post  # noqa: E402


def _click(rate=44100, lead_s=0.1, peak=0.2):
    x = np.zeros(int(rate * 0.6), dtype=np.float32)
    start = int(rate * lead_s)
    t = np.arange(int(rate * 0.2)) / rate
    x[start : start + t.size] = (peak * np.exp(-t * 30) * np.sin(2 * np.pi * 900 * t)).astype(np.float32)
    return x


def test_the_light_finish_only_trims_fades_and_applies_one_gain():
    raw = _click()
    out, stats = post.finish_light(raw, 44100, loop=False, level_db=-24.0)
    start = int(44100 * 0.1)
    body = slice(200, 2000)  # clear of the trim point and the fade-out
    offset = np.flatnonzero(np.abs(raw) > np.abs(raw).max() * 10 ** (-45 / 20))[0]
    ratio = out[body] / raw[offset:][body]
    assert offset >= start - 1 and np.allclose(ratio, ratio[0], rtol=1e-3)  # one constant gain, lead-in gone
    assert abs(post.loudest_window_db(out, 44100) - (-24.0)) < 0.2
    assert out[-1] == 0.0 and not stats.empty


def test_the_light_finish_turns_a_peaky_take_up_less_instead_of_limiting():
    raw = _click(peak=0.5)
    out, _stats = post.finish_light(raw, 44100, loop=False, level_db=0.0)  # unreachable without clipping
    assert abs(float(np.abs(out).max()) - 10 ** (-1 / 20)) < 1e-3
    offset = np.flatnonzero(np.abs(raw) > np.abs(raw).max() * 10 ** (-45 / 20))[0]
    ratio = out[200:2000] / raw[offset:][200:2000]
    assert np.allclose(ratio, ratio[0], rtol=1e-3)


def test_the_light_finish_keeps_every_sample_of_a_loop():
    raw = _click()
    out, _stats = post.finish_light(raw, 44100, loop=True)
    assert out.shape == raw.shape and out[-1] == raw[-1] == 0.0


def test_a_sounds_own_trim_cuts_a_quiet_lead_in():
    lead = tone(440, 0.2, 0.02)
    x = np.concatenate([lead, tone(440, 0.3, 0.5)])
    default, _ = finish_light(x, RATE, loop=False)
    tight, _ = finish_light(x, RATE, loop=False, trim_db=-20.0)
    assert default.size > x.size * 0.95
    assert abs(tight.size - RATE * 0.3) < RATE * 0.01
