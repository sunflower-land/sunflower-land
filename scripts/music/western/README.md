# The game's music

Three songs for each season, and three for the plaza and the rest of the world.

## How it should sound

**Rootin'-tootin'-shootin'.** A small, cheerful western band having fun: hoedowns, gallops, saloon struts and showdowns that lose their nerve. Every new song, and every prompt that asks for one, should start from that.

- **Picked guitar leads**, over an upright bass, with boot stomps, claps, a woodblock and a tambourine. No synthetic sounds.
- **119 to 125 BPM.** `Song` refuses anything else.
- **Warm, never tinny.** Keep the tune at or below F#4 (MIDI 66): higher guitar notes are all twang. `lick` brings a higher bar down an octave.
- **Clean.** No noise-based reverb: under this many notes it is heard as hiss.
- **Not** slow, atmospheric or busy for its own sake.

## Mayhem

Every song opens **straight**, its tune played as written, and then goes through four variations (`arrange.py`):

| Turn        | What happens                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Alternating | Another groove, and the guitar and the bass pass the tune back and forth                                |
| Pratfall    | Stop-time, until the band trips and the tune falls down the stairs: a thud, silence, and on it goes     |
| Tiptoe      | The band drops out for a sneaky low riff, answered by knocks and claps. Write one for each song: a joke |
| Scramble    | The chase: the tune in sixteenths over a running woodblock. The tempo stays the same                    |

All four are in every song, never the same one twice running, and a tiptoe only ever follows a pratfall. No two songs take them in the same order. `record.py --check` checks all of this.

## How to name songs

Name them after things in Sunflower Land (its crops, food, buildings, places and characters), such as "Pumpkin Soup" or "Betty's Market". The titles **don't** sound western: no boots, saloons, rattlesnakes or dropped g's. The music does that. Titles stay in English in every language.

## Adding or changing a song

1. Write it in its season's file (`village.py` is the plaza). `mayhem` in `arrange.py` plays its tune, bridge and riff through the turns.
2. Check the writing: `python scripts/music/western/record.py --check`
3. Record it: `python scripts/music/western/record.py <images repo>/assets/songs/western [song or season ...]`
4. List it in `src/assets/songs/playlist.ts`, with the same title.

Recording needs numpy and ffmpeg. The instruments are read from an `images` checkout beside this repo, or from `MUSIC_INSTRUMENTS`.
