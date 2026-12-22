"""Spring's songs."""

from arrange import ending, play, section, sneak
from band import Song

MUD_BOOTS_A = section("""
    G | 59 . 62 59 55 . 57 .
    G | 59 62 64! . 62 . 59 .
    C | 64 . 64 62 60 . 57 .
    G | 59 57 55 . 50 . 55 .
    G | 59 . 62 59 55 . 57 .
    Em | 59 . 62 . 64! 62 59 .
    D | 57 . 54 57 62 . 60 57
    G | 55! . 55 . 55! . - -
""")
MUD_BOOTS_B = section("""
    C | 60! . 64 . 60 62 64 .
    G | 62 . 59 . 55 . - -
    C | 60! . 64 . 64 . 62 .
    D | 62 . 57 . 54 . - -
    Em | 55 . 59 . 64! . 62 59
    C | 60 . 64 . 60 . 57 .
    D | 57 59 60 . 62 . 66 .
    D | 66! 64 62 . 57 . 54 .
""")


def mud_boots():
    s = Song("spring_1", "Mud Boots", 122, seed=21)
    play(s, MUD_BOOTS_A[:2], "boom_chick", tune=False)
    play(s, MUD_BOOTS_A, "boom_chick")
    play(s, MUD_BOOTS_B, "boom_chick", wood=True)
    play(s, MUD_BOOTS_A, "boom_chick", claps=True)
    play(s, MUD_BOOTS_B, "boom_chick", stops=True)
    play(s, MUD_BOOTS_A, "roll", doubled=True)
    play(s, MUD_BOOTS_B, "boom_chick", claps=True, wood=True)
    play(s, MUD_BOOTS_A, "boom_chick", claps=True, wood=True, doubled=True)
    ending(s, "G")
    return s


HEN_ON_THE_RUN_A = section("""
    D | 62! . 57 62 66 . 64 62
    D | 57 . 54 . 57 . - -
    G | 59 . 62 59 55 . 57 59
    A | 61 . 57 . 64 . - -
    D | 62! . 57 62 66 . 64 62
    Bm | 59 . 62 . 66! . 62 .
    A | 64 . 61 64 57 . 59 61
    D | 62! . 62 . - - - -
""")
HEN_ON_THE_RUN_B = section("""
    G | 59 59 62 . 59 57 55 .
    D | 54 . 57 . 62 . - -
    G | 59 59 62 . 55 57 59 .
    A | 61 . 64 . 57 . - -
    G | 62 . 59 . 55 . 59 .
    D | 57 . 62 . 66! . 62 .
    E7 | 64 . 62 . 59 . 56 .
    A | 57 59 61 . 64 . - -
""")


def hen_on_the_run():
    s = Song("spring_2", "Hen on the Run", 125, seed=22)
    # Peck, peck, look around
    pecks = ["50 . 50 . 57 57 - -", "50 . 50 . 54 54 - -"]
    pecks += ["50 . 53 54 57 57 - -", "61 60 59 58 57 . - -"]
    play(s, HEN_ON_THE_RUN_A[:2], "gallop", tune=False)
    play(s, HEN_ON_THE_RUN_A, "gallop")
    play(s, HEN_ON_THE_RUN_B, "boom_chick", wood=True)
    sneak(s, pecks)
    play(s, HEN_ON_THE_RUN_A, "gallop", claps=True)
    play(s, HEN_ON_THE_RUN_B, "boom_chick", stops=True)
    sneak(s, pecks)
    play(s, HEN_ON_THE_RUN_B, "boom_chick", claps=True, wood=True)
    play(s, HEN_ON_THE_RUN_A, "gallop", claps=True, doubled=True)
    ending(s, "D")
    return s


PUDDLE_JUMPER_A = section("""
    C | 64 . 60 . 55 57 60 .
    C | 60 62 64 . 60 . 55 .
    F | 57 . 60 . 65! . 64 62
    C | 64 . 60 . 55 . - -
    C | 64 . 60 . 55 57 60 .
    Am | 64 . 60 . 57 . 60 .
    G | 62 . 59 62 55 . 57 59
    C | 60! . 60 . 60 . - -
""")
PUDDLE_JUMPER_B = section("""
    Am | 57! . 60 . 64 . 62 60
    Am | 57 . 60 . 57 . - -
    F | 57! . 60 . 65 . 64 62
    F | 60 . 57 . 53 . - -
    C | 55 . 60 . 64! . 60 .
    G | 62 . 59 . 55 . - -
    D7 | 54 57 60 . 62 . 60 57
    G | 59 . 62 . 55 57 59 62
""")


def puddle_jumper():
    s = Song("spring_3", "Puddle Jumper", 120, swing=0.12, seed=23)
    play(s, PUDDLE_JUMPER_A[:2], "roll", tune=False)
    play(s, PUDDLE_JUMPER_A, "roll")
    play(s, PUDDLE_JUMPER_A, "roll", wood=True)
    play(s, PUDDLE_JUMPER_B, "boom_chick", claps=True)
    play(s, PUDDLE_JUMPER_A, "roll", doubled=True, jingle=True)
    play(s, PUDDLE_JUMPER_B, "boom_chick", stops=True)
    play(s, PUDDLE_JUMPER_A, "boom_chick", claps=True, doubled=True)
    ending(s, "C")
    return s


def songs():
    return [mud_boots(), hen_on_the_run(), puddle_jumper()]
