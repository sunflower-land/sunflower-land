"""Spring's songs."""

from arrange import ending, mayhem, section
from band import Song

SUNFLOWER_SEEDS_A = section("""
    G | 59 . 62 59 55 . 57 .
    G | 59 62 64! . 62 . 59 .
    C | 64 . 64 62 60 . 57 .
    G | 59 57 55 . 50 . 55 .
    G | 59 . 62 59 55 . 57 .
    Em | 59 . 62 . 64! 62 59 .
    D | 57 . 54 57 62 . 60 57
    G | 55! . 55 . 55! . - -
""")
SUNFLOWER_SEEDS_B = section("""
    C | 60! . 64 . 60 62 64 .
    G | 62 . 59 . 55 . - -
    C | 60! . 64 . 64 . 62 .
    D | 62 . 57 . 54 . - -
    Em | 55 . 59 . 64! . 62 59
    C | 60 . 64 . 60 . 57 .
    D | 57 59 60 . 62 . 66 .
    D | 66! 64 62 . 57 . 54 .
""")
# Rummaging in the seed bag
SUNFLOWER_SEEDS_RIFF = [
    "55 58 59 62! 59 . - -",
    "55 58 59 62! 64 . - -",
    "50 53 54 57! 55 . - -",
    "62 61 60 59 58 . - -",
]


def sunflower_seeds():
    s = Song("spring_1", "Sunflower Seeds", 122, seed=21)
    mayhem(
        s,
        SUNFLOWER_SEEDS_A,
        SUNFLOWER_SEEDS_B,
        SUNFLOWER_SEEDS_RIFF,
        home="boom_chick",
        away="roll",
        order="aptxapx",
        fall=0,
    )
    ending(s, "G")
    return s


HEN_HOUSE_MORNING_A = section("""
    D | 62! . 57 62 66 . 64 62
    D | 57 . 54 . 57 . - -
    G | 59 . 62 59 55 . 57 59
    A | 61 . 57 . 64 . - -
    D | 62! . 57 62 66 . 64 62
    Bm | 59 . 62 . 66! . 62 .
    A | 64 . 61 64 57 . 59 61
    D | 62! . 62 . - - - -
""")
HEN_HOUSE_MORNING_B = section("""
    G | 59 59 62 . 59 57 55 .
    D | 54 . 57 . 62 . - -
    G | 59 59 62 . 55 57 59 .
    A | 61 . 64 . 57 . - -
    G | 62 . 59 . 55 . 59 .
    D | 57 . 62 . 66! . 62 .
    E7 | 64 . 62 . 59 . 56 .
    A | 57 59 61 . 64 . - -
""")
# Peck, peck, look around
HEN_HOUSE_MORNING_RIFF = [
    "50 . 50 . 57 57 - -",
    "50 . 50 . 54 54 - -",
    "50 . 53 54 57 57 - -",
    "61 60 59 58 57 . - -",
]


def hen_house_morning():
    s = Song("spring_2", "Hen House Morning", 125, seed=22)
    mayhem(
        s,
        HEN_HOUSE_MORNING_A,
        HEN_HOUSE_MORNING_B,
        HEN_HOUSE_MORNING_RIFF,
        home="gallop",
        away="boom_chick",
        order="xptaxax",
        fall=1,
    )
    ending(s, "D")
    return s


PETAL_PARADISE_A = section("""
    C | 64 . 60 . 55 57 60 .
    C | 60 62 64 . 60 . 55 .
    F | 57 . 60 . 65! . 64 62
    C | 64 . 60 . 55 . - -
    C | 64 . 60 . 55 57 60 .
    Am | 64 . 60 . 57 . 60 .
    G | 62 . 59 62 55 . 57 59
    C | 60! . 60 . 60 . - -
""")
PETAL_PARADISE_B = section("""
    Am | 57! . 60 . 64 . 62 60
    Am | 57 . 60 . 57 . - -
    F | 57! . 60 . 65 . 64 62
    F | 60 . 57 . 53 . - -
    C | 55 . 60 . 64! . 60 .
    G | 62 . 59 . 55 . - -
    D7 | 54 57 60 . 62 . 60 57
    G | 59 . 62 . 55 57 59 62
""")
# Past a sleeping bee
PETAL_PARADISE_RIFF = [
    "52 53 54 55! 57 . - -",
    "52 53 54 55! 58 . - -",
    "60 58 57 55 52 . - -",
    "50 52 53 54 55 . - -",
]


def petal_paradise():
    s = Song("spring_3", "Petal Paradise", 120, swing=0.12, seed=23)
    mayhem(
        s,
        PETAL_PARADISE_A,
        PETAL_PARADISE_B,
        PETAL_PARADISE_RIFF,
        home="roll",
        away="boom_chick",
        order="ptaxpax",
        fall=2,
    )
    ending(s, "C")
    return s


def songs():
    return [sunflower_seeds(), hen_house_morning(), petal_paradise()]
