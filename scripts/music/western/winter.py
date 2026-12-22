"""Winter's songs."""

from arrange import ending, mayhem, section
from band import Song

SNOW_ON_THE_BARN_A = section("""
    Gm | 55! . . 58 62 . 60 58
    Gm | 55 . 50 . 55 . - -
    F | 57 . 60 . 65! . 60 .
    Eb | 58 . 63 . 55 . - -
    Cm | 60 . 63 . 55 . 60 .
    Gm | 62 . 58 . 55 . - -
    D7 | 54 . 57 . 62 . 60 .
    Gm | 55! . 55 . - - - -
""")
SNOW_ON_THE_BARN_B = section("""
    Bb | 62! . 65 . 58 . 62 .
    F | 60 . 57 . 53 . - -
    Gm | 58 . 62 . 55 . 58 .
    D | 57 . 62 . 54 . - -
    Eb | 55 . 58 . 63! . 58 .
    Bb | 62 . 58 . 53 . - -
    Cm | 60 . 63 . 60 . 55 .
    D7 | 54 . 57 60 62 . - -
""")
# Teeth chattering
SNOW_ON_THE_BARN_RIFF = [
    "55 55 58 58 62 . - -",
    "63 63 62 62 58 . - -",
    "55 55 58 58 62 . - -",
    "60 60 57 57 54 . - -",
]


def snow_on_the_barn():
    s = Song("winter_1", "Snow on the Barn", 120, seed=51)
    mayhem(
        s,
        SNOW_ON_THE_BARN_A,
        SNOW_ON_THE_BARN_B,
        SNOW_ON_THE_BARN_RIFF,
        home="gallop",
        away="roll",
        order="ptxaxpx",
        fall=0,
    )
    ending(s, "Gm")
    return s


KALE_STEW_A = section("""
    D7 | 62! . 60 . 57 . 54 .
    D7 | 50 . 53 54 57 . - -
    D7 | 62! . 60 . 57 . 54 .
    D7 | 60 . 57 . 54 . 50 .
    G7 | 59! . 62 . 59 . 55 .
    G7 | 53 . 55 . 59 . - -
    D7 | 57 . 53 54 57 . 60 .
    D7 | 62 . - - 50 . - -
    A7 | 61! . 64 . 57 . 61 .
    G7 | 62 . 59 . 55 . 53 .
    D7 | 54 . 57 . 50 . 54 .
    A7 | 57 . 61 . 64 . - -
""")
KALE_STEW_B = section("""
    D7 | 57 57 . 54 57 . 60 .
    D7 | 62 . - - 57 57 60 .
    D7 | 57 57 . 54 57 . 60 .
    D7 | 66! . 62 . 60 . 57 .
    G7 | 62! 62 . 59 62 . 59 .
    G7 | 65 . 62 . 59 . - -
    D7 | 57 57 . 54 57 . 60 .
    D7 | 62 60 57 . 54 . - -
    A7 | 64! 64 . 61 57 . 61 .
    G7 | 62 62 . 59 55 . 59 .
    D7 | ^66! . 62 . 57 . 54 .
    A7 | 52 . 55 . 57 . 61 .
""")
# Nobody wants the last spoonful
KALE_STEW_RIFF = [
    "50 53 54 57! 59 . - -",
    "50 53 54 57! 60 . - -",
    "62 60 59 57 54 . - -",
    "52 53 54 55 57 . - -",
]


def kale_stew():
    s = Song("winter_2", "Kale Stew", 119, swing=0.15, seed=52)
    mayhem(
        s,
        KALE_STEW_A,
        KALE_STEW_B,
        KALE_STEW_RIFF,
        home="boogie",
        away="boom_chick",
        order="axptx",
        fall=1,
    )
    ending(s, "D")
    return s


GOBLIN_BRUNCH_A = section("""
    E | 64! . 59 . 56 . 59 .
    E | 64 64 . 61 59 . - -
    A | 61 . 64 . 57 . 61 .
    E | 59 . 56 . 52 . - -
    E | 64! . 59 . 56 . 59 .
    C#m | 61 . 64 . 61 . 56 .
    B7 | 59 . 57 . 54 . 51 .
    E | 52! . 52 . 52! . - -
""")
GOBLIN_BRUNCH_B = section("""
    A | 57 59 61 . 64! . 61 .
    E | 59 . 56 . 59 . - -
    A | 57 59 61 . 64! . 61 .
    B7 | 63 . 59 . 54 . - -
    C#m | 64! . 61 . 56 . 61 .
    A | 61 . 57 . 64 . 61 .
    F#7 | 58 . 61 . 64 . 61 .
    B7 | 63 . 66 . 63 59 57 54
""")
# Goblins, on their way to the table
GOBLIN_BRUNCH_RIFF = [
    "52 55 56 59! 61 . - -",
    "52 55 56 59! 62 . - -",
    "64 62 61 59 56 . - -",
    "47 49 50 51 52 . - -",
]


def goblin_brunch():
    s = Song("winter_3", "Goblin Brunch", 123, seed=53)
    mayhem(
        s,
        GOBLIN_BRUNCH_A,
        GOBLIN_BRUNCH_B,
        GOBLIN_BRUNCH_RIFF,
        home="boom_chick",
        away="roll",
        order="xptapax",
        fall=2,
    )
    ending(s, "E")
    return s


def songs():
    return [snow_on_the_barn(), kale_stew(), goblin_brunch()]
