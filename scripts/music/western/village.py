"""The songs of the plaza and the rest of the world."""

from arrange import ending, mayhem, section
from band import Song

BUMPKIN_PLAZA_A = section("""
    G | 55 57 ^59! . 62 59 57 55
    G | ^59 . 62 . 64! 62 59 .
    C | 64 . 64 62 60 . 57 .
    G | 59 57 55 . 50 52 55 .
    G | 55 57 ^59! . 62 59 57 55
    G | ^59 . 62 . 64! . 62 .
    D | 62 60 57 54 57 . 54 .
    G | 55! . 55 . 55! . - -
""")
BUMPKIN_PLAZA_B = section("""
    C | 64! 64 . 60 64 . 60 .
    C | 64 62 60 . 57 . 55 .
    G | 62! 62 . 59 62 . 59 .
    G | 62 59 57 . 55 . - -
    A7 | 61! 61 . 57 61 . 57 .
    A7 | 64 62 61 . 57 . 52 .
    D | 54 57 62! . 57 . 54 .
    D | 50 52 54 55 57 59 60 61
""")
# Sneaking to the front of the queue
BUMPKIN_PLAZA_RIFF = [
    "55 . 57 58 59 . - -",
    "62 . 61 60 59 . - -",
    "55 . 57 58 59 . - -",
    "50 52 53 54 55 . - -",
]


def bumpkin_plaza():
    s = Song("village_1", "Bumpkin Plaza", 124, seed=11)
    mayhem(
        s,
        BUMPKIN_PLAZA_A,
        BUMPKIN_PLAZA_B,
        BUMPKIN_PLAZA_RIFF,
        home="boom_chick",
        away="roll",
        order="xaxptax",
        fall=0,
    )
    ending(s, "G")
    return s


BETTYS_MARKET_A = section("""
    Am | 57! . . 60 . 59 57 .
    Am | 52 . . . - - 55 56
    G | 55! . . 59 . 57 55 .
    G | 50 . . . - 52 54 55
    F | 57! . . 60 . 62 60 .
    C | 64! . . . 60 . 55 .
    E7 | 59 . 56 . 59 . 62 .
    Am | 57! . 57 . - - - -
""")
BETTYS_MARKET_B = section("""
    C | 60! . 64 . 55 . 60 .
    G | 62 . 59 . 55 . - -
    F | 57 . 60 . 65! . 60 .
    C | 64 . 60 . 55 . - -
    Dm | 57 . 62 . 65 . 62 .
    Am | 64 . 60 . 57 . - -
    E7 | 56 . 59 . 62 . 64 .
    E7 | 59 . 56 . 52 . - -
""")
# A chicken, crossing a showdown
BETTYS_MARKET_RIFF = [
    "45 48 50 51! 52 . - -",
    "45 48 50 51! 52 . - -",
    "57 60 62 63! 64 . - -",
    "50 53 55 56! 57 . - -",
]


def bettys_market():
    s = Song("village_2", "Betty's Market", 122, seed=12)
    mayhem(
        s,
        BETTYS_MARKET_A,
        BETTYS_MARKET_B,
        BETTYS_MARKET_RIFF,
        home="gallop",
        away="boom_chick",
        order="ptaptax",
        fall=1,
    )
    ending(s, "Am")
    return s


GOBLINS_AND_BUMPKINS_A = section("""
    A7 | - - 57 60 ^61! . 57 .
    A7 | 64! . 62 . 60 57 . .
    A7 | - - 57 60 ^61! . 57 .
    A7 | 55 . 57 . . . - -
    D7 | - - 60 62 ^64! . 60 .
    D7 | 62 . 60 . 57 . 54 .
    A7 | - - 57 60 ^61! . 57 .
    A7 | 64 62 60 . 57 . . .
    E7 | 59! . 59 62 64 . 59 .
    D7 | ^57! . 57 60 62 . 57 .
    A7 | 60 ^61 57 . 55 . 57 .
    E7 | - - 52 55 56 . 59 .
""")
GOBLINS_AND_BUMPKINS_B = section("""
    A7 | 64! 64 . 64 62 . 61 .
    A7 | 57 . - - 64 . 61 .
    A7 | 64! 64 . 64 62 . 61 .
    A7 | 57 . - - 55 57 60 .
    D7 | 62! 62 . 62 60 . 57 .
    D7 | 54 . - - 57 60 62 .
    A7 | 64! 64 . 64 62 . 61 .
    A7 | 57 60 ^61 . 57 . - -
    E7 | 64! 62 59 . 56 . 52 .
    D7 | 62! 60 57 . 54 . 50 .
    A7 | ^61 . 57 . 55 57 60 .
    E7 | ^61! . 57 . 52 . 56 .
""")
# Goblins and Bumpkins circling each other
GOBLINS_AND_BUMPKINS_RIFF = [
    "57 . 56 . 57 . - -",
    "60 . 61 . 57 . - -",
    "57 . 56 . 57 . - -",
    "52 53 54 55 56 . - -",
]


def goblins_and_bumpkins():
    s = Song("village_3", "Goblins and Bumpkins", 120, swing=0.15, seed=13)
    mayhem(
        s,
        GOBLINS_AND_BUMPKINS_A,
        GOBLINS_AND_BUMPKINS_B,
        GOBLINS_AND_BUMPKINS_RIFF,
        home="boogie",
        away="boom_chick",
        order="xaptx",
        fall=2,
    )
    ending(s, "A")
    return s


def songs():
    return [bumpkin_plaza(), bettys_market(), goblins_and_bumpkins()]
