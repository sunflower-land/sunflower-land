"""Winter's songs."""

from arrange import ending, play, section, sneak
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


def snow_on_the_barn():
    s = Song("winter_1", "Snow on the Barn", 120, seed=51)
    # Teeth chattering
    shiver = ["55 55 58 58 62 . - -", "63 63 62 62 58 . - -"]
    shiver += ["55 55 58 58 62 . - -", "60 60 57 57 54 . - -"]
    play(s, SNOW_ON_THE_BARN_A[:2], "gallop", tune=False, jingle=True)
    play(s, SNOW_ON_THE_BARN_A, "gallop", jingle=True)
    play(s, SNOW_ON_THE_BARN_B, "gallop", claps=True, jingle=True)
    sneak(s, shiver)
    play(s, SNOW_ON_THE_BARN_A, "roll", jingle=True, doubled=True)
    play(s, SNOW_ON_THE_BARN_B, "boom_chick", stops=True)
    sneak(s, shiver)
    play(s, SNOW_ON_THE_BARN_A, "gallop", claps=True, jingle=True, doubled=True)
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


def kale_stew():
    s = Song("winter_2", "Kale Stew", 119, swing=0.15, seed=52)
    play(s, KALE_STEW_A[:2], "boogie", tune=False, jingle=True)
    play(s, KALE_STEW_A, "boogie", jingle=True)
    play(s, KALE_STEW_B, "boogie", claps=True)
    play(s, KALE_STEW_A, "roll", wood=True, doubled=True)
    play(s, KALE_STEW_B, "boogie", stops=True, claps=True)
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


def goblin_brunch():
    s = Song("winter_3", "Goblin Brunch", 123, seed=53)
    play(s, GOBLIN_BRUNCH_A[:2], "boom_chick", tune=False, jingle=True)
    play(s, GOBLIN_BRUNCH_A, "boom_chick", jingle=True)
    play(s, GOBLIN_BRUNCH_B, "boom_chick", claps=True, jingle=True)
    play(s, GOBLIN_BRUNCH_A, "boom_chick", stops=True)
    play(s, GOBLIN_BRUNCH_B, "roll", wood=True, doubled=True)
    play(s, GOBLIN_BRUNCH_A, "boom_chick", claps=True, jingle=True)
    play(s, GOBLIN_BRUNCH_B, "boom_chick", claps=True, wood=True)
    play(s, GOBLIN_BRUNCH_A, "boom_chick", claps=True, jingle=True, doubled=True)
    ending(s, "E")
    return s


def songs():
    return [snow_on_the_barn(), kale_stew(), goblin_brunch()]
