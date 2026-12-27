"""The songs of the plaza and the rest of the world."""

from band import Song

G = [43, 55, 59, 62, 67]
C = [48, 55, 60, 64, 67]
D = [50, 57, 62, 66]
A7 = [45, 55, 61, 64]
AM = [45, 57, 60, 64]
F = [53, 57, 60, 65]
E7 = [52, 56, 62, 64]
E = [52, 56, 59, 64]
A = [45, 57, 61, 64]
# The bass's other note, by the chord's first
OTHER = {43: 50, 48: 43, 50: 45, 45: 52, 53: 48, 52: 47}


def bumpkin_plaza():
    s = Song("village_1", "Bumpkin Plaza", 124, seed=11)
    tune = [
        (G, "67 69 ^71! . 74 71 69 67"),
        (G, "^71 . 74 . 76! 74 71 ."),
        (C, "76 . 76 74 72 . 69 ."),
        (G, "71 69 67 . 62 64 67 ."),
        (G, "67 69 ^71! . 74 71 69 67"),
        (G, "^71 . 74 . 76! . 74 ."),
        (D, "74 72 69 66 69 . 66 ."),
        (G, "67! . 67 . 67! . - -"),
    ]
    bridge = [
        (C, "76! 76 . 72 76 . 72 ."),
        (C, "76 74 72 . 69 . 67 ."),
        (G, "74! 74 . 71 74 . 71 ."),
        (G, "74 71 69 . 67 . - -"),
        (A7, "73! 73 . 69 73 . 69 ."),
        (A7, "76 74 73 . 69 . 64 ."),
        (D, "66 69 74! . 69 . 66 ."),
        (D, "62 64 66 67 69 71 72 73"),
    ]

    def play(section, claps=False, wood=False, stops=False, doubled=False):
        for i, (chord, line) in enumerate(section):
            if stops and i % 2 == 0:
                s.stop(chord)
            else:
                s.boom_chick(chord, OTHER[chord[0]])
                s.feet(claps, wood)
            s.lick(line, doubled=doubled)
            s.next()

    for _ in range(2):
        s.boom_chick(G, 50)
        s.feet()
        s.next()
    play(tune)
    play(tune, claps=True)
    play(bridge, wood=True)
    play(tune, wood=True, doubled=True)
    play(bridge, stops=True)
    play(tune, claps=True, wood=True)
    play(bridge, claps=True, wood=True)
    play(tune, claps=True, wood=True, doubled=True)
    for line in ("74 72 69 66 69 . 66 .", "67 69 71 72 74 71 69 66"):
        s.boom_chick(D, 45)
        s.feet(True, True)
        s.lick(line)
        s.next()
    s.strum(0, G, 0.8, 0.6, 0)
    s.hit(0, "stomp", 0.4)
    s.finish([43, 55, 59, 62, 67, 71])
    return s


def bettys_market():
    s = Song("village_2", "Betty's Market", 122, seed=12)
    tune = [
        (AM, "69! . . 72 . 71 69 ."),
        (AM, "64 . . . - - 67 68"),
        (G, "67! . . 71 . 69 67 ."),
        (G, "62 . . . - 64 66 67"),
        (F, "69! . . 72 . 74 72 ."),
        (C, "76! . . . 72 . 67 ."),
        (E7, "71 . 68 . 71 . 74 ."),
    ]

    def showdown(claps=False, doubled=False):
        for chord, line in tune:
            s.gallop(chord, OTHER[chord[0]])
            s.lick(line, 0.9, doubled)
            s.feet(claps)
            s.next()
        # It loses its nerve: silence, and three knocks
        s.strum(0, AM, 0.7, 0.5, 0)
        s.lick("^69! . - - - - - -")
        for beat, volume, pan in ((2, 0.16, -0.4), (2.5, 0.12, -0.4), (3, 0.18, 0.4)):
            s.hit(beat, "woodblock", volume, pan)
        s.next()

    def sneak():
        low, high = "45 48 50 51! 52 . - -", "57 60 62 63! 64 . - -"
        for i, line in enumerate((low, low, high, high, "50 53 55 56! 57 . - -", low)):
            s.lick(line, 0.9, pan=-0.05)
            s.hit(0, "stomp", 0.2)
            if i % 2:
                s.hit(3, "clap", 0.26, 0.3)
                s.hit(3.5, "clap", 0.26, -0.3)
            else:
                s.hit(3, "woodblock", 0.16, 0.4)
            s.next()
        s.strum(0, E, 0.7, 0.5, 0)
        s.hit(0, "stomp", 0.34)
        s.lick("- - 52 53 54 55 56 .")
        s.next()
        s.feet()
        s.lick("71 70 69 68 67 66 65 64", 0.9)
        s.next()

    for _ in range(2):
        s.gallop(AM, 52)
        s.hit(0, "stomp", 0.3)
        s.next()
    showdown()
    sneak()
    showdown(claps=True)
    sneak()
    showdown(doubled=True)
    showdown(claps=True)
    s.lick("45 48 50 51! 52 . - -", 0.95, pan=0)
    s.next()
    s.hit(0, "woodblock", 0.14, -0.4)
    s.hit(1, "woodblock", 0.14, 0.4)
    s.finish([45, 52, 57, 60, 64, 69])
    return s


def goblins_and_bumpkins():
    s = Song("village_3", "Goblins and Bumpkins", 120, swing=0.15, seed=13)
    roots = [45, 45, 45, 45, 50, 50, 45, 45, 52, 50, 45, 52]
    first = [
        "- - 69 72 ^73! . 69 .",
        "76! . 74 . 72 69 . .",
        "- - 69 72 ^73! . 69 .",
        "67 . 69 . . . - -",
        "- - 72 74 ^76! . 72 .",
        "74 . 72 . 69 . 66 .",
        "- - 69 72 ^73! . 69 .",
        "76 74 72 . 69 . . .",
        "71! . 71 74 76 . 71 .",
        "^69! . 69 72 74 . 69 .",
        "72 ^73 69 . 67 . 69 .",
        "- - 64 67 68 . 71 .",
    ]
    second = [
        "76! 76 . 76 74 . 73 .",
        "69 . - - 76 . 73 .",
        "76! 76 . 76 74 . 73 .",
        "69 . - - 67 69 72 .",
        "74! 74 . 74 72 . 69 .",
        "66 . - - 69 72 74 .",
        "76! 76 . 76 74 . 73 .",
        "69 72 ^73 . 69 . - -",
        "76! 74 71 . 68 . 64 .",
        "74! 72 69 . 66 . 62 .",
        "^73 . 69 . 67 69 72 .",
        "^73! . 69 . 64 . 68 .",
    ]

    def chorus(lines, claps=True, doubled=False, stops=False):
        for i, (root, line) in enumerate(zip(roots, lines)):
            if stops and i < 4:
                s.stop(A, claps=(3,))
            else:
                s.boogie(root)
                s.feet(claps)
            s.lick(line, 0.9, doubled)
            s.next()

    for _ in range(2):
        s.boogie(45)
        s.feet()
        s.next()
    chorus(first, claps=False)
    chorus(second)
    chorus(first, doubled=True)
    chorus(second, stops=True)
    s.feet()
    s.lick("76 75 74 73 72 71 70 69", 0.9)
    s.next()
    s.strum(0, [52, 56, 62, 64, 68], 0.7, 0.7, 0)
    s.hit(0, "stomp", 0.36)
    s.finish([45, 52, 57, 61, 64, 69])
    return s


def songs():
    return [bumpkin_plaza(), bettys_market(), goblins_and_bumpkins()]
