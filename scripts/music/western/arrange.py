"""Chords by name, and the Mayhem turns that every song is made of."""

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


def back(s, style, notes, **feet):
    """A bar of accompaniment."""
    if style == "boogie":
        s.boogie(notes[0])
    else:
        getattr(s, style)(notes, other(notes))
    s.feet(**feet)


# The Mayhem turns. A song opens straight, then goes through the four
# variations: see README.md for the rules, which record.py checks.


def straight(s, bars, style, **feet):
    """The tune as written, over the song's own groove."""
    for name, line in bars:
        back(s, style, chord(name), **feet)
        s.lick(line)
        s.next()


def alternating(s, bars, style):
    """Another groove, and the tune passed about: two bars to the guitar,
    then two to the bass."""
    for i, (name, line) in enumerate(bars):
        s.bass_rests = i % 4 >= 2
        back(s, style, chord(name), wood=True, jingle=True)
        if s.bass_rests:
            s.bass_lick(line)
        else:
            s.lick(line, doubled=True)
        s.bass_rests = False
        s.next()


# Ways down the stairs, as sixteenths from the top
FALLS = [
    [66 - i for i in range(16)],
    [m for step in (66, 64, 62, 60, 58, 56, 54, 52) for m in (step, step)],
    [m for step in (66, 63, 60, 57, 54) for m in (step, step - 1, step - 3)] + [50],
]


def pratfall(s, bars, fall):
    """Stop-time, strutting, until the band trips and the tune falls down
    the stairs. A thud, an awkward silence, and on as if nothing happened."""
    for i, (name, line) in enumerate(bars):
        notes = chord(name)
        left = len(bars) - i
        if left == 4:
            for k, midi in enumerate(FALLS[fall % len(FALLS)]):
                s.lead(k / 4, midi, 0.8, 0.25, 0.4 - k * 0.05)
            # The feet go too, faster and faster
            for beat, volume in ((0, 0.2), (1.5, 0.2), (2.5, 0.24), (3.25, 0.28)):
                s.hit(beat, "stomp", volume)
        elif left == 3:
            s.strum(0, notes, 0.75, 0.4, 0)
            s.low(0, notes[0], 0.7, 0.6)
            s.hit(0, "stomp", 0.45)
            s.hit(0, "clap", 0.2)
            s.hit(2.5, "woodblock", 0.14, -0.4)
            s.hit(3, "woodblock", 0.18, 0.4)
        else:
            if left > 4 and i % 2 == 0:
                s.stop(notes)
            else:
                s.boom_chick(notes, other(notes))
                s.feet(claps=left < 3)
            s.lick(line, doubled=left < 3)
        s.next()


def tiptoe(s, riff):
    """The band creeps off: four bars of low riff, answered by knocks and
    claps, then again with the bass creeping behind."""
    for i, line in enumerate(riff * 2):
        again = i >= 4
        s.lick(line, 0.95 if again else 0.8, pan=-0.05)
        if again:
            for step, held, midi, *_ in s.read(line):
                s._add(s.time(step / 2), "bass", midi - 12, 0.55, held / 2, 0)
        s.hit(0, "stomp", 0.24 if again else 0.16)
        if i % 2:
            s.hit(3, "clap", 0.26, 0.3)
            s.hit(3.5, "clap", 0.26, -0.3)
        else:
            s.hit(3, "woodblock", 0.16, 0.4)
        s.next()


def scramble(s, bars):
    """The chase: the tune in sixteenths over a running woodblock. The beat
    itself never speeds up."""
    for name, line in bars:
        notes = chord(name)
        s.boom_chick(notes, other(notes))
        s.feet(claps=True)
        for k in range(16):
            s.hit(k / 4, "woodblock", 0.06 if k % 4 == 0 else 0.03, -0.5)
        s.scramble(line, notes)
        s.next()


def mayhem(s, tune, bridge, riff, home, away, order, fall=0):
    """Plays a whole song but its ending.

    `home` and `away` are the grooves of the straight and alternating turns.
    `order` names the turns after the straight one: a(lternating),
    p(ratfall), t(iptoe) and x (scramble).
    """
    for name, _ in tune[:2]:
        back(s, home, chord(name))
        s.next()
    s.turns.append("straight")
    straight(s, tune, home)

    sections = [bridge, tune]  # taken in turn
    for letter in order:
        if letter == "t":
            s.turns.append("tiptoe")
            tiptoe(s, riff)
            continue
        bars = sections[0]
        sections.reverse()
        if letter == "a":
            s.turns.append("alternating")
            alternating(s, bars, away)
        elif letter == "p":
            s.turns.append("pratfall")
            pratfall(s, bars, fall)
            fall += 1
        elif letter == "x":
            s.turns.append("scramble")
            scramble(s, bars)
        else:
            raise ValueError(f"{s.name}: no turn called {letter}")


def ending(s, name):
    """Shave and a haircut, and the last strum on the two bits."""
    notes = chord(name)
    s.strum(0, notes, 0.8, 0.5, 0)
    s.low(0, notes[0], 0.62, 0.5)
    s.hit(0, "stomp", 0.4)
    s.hit(1, "woodblock", 0.14, -0.4)
    s.hit(1.5, "woodblock", 0.14, 0.4)
    s.finish(notes)
