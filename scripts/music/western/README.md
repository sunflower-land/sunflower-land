# The game's music

Three songs for each season, and three for the plaza and the rest of the world.

## How it should sound

**Rootin'-tootin'-shootin'.** A small, cheerful western band having fun: hoedowns, gallops, saloon struts and showdowns that lose their nerve. Every new song, and every prompt that asks for one, should start from that.

- **Picked guitar leads**, over an upright bass, with boot stomps, claps, a woodblock and a tambourine. No synthetic sounds.
- **119 to 125 BPM.** `Song` refuses anything else.
- **Warm, never tinny.** Keep the tune at or below F#4 (MIDI 66): higher guitar notes are all twang. `lick` brings a higher bar down an octave.
- **Clean.** No noise-based reverb: under this many notes it is heard as hiss.
- **Give each song a joke or a surprise**: a stop, a sneaky riff answered by claps, a knock at the door.
- **Not** slow, atmospheric or busy for its own sake.

## How to name songs

Name them after things in Sunflower Land (its crops, food, buildings, places and characters), such as "Pumpkin Soup" or "Betty's Market". The titles **don't** sound western: no boots, saloons, rattlesnakes or dropped g's. The music does that. Titles stay in English in every language.

## Adding or changing a song

1. Write it in its season's file (`village.py` is the plaza). `arrange.py` has the shapes most songs share.
2. Check the writing: `python scripts/music/western/record.py --check`
3. Record it: `python scripts/music/western/record.py <images repo>/assets/songs/western [song or season ...]`
4. List it in `src/assets/songs/playlist.ts`, with the same title.

Recording needs numpy and ffmpeg. The instruments are read from an `images` checkout beside this repo, or from `MUSIC_INSTRUMENTS`.
