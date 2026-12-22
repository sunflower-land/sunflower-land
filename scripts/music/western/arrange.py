"""Chords by name, and the shapes most of the season songs share."""

TONES = {"": (0, 4, 7), "m": (0, 3, 7), "7": (0, 4, 7, 10)}
ROOTS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def chord(name):
    """`G`, `Bbm` or `F#7`: a low root, then the chord from G3 to F#4."""
    root, rest = ROOTS[name[0]], name[1:]
    if rest[:1] in ("#", "b"):
        root += 1 if rest[0] == "#" else -1
        rest = rest[1:]
    tones = {(root + t) % 12 for t in TONES[rest]}
    low = next(m for m in range(43, 55) if m % 12 == root % 12)
    return [low] + [m for m in range(55, 67) if m % 12 in tones]


def other(notes):
    """The bass's second note: the fifth, above or below."""
    return notes[0] + 7 if notes[0] <= 45 else notes[0] - 5


def section(text):
    """Lines of `Chord | eight steps`."""
    lines = [line.split("|") for line in text.strip().splitlines()]
    return [(name.strip(), steps.strip()) for name, steps in lines]


def play(s, bars, style, doubled=False, stops=False, tune=True, **feet):
    """Plays a section. `stops` breaks into stop-time every other bar."""
    for i, (name, line) in enumerate(bars):
        notes = chord(name)
        if stops and i % 2 == 0:
            s.stop(notes)
        elif style == "boogie":
            s.boogie(notes[0])
            s.feet(**feet)
        else:
            getattr(s, style)(notes, other(notes))
            s.feet(**feet)
        if tune:
            s.lick(line, doubled=doubled)
        s.next()


def sneak(s, lines):
    """The band drops out: a low riff, answered by knocks, then claps."""
    for i, line in enumerate(lines):
        s.lick(line, 0.9, pan=-0.05)
        s.hit(0, "stomp", 0.22)
        if i % 2:
            s.hit(3, "clap", 0.26, 0.3)
            s.hit(3.5, "clap", 0.26, -0.3)
        else:
            s.hit(3, "woodblock", 0.16, 0.4)
        s.next()


def ending(s, name):
    """Shave and a haircut, and the last strum on the two bits."""
    notes = chord(name)
    s.strum(0, notes, 0.8, 0.5, 0)
    s.low(0, notes[0], 0.62, 0.5)
    s.hit(0, "stomp", 0.4)
    s.hit(1, "woodblock", 0.14, -0.4)
    s.hit(1.5, "woodblock", 0.14, 0.4)
    s.finish(notes)
