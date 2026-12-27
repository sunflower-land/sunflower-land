"""Autumn's songs."""

from arrange import ending, play, section, sneak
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


def pumpkin_soup():
    s = Song("autumn_1", "Pumpkin Soup", 124, seed=41)
    play(s, PUMPKIN_SOUP_A[:2], "boom_chick", tune=False)
    play(s, PUMPKIN_SOUP_A, "boom_chick", wood=True)
    play(s, PUMPKIN_SOUP_A, "boom_chick", claps=True)
    play(s, PUMPKIN_SOUP_B, "boom_chick", wood=True)
    play(s, PUMPKIN_SOUP_A, "boom_chick", stops=True, claps=True)
    play(s, PUMPKIN_SOUP_B, "roll", doubled=True)
    play(s, PUMPKIN_SOUP_B, "boom_chick", claps=True, jingle=True)
    play(s, PUMPKIN_SOUP_A, "boom_chick", claps=True, wood=True, doubled=True)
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


def scarecrow_on_watch():
    s = Song("autumn_2", "Scarecrow on Watch", 119, seed=42)
    # Caw, caw
    caws = ["50 53 55 56! 57 . - -", "65! 64 . . 65! 64 . ."]
    caws += ["50 53 55 56! 57 . - -", "62 61 60 59 58 57 - -"]
    play(s, SCARECROW_ON_WATCH_A[:2], "gallop", tune=False)
    play(s, SCARECROW_ON_WATCH_A, "gallop")
    sneak(s, caws)
    play(s, SCARECROW_ON_WATCH_B, "gallop", claps=True)
    play(s, SCARECROW_ON_WATCH_A, "gallop", wood=True, doubled=True)
    sneak(s, caws)
    play(s, SCARECROW_ON_WATCH_B, "boom_chick", stops=True)
    play(s, SCARECROW_ON_WATCH_A, "gallop", claps=True, doubled=True)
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


def potato_patch():
    s = Song("autumn_3", "Potato Patch", 120, swing=0.12, seed=43)
    play(s, POTATO_PATCH_A[:2], "roll", tune=False, wood=True)
    play(s, POTATO_PATCH_A, "roll", wood=True)
    play(s, POTATO_PATCH_B, "roll", claps=True)
    play(s, POTATO_PATCH_A, "boom_chick", wood=True)
    play(s, POTATO_PATCH_B, "boom_chick", stops=True)
    play(s, POTATO_PATCH_A, "roll", doubled=True, jingle=True)
    play(s, POTATO_PATCH_A, "boom_chick", claps=True, wood=True, doubled=True)
    ending(s, "G")
    return s


def songs():
    return [pumpkin_soup(), scarecrow_on_watch(), potato_patch()]
