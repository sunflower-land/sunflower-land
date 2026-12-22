"""Summer's songs."""

from arrange import ending, play, section, sneak
from band import Song

CORN_MAZE_A = section("""
    A | 57 59 61 . 64! . 61 .
    A | 64 66 64 61 57 . - -
    D | 62 . 66! . 62 . 57 .
    A | 61 . 59 . 57 . 52 .
    A | 57 59 61 . 64! . 61 .
    F#m | 61 . 57 . 54 . 57 .
    E7 | 59 . 56 59 62 . 59 .
    A | 57! . 57 . 57! . - -
""")
CORN_MAZE_B = section("""
    D | 66! 66 . 62 66 . 62 .
    A | 64 64 . 61 64 . 61 .
    D | 66! 66 . 62 57 . 62 .
    E | 64 . 59 . 56 . - -
    D | 66! 66 . 62 66 . 62 .
    A | 61 . 64 . 57 . 61 .
    B7 | 59 . 63 . 66! . 63 .
    E7 | 64 62 59 . 56 . 52 .
""")


def corn_maze():
    s = Song("summer_1", "Corn Maze", 125, seed=31)
    play(s, CORN_MAZE_A[:2], "boom_chick", tune=False, claps=True)
    play(s, CORN_MAZE_A, "boom_chick", claps=True)
    play(s, CORN_MAZE_B, "boom_chick", wood=True)
    play(s, CORN_MAZE_A, "boom_chick", doubled=True, jingle=True)
    play(s, CORN_MAZE_A, "boom_chick", stops=True)
    play(s, CORN_MAZE_B, "gallop", claps=True)
    play(s, CORN_MAZE_A, "roll", wood=True)
    play(s, CORN_MAZE_B, "boom_chick", claps=True, jingle=True)
    play(s, CORN_MAZE_A, "boom_chick", claps=True, wood=True, doubled=True)
    ending(s, "A")
    return s


HONEY_HARVEST_A = section("""
    G7 | 55 . 58 59 62! . 59 .
    G7 | 55 . - - 62 62 65 .
    G7 | 55 . 58 59 62! . 59 .
    G7 | 65 . 62 . 59 . 55 .
    C7 | 64! . 60 . 58 . 60 .
    C7 | 64 62 60 . 55 . - -
    G7 | 62 . 58 59 55 . 59 .
    G7 | 62 . 59 . 55 . - -
    D7 | 62! . 66 . 57 . 60 62
    C7 | 64! . 60 . 58 . 55 .
    G7 | 59 . 55 . 53 . 55 .
    D7 | 50 . 54 . 57 60 62 .
""")
HONEY_HARVEST_B = section("""
    G7 | 62! 62 . 59 62 . 59 .
    G7 | 55 57 58 59 62 . - -
    G7 | 62! 62 . 59 62 . 59 .
    G7 | 65 65 . 62 59 . 55 .
    C7 | 64! 64 . 60 64 . 60 .
    C7 | 58 . 60 . 64 . - -
    G7 | 62! 62 . 59 62 . 59 .
    G7 | 65 64 62 . 59 . 55 .
    D7 | 66! . 62 . 57 . 54 .
    C7 | 64 . 60 . 55 . 52 .
    G7 | 55 . 58 59 62 . 59 .
    D7 | 54 . 57 . 62 . - -
""")


def honey_harvest():
    s = Song("summer_2", "Honey Harvest", 121, swing=0.15, seed=32)
    # Its tail
    for beat in (0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5):
        s.hit(beat, "tambourine", 0.03 + beat * 0.015, 0.4)
    s.next()
    play(s, HONEY_HARVEST_A[:1], "boogie", tune=False)
    play(s, HONEY_HARVEST_A, "boogie", wood=True)
    play(s, HONEY_HARVEST_B, "boogie", claps=True)
    play(s, HONEY_HARVEST_A, "boogie", stops=True, jingle=True)
    play(s, HONEY_HARVEST_B, "boogie", claps=True, jingle=True, doubled=True)
    ending(s, "G")
    return s


AROUND_THE_FIRE_PIT_A = section("""
    Em | 64! . . 59 55 . 57 59
    Em | 64 . 59 . 52 . - -
    C | 60 . 64 . 60 59 57 55
    G | 59 . 62 . 55 . - -
    Am | 57 . 60 . 64! . 60 .
    Em | 59 . 55 . 52 . - -
    B7 | 54 . 57 . 63 . 59 .
    Em | 64! . 59 . 52 . - -
""")
AROUND_THE_FIRE_PIT_B = section("""
    G | 62! . 59 62 55 . 59 .
    D | 57 . 62 . 66! . 62 .
    Am | 64 . 60 . 57 . 60 .
    Em | 59 . 55 . 52 . - -
    C | 60 . 64 . 55 . 60 .
    G | 62 . 59 . 55 . - -
    B7 | 59 . 63 . 66! . 63 .
    B7 | 57 . 54 . 51 . - -
""")


def around_the_fire_pit():
    s = Song("summer_3", "Around the Fire Pit", 119, seed=33)
    # Somebody is after the marshmallows
    creep = ["52 55 57 58! 59 . - -"] * 2
    creep += ["57 60 62 63! 64 . - -", "59 58 57 55 52 . - -"]
    sneak(s, creep)
    play(s, AROUND_THE_FIRE_PIT_A, "roll")
    play(s, AROUND_THE_FIRE_PIT_B, "gallop", wood=True)
    sneak(s, creep)
    play(s, AROUND_THE_FIRE_PIT_A, "gallop", claps=True)
    play(s, AROUND_THE_FIRE_PIT_B, "boom_chick", stops=True)
    play(s, AROUND_THE_FIRE_PIT_A, "gallop", claps=True, doubled=True)
    sneak(s, creep)
    ending(s, "Em")
    return s


def songs():
    return [corn_maze(), honey_harvest(), around_the_fire_pit()]
