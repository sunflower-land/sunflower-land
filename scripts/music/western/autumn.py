"""Autumn's songs."""

from arrange import ending, mayhem, section
from band import Song

PUMPKIN_SOUP_A = section("""
    C | 60! 62 64 . 60 . 55 .
    F | 57 . 60 . 65 . 60 .
    C | 64 . 60 62 64 . - -
    G | 62 . 59 . 55 . - -
    C | 60! 62 64 . 60 . 55 .
    F | 65 . 60 . 57 . 60 .
    G | 59 . 62 . 55 57 59 .
    C | 60! . 60 . 60! . - -
""")
PUMPKIN_SOUP_B = section("""
    F | 65! . 65 64 60 . 57 .
    C | 64 . 60 . 55 . - -
    F | 65! . 65 64 60 . 57 .
    G | 62 . 59 . 55 . - -
    Am | 64! . 64 62 60 . 57 .
    Em | 59 . 55 . 52 . 55 .
    D7 | 54 . 57 . 60 . 62 .
    G7 | 65! 64 62 . 59 . 55 .
""")
# Stealing a taste from the pot
PUMPKIN_SOUP_RIFF = [
    "48 . 52 . 55 56 57! -",
    "48 . 52 . 55 54 53! -",
    "53 . 57 . 60 61 62! -",
    "50 . 53 . 55 . - -",
]


def pumpkin_soup():
    s = Song("autumn_1", "Pumpkin Soup", 124, seed=41)
    mayhem(
        s,
        PUMPKIN_SOUP_A,
        PUMPKIN_SOUP_B,
        PUMPKIN_SOUP_RIFF,
        home="boom_chick",
        away="roll",
        order="xaptapx",
        fall=0,
    )
    ending(s, "C")
    return s


SCARECROW_ON_WATCH_A = section("""
    Dm | 62! . . 57 53 . 55 57
    Dm | 62 . 65 . 62 . - -
    Bb | 58 . 62 . 65! . 62 .
    F | 60 . 57 . 53 . - -
    Gm | 58 . 55 . 62 . 58 .
    Dm | 57 . 53 . 50 . - -
    A7 | 61 . 57 . 64 . 61 .
    Dm | 62! . 62 . - - - -
""")
SCARECROW_ON_WATCH_B = section("""
    F | 57 . 60 . 65! . 60 .
    C | 64 . 60 . 55 . - -
    Gm | 58 . 62 . 55 . 58 .
    Dm | 57 . 62 . 53 . - -
    Bb | 58 . 62 . 65 . 62 .
    F | 60 . 57 . 53 . 57 .
    A7 | 57 . 61 . 64! . 61 .
    A7 | 55 . 57 . 52 . - -
""")
# Caw, caw
SCARECROW_ON_WATCH_RIFF = [
    "50 53 55 56! 57 . - -",
    "65! 64 . . 65! 64 . .",
    "50 53 55 56! 57 . - -",
    "62 61 60 59 58 57 - -",
]


def scarecrow_on_watch():
    s = Song("autumn_2", "Scarecrow on Watch", 119, seed=42)
    mayhem(
        s,
        SCARECROW_ON_WATCH_A,
        SCARECROW_ON_WATCH_B,
        SCARECROW_ON_WATCH_RIFF,
        home="gallop",
        away="boom_chick",
        order="aptaxpx",
        fall=1,
    )
    ending(s, "Dm")
    return s


POTATO_PATCH_A = section("""
    G | 55 . 59 . 62 . 59 .
    C | 64! . 62 60 55 . - -
    G | 59 . 55 . 62 . 59 .
    D | 57 . 54 . 50 . - -
    G | 55 . 59 . 62 . 59 .
    C | 64! . 62 . 60 . 57 .
    D7 | 57 . 60 . 62 . 54 .
    G | 55! . . . - - - -
""")
POTATO_PATCH_B = section("""
    Em | 64 . 59 . 55 . 59 .
    Em | 64 . 62 . 59 . - -
    C | 60 . 64 . 60 . 55 .
    C | 55 . 57 . 60 . - -
    G | 59 . 62 . 55 . 59 .
    D | 62 . 57 . 54 . - -
    A7 | 61 . 57 . 64! . 61 .
    D | 62 . 66 . 62 60 57 54
""")
# Dig, dig, what is that
POTATO_PATCH_RIFF = [
    "50 50 . 53 54 . - -",
    "50 50 . 53 55 . - -",
    "57 57 . 56 55 . - -",
    "50 52 53 54 55 . - -",
]


def potato_patch():
    s = Song("autumn_3", "Potato Patch", 120, swing=0.12, seed=43)
    mayhem(
        s,
        POTATO_PATCH_A,
        POTATO_PATCH_B,
        POTATO_PATCH_RIFF,
        home="roll",
        away="boom_chick",
        order="axaptax",
        fall=2,
    )
    ending(s, "G")
    return s


def songs():
    return [pumpkin_soup(), scarecrow_on_watch(), potato_patch()]
