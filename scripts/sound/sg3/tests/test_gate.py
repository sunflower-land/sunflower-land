"""The ship gate: a take with a hard flag never reaches assets/. It is
re-rolled and, if no generation passes, refused with the fix path in the
message rather than shipped with the flag on it."""

import pytest

from soundgen3 import gate, qc
from soundgen3.post import TakeStats


def _judged(flags=(), empty=False):
    return {"stats": TakeStats(-6.0, 1.0, empty), "qc": {"flags": list(flags)}}


def _pick(answers, max_rerolls=3):
    queue = list(answers)
    asked = []

    def generate():
        asked.append(1)
        return queue.pop(0)

    result = gate.pick_take(generate, max_rerolls, log=lambda line: None)
    return result, len(asked)


def test_only_faults_refuse_and_descriptions_of_the_take_are_advisory():
    assert {"faint", "dropout", "seam"} <= gate.qc.HARD_FLAGS
    assert not {"sharp", "dull", "subsonic", "noisy", "hiss"} & gate.qc.HARD_FLAGS


def test_a_take_with_a_hole_is_refused_when_every_generation_has_one():
    with pytest.raises(gate.Refused) as err:
        _pick([_judged(flags=["dropout"])] * 4)
    message = str(err.value)
    assert "dropout" in message
    assert "4 tried" in message  # the first plus three re-rolls
    assert qc.FIX_PATH["dropout"] in message  # names the fix path


def test_a_dull_take_ships_without_a_re_roll():
    (best, rerolls), _asked = _pick([_judged(flags=["dull"])])
    assert rerolls == 0
    assert best["qc"]["flags"] == ["dull"]


def test_re_rolling_stops_at_the_first_clean_take():
    (best, rerolls), asked = _pick([_judged(flags=["dropout"]), _judged(), _judged()])
    assert (rerolls, asked) == (1, 2)
    assert best["qc"]["flags"] == []


def test_a_clean_first_take_costs_one_generation():
    (_best, rerolls), asked = _pick([_judged()])
    assert (rerolls, asked) == (0, 1)


def test_a_sharp_take_ships_without_a_re_roll():
    (best, rerolls), _asked = _pick([_judged(flags=["sharp"])])
    assert rerolls == 0
    assert best["qc"]["flags"] == ["sharp"]


def test_a_silent_take_is_refused():
    with pytest.raises(gate.Refused, match="silent"):
        _pick([_judged(empty=True)] * 4)


def test_a_flagged_first_take_never_ships_even_if_the_re_roll_is_worse():
    with pytest.raises(gate.Refused, match="dropout"):
        _pick([_judged(flags=["dropout"]), _judged(empty=True)], max_rerolls=1)


def test_fewer_advisory_flags_rank_better_between_shippable_takes():
    assert gate.rank(_judged()) < gate.rank(_judged(flags=["sharp"])) < gate.rank(_judged(flags=["dropout"]))
