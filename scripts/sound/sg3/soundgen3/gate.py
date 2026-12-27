"""The ship gate: finish a raw take, measure it, and never let a silent or
hard-flagged one through.

ElevenLabs takes no seed, so a re-roll is simply another generation of the
same prompt. If none passes within the budget the take is refused with the
fix path - always a prompt to rewrite, never a threshold to loosen.
"""

from typing import Callable

import numpy as np

from . import post, qc
from .post import TakeStats

MAX_REROLLS = 3


class Refused(RuntimeError):
    """No generation within the budget produced a take the gate would ship."""


def judge(
    raw: np.ndarray,
    rate: int,
    loop: bool,
    level_db: float = post.LIGHT_LEVEL_DB,
    trim_db: float = post.LIGHT_TRIM_DB,
    musical: bool = False,
) -> dict:
    """Finish one raw take and measure it. A `musical` one may rest and fade."""
    finished, stats = post.finish_light(raw, rate, loop, level_db, trim_db)
    report = (
        qc.measure(finished, rate, loop, raw_peak_dbfs=float(stats.raw_peak_dbfs), music=musical)
        if not stats.empty
        else {"flags": ["empty"]}
    )
    return {"audio": finished, "rate": rate, "stats": stats, "qc": report}


def hard_flags(judged: dict) -> set[str]:
    return set(judged["qc"]["flags"]) & qc.HARD_FLAGS


def shippable(judged: dict) -> bool:
    stats: TakeStats = judged["stats"]
    return not stats.empty and not hard_flags(judged)


def rank(judged: dict) -> tuple[int, int]:
    """Lower is better: hard flags (a silent take worst of all), then
    advisory ones."""
    flags = set(judged["qc"]["flags"])
    hard = len(flags & qc.HARD_FLAGS) + (5 if judged["stats"].empty else 0)
    return hard, len(flags - qc.HARD_FLAGS)


def why(judged: dict) -> str:
    return "silent" if judged["stats"].empty else ", ".join(judged["qc"]["flags"])


def refusal(best: dict, tried: int) -> Refused:
    flags = ["silent"] if best["stats"].empty else sorted(hard_flags(best))
    fixes = "; ".join(qc.FIX_PATH[f] for f in flags if f in qc.FIX_PATH)
    return Refused(f"every generation came back {', '.join(flags)} ({tried} tried): {fixes}")


def pick_take(
    generate: Callable[[], dict],
    max_rerolls: int = MAX_REROLLS,
    log: Callable[[str], None] = print,
) -> tuple[dict, int]:
    """Generate-and-judge until a take is shippable or the budget is
    spent. `generate()` renders and judges one take. Returns (judged,
    rerolls); raises Refused when every one tripped the gate."""
    best = generate()
    rerolls = 0
    while not shippable(best) and rerolls < max_rerolls:
        rerolls += 1
        log(f"  {why(best)}; re-rolling ({rerolls}/{max_rerolls})")
        candidate = generate()
        if rank(candidate) < rank(best):
            best = candidate
    if not shippable(best):
        raise refusal(best, rerolls + 1)
    return best, rerolls
