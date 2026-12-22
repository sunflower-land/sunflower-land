"""Records the western songs.

    record.py <output folder> [song or season ...]   record them
    record.py --check [song or season ...]           only check the writing

Needs numpy and ffmpeg: scripts/sound/sg3/.venv has numpy.
"""

import importlib
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import band  # noqa: E402

VARIATIONS = ["alternating", "pratfall", "tiptoe", "scramble"]
SETS = ["spring", "summer", "autumn", "winter", "village"]


def check(song):
    """What can be told from the notes alone, as a list of complaints."""
    problems = []
    chords, leads = {}, []
    for bar, kind, beat, what in song.log:
        if kind == "chord":
            chords.setdefault(bar, set()).update(m % 12 for m in what)
        else:
            leads.append((bar, beat, what))

    seconds = max(e[0] for e in song.events) + 2.4
    if not 90 <= seconds <= 155:
        problems.append(f"{seconds:.0f}s long, not 90 to 155")
    strong = [(b, at, m) for b, at, m in leads if at in (0, 2) and b in chords]
    fits = [m % 12 in chords[b] for b, _, m in strong]
    if fits and sum(fits) / len(fits) < 0.65:
        problems.append(f"only {sum(fits) / len(fits):.0%} of strong beats fit the chord")
    for (was, at, a), (bar, beat, b) in zip(leads, leads[1:]):
        # After a breath the tune may start again anywhere
        rested = (bar - was) * 4 + beat - at >= 1.5
        if abs(a - b) > 12 and not rested:
            problems.append(f"bar {bar} beat {beat}: leaps {abs(a - b)} semitones")
    turns = song.turns
    if turns[:1] != ["straight"]:
        problems.append("does not open straight")
    for turn in VARIATIONS:
        if turn not in turns:
            problems.append(f"has no {turn}")
    for before, turn in zip(turns, turns[1:]):
        if before == turn:
            problems.append(f"plays {turn} twice running")
        if turn == "tiptoe" and before != "pratfall":
            problems.append(f"tiptoe comes after {before}, not a pratfall")
    low = [f"bar {b} beat {at}: {m}" for b, at, m in leads if m < 45]
    if low:
        problems.append(f"tune too low at {low[:3]}")
    return problems


def main():
    args = sys.argv[1:]
    if not args:
        sys.exit(__doc__)
    checking = args[0] == "--check"
    wanted = args[1:]
    everything = {name: importlib.import_module(name).songs() for name in SETS}
    known = set(SETS) | {song.name for songs in everything.values() for song in songs}
    unknown = [w for w in wanted if w not in known]
    if unknown:
        sys.exit(f"No such song or season: {', '.join(unknown)}")
    songs = [
        song
        for name, in_set in everything.items()
        for song in in_set
        if not wanted or name in wanted or song.name in wanted
    ]

    player = None if checking else band.Player(band.Recordings())
    failed = False
    orders = [tuple(song.turns) for in_set in everything.values() for song in in_set]
    if len(set(orders)) < len(orders):
        print("    ! two songs take their turns in the same order")
        failed = True
    for song in songs:
        problems = check(song)
        failed = failed or bool(problems)
        line = f"{song.name:10} {song.title:22} {60 / song.beat_s:.0f} bpm"
        if player:
            seconds, lufs, peak = band.record(song, player, args[0])
            line += f"  {seconds:.0f}s  {lufs} LUFS  peak {peak} dBTP"
        print(line, *[f"\n    ! {p}" for p in problems], flush=True)
    if failed and checking:
        sys.exit(1)


main()
