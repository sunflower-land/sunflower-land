"""A small western band played from single-note recordings: picked guitar,
upright bass, boot stomps, claps, a woodblock and a tambourine.

The music is rootin'-tootin'-shootin'. Read README.md before writing any.

A song is written a bar at a time onto a Song (see its methods), four beats
to the bar. Run record.py to turn the songs into files.
"""

import json
import os
import subprocess
from pathlib import Path

import numpy as np

RATE = 44100
REPO = Path(__file__).resolve().parents[3]
INSTRUMENTS = Path(
    os.environ.get(
        "MUSIC_INSTRUMENTS", REPO.parent / "images/assets/songs/instruments"
    )
)

# People tap along most happily in this range.
MIN_BPM, MAX_BPM = 119, 125
# Above this the guitar recordings are all twang and no body.
HIGHEST_NOTE = 66
LOUDNESS = -17
# Less of the harsh middle and top, a little more body.
TONE = (
    "lowshelf=f=180:g=1.5,"
    "equalizer=f=1250:t=q:w=0.8:g=-6,"
    "highshelf=f=2400:g=-6"
)


def decode(path):
    out = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-i", str(path)]
        + ["-f", "f32le", "-ac", "1", "-ar", str(RATE), "-"],
        capture_output=True,
        check=True,
    ).stdout
    return np.frombuffer(out, np.float32).astype(float)


def low_pass(x, hz):
    freqs = np.fft.rfftfreq(len(x), 1 / RATE)
    return np.fft.irfft(np.fft.rfft(x) / np.sqrt(1 + (freqs / hz) ** 4), len(x))


def clean(x, midi):
    """Takes the hiss and rumble out of one recorded note.

    The hiss is steady while the note dies away, so its level is read
    between the harmonics near the note's end, and taken off everywhere. The
    pluck itself is louder than the hiss and passes through.
    """
    size, hop = 2048, 512
    window = np.sqrt(np.hanning(size + 1)[:-1])
    padded = np.concatenate([np.zeros(size), x, np.zeros(2 * size)])
    starts = range(0, len(padded) - size, hop)
    frames = np.array([np.fft.rfft(padded[i : i + size] * window) for i in starts])
    power = np.abs(frames) ** 2

    # Whole frames of the note's last part, before its fade-out
    last = (size + len(x) - int(0.3 * RATE)) // hop
    tail = power[max(6, last - 30) : last - 4].mean(0)
    reach = 14
    around = np.pad(tail, reach, mode="edge")
    hiss = np.array(
        [np.percentile(around[i : i + 2 * reach + 1], 35) for i in range(len(tail))]
    )

    gain = np.clip(1 - 5 * hiss / (power + 1e-20), 0.04, 1)
    # Smooth in time, so what is left does not twinkle
    for i in range(1, len(gain)):
        gain[i] = np.maximum(gain[i], 0.6 * gain[i - 1])
    freqs = np.fft.rfftfreq(size, 1 / RATE)
    lowest = 440 * 2 ** ((midi - 69) / 12)
    gain *= 1 / (1 + (0.7 * lowest / np.maximum(freqs, 1)) ** 8)

    out = np.zeros(len(padded))
    for i, frame in zip(starts, frames * gain):
        out[i : i + size] += np.fft.irfft(frame, size) * window
    return out[size : size + len(x)] * hop * 2 / size


class Recordings:
    def __init__(self):
        index = json.loads(
            (REPO / "src/features/music/sampleIndex.json").read_text()
        )

        def notes(name, highest=127):
            return [
                (n["midi"], n["cents"], clean(decode(INSTRUMENTS / n["file"]), n["midi"]))
                for n in index[name]
                if n["midi"] <= highest
            ]

        self.guitar = notes("guitar", 64)
        self.bass = notes("bass")
        self.hits = {
            name: [decode(INSTRUMENTS / take["file"]) for take in index[name]]
            for name in ("stomp", "clap", "woodblock", "tambourine")
        }


def lowered(chord):
    """A chord's notes, brought down to where the guitar has body."""
    return sorted({m - 12 if m > 62 else m for m in chord})


class Song:
    """Write bars with the methods below, then `next()` for the next bar.

    Beats run 0 to 4 within the bar. Volumes are about 0.1 to 1.
    """

    def __init__(self, name, title, bpm, swing=0.0, seed=1):
        if not MIN_BPM <= bpm <= MAX_BPM:
            raise ValueError(f"{name}: {bpm} bpm is outside {MIN_BPM}-{MAX_BPM}")
        self.name, self.title = name, title
        self.beat_s = 60 / bpm
        self.swing = swing
        self.random = np.random.default_rng(seed)
        self.events = []  # (seconds, player, midi, volume, seconds long, pan)
        self.bar = 0
        self.bass_rests = False  # while the bass is busy with the tune
        self.log = []  # (bar, "lead" | "chord", beat, midi or notes)
        self.turns = []  # the variations played, by name

    def next(self, bars=1):
        self.bar += bars

    def time(self, beat):
        """An offbeat eighth lands late by the song's swing (0 to 0.17), and
        the sixteenths either side of it move with it."""
        whole = np.floor(beat)
        part = beat - whole
        late = 0.5 + self.swing
        if part <= 0.5:
            part *= late / 0.5
        else:
            part = late + (part - 0.5) * (1 - late) / 0.5
        return (self.bar * 4 + whole + part) * self.beat_s + 0.1

    def _add(self, at, player, midi, volume, beats, pan, loose=0.004):
        at = max(0, at + self.random.normal(0, loose))
        volume *= self.random.uniform(0.92, 1.06)
        self.events.append((at, player, midi, volume, beats * self.beat_s, pan))

    def note(self, beat, midi, volume=0.6, beats=1.0, pan=-0.1):
        """One guitar note."""
        self._add(self.time(beat), "guitar", midi, volume, beats, pan)

    def low(self, beat, midi, volume=0.58, beats=1.2):
        """One upright bass note, an octave under what is written."""
        if self.bass_rests:
            return
        midi = midi - 12 if midi >= 40 else midi
        self._add(self.time(beat), "bass", midi, volume, beats, 0)

    def hit(self, beat, name, volume, pan=0.0):
        """stomp ~0.3, clap ~0.22, woodblock ~0.1, tambourine ~0.08."""
        self._add(self.time(beat), name, 0, volume, 0, pan, 0.003)

    def strum(self, beat, chord, volume=0.5, beats=0.5, pan=-0.35, up=False):
        notes = lowered(chord)
        self.log.append((self.bar, "chord", beat, notes))
        for i, midi in enumerate(notes[::-1] if up else notes):
            at = self.time(beat) + i * 0.011
            self._add(at, "guitar", midi, volume, beats, pan, 0.001)

    def read(self, text):
        """A bar of tune written as eight eighths, in MIDI numbers.

        `.` holds the note before, `-` rests, `^64` slides up into the note
        and `64!` accents it. A bar reaching above HIGHEST_NOTE is played an
        octave down. Gives (eighth, eighths held, midi, accented, slid).
        """
        steps = text.split()
        if len(steps) != 8:
            raise ValueError(f"{self.name} bar {self.bar}: not eight steps: {text}")
        written = [int(s.strip("^!")) for s in steps if s not in ".-"]
        shift = -12 if written and max(written) > HIGHEST_NOTE else 0

        notes = []
        for i, step in enumerate(steps):
            if step in ".-":
                continue
            held = 1
            while i + held < 8 and steps[i + held] == ".":
                held += 1
            midi = int(step.strip("^!")) + shift
            notes.append((i, held, midi, "!" in step, "^" in step))
        return notes

    def lead(self, beat, midi, volume, beats, pan=0.25):
        """One note of the tune."""
        self.log.append((self.bar, "lead", beat, midi))
        self.note(beat, midi, volume, beats, pan)

    def lick(self, text, volume=0.85, doubled=False, pan=0.25):
        """A bar of tune (see `read`) on the guitar. `doubled` adds a second
        guitar on the other side."""
        for i, held, midi, accented, slid in self.read(text):
            loud = volume * (1.12 if accented else 1)
            if slid:
                at = self.time(i / 2) - 0.055
                self._add(at, "guitar", midi - 1, loud * 0.6, 0.12, pan, 0.001)
            self.lead(i / 2, midi, loud, held / 2, pan)
            if doubled:
                self.note(i / 2, midi, loud * 0.65, held / 2, -0.45)

    def bass_lick(self, text, volume=0.95):
        """A bar of tune on the upright bass, an octave down, with a quiet
        guitar on top so that a phone's speaker still carries it."""
        for i, held, midi, accented, _ in self.read(text):
            loud = volume * (1.1 if accented else 1)
            self.log.append((self.bar, "lead", i / 2, midi))
            self._add(self.time(i / 2), "bass", midi - 12, loud, held / 2, 0)
            self.note(i / 2, midi, loud * 0.35, held / 2, -0.45)

    def scramble(self, text, chord, volume=0.8):
        """A bar of tune in sixteenths: each note is picked over and over,
        dipping to the chord note below it."""
        for i, held, midi, accented, _ in self.read(text):
            under = [m for m in lowered(chord) if 45 <= m < midi]
            dip = under[-1] if under else midi
            for k in range(held * 2):
                loud = volume * (1.25 if k == 0 else 0.8 if k % 2 else 0.95)
                loud *= 1.1 if accented and k == 0 else 1
                pitch = dip if k % 4 == 2 else midi
                self.lead(i / 2 + k / 4, pitch, loud, 0.25)

    # Ways to play a bar of accompaniment. `chord` is its notes from the
    # lowest up; `other` is the bass's second note, usually the fifth.

    def boom_chick(self, chord, other, volume=1.0):
        """Bass, strum, bass, strum: the hoedown."""
        self.note(0, chord[0], 0.5 * volume, 0.95)
        self.note(2, other, 0.44 * volume, 0.95)
        self.low(0, chord[0], 0.62, 1.3)
        self.low(2, other, 0.56, 1.3)
        for beat, notes, v, beats in (
            (1, chord[1:], 0.34, 0.32),
            (1.5, chord[2:], 0.15, 0.2),
            (3, chord[1:], 0.36, 0.32),
            (3.5, chord[2:], 0.2, 0.25),
            (3.75, chord[2:], 0.16, 0.2),
        ):
            self.strum(beat, notes, v * volume, beats)

    def gallop(self, chord, other, volume=1.0):
        """Dum, da-da: a horse at a canter."""
        notes = [m - 12 if m > 62 else m for m in chord]
        self.log.append((self.bar, "chord", 0, lowered(chord)))
        for beat in range(4):
            root = chord[0] if beat % 2 == 0 else other
            self.note(beat, root, 0.6 * volume, 0.24, -0.2)
            self.note(beat + 0.5, notes[1], 0.3 * volume, 0.24, -0.2)
            self.note(beat + 0.75, notes[2], 0.34 * volume, 0.24, -0.2)
            self.low(beat, root, 0.56, 0.8)

    def boogie(self, root, volume=1.0):
        """Root and fifth, root and sixth: the saloon. Suits swing 0.15."""
        blues = [root, root + 4, root + 7, root + 10]
        self.log.append((self.bar, "chord", 0, blues))
        for beat in range(4):
            top = root + (7 if beat % 2 == 0 else 9)
            for at, v in ((beat, 0.55), (beat + 0.5, 0.36)):
                self.note(at, root, v * volume, 0.4, -0.2)
                self.note(at, top, v * volume * 0.8, 0.4, -0.2)
            self.low(beat, root if beat % 2 == 0 else root + 7, 0.58, 0.85)

    def roll(self, chord, other, volume=1.0):
        """Fingerpicked: the thumb keeps time under rolling strings."""
        notes = lowered(chord[1:])
        self.log.append((self.bar, "chord", 0, lowered(chord)))
        self.low(0, chord[0], 0.58, 1.8)
        self.low(2, other, 0.5, 1.8)
        for step, pick in enumerate((None, 0, 1, 2, None, 1, 2, 0)):
            if pick is None:
                root = chord[0] if step == 0 else other
                self.note(step / 2, root, 0.5 * volume, 1.6, -0.2)
            else:
                midi = notes[pick % len(notes)]
                self.note(step / 2, midi, 0.3 * volume, 0.9, -0.2)

    def stop(self, chord, claps=(2, 3)):
        """Stop-time: one hit, then room for the tune, and claps."""
        self.strum(0, chord, 0.6, 0.4, -0.1)
        self.low(0, chord[0], 0.62, 0.5)
        self.hit(0, "stomp", 0.34)
        for beat in claps:
            self.hit(beat, "clap", 0.24, 0.3)

    def feet(self, claps=False, wood=False, jingle=False):
        """Stomps on 1 and 3, and optionally claps on 2 and 4, a quiet
        woodblock on the offbeats and a tambourine on 2 and 4."""
        self.hit(0, "stomp", 0.3)
        self.hit(2, "stomp", 0.24)
        if claps:
            self.hit(1, "clap", 0.2, 0.3)
            self.hit(3, "clap", 0.22, 0.3)
        if wood:
            for beat in (0.5, 1.5, 2.5, 3.5):
                self.hit(beat, "woodblock", 0.05, -0.5)
        if jingle:
            self.hit(1, "tambourine", 0.06, 0.4)
            self.hit(3, "tambourine", 0.07, 0.4)

    def finish(self, chord, beat=2):
        """The last strum, left ringing, with a stomp and a clap."""
        self.strum(beat, chord, 0.9, 5, 0)
        self.low(beat, chord[0], 0.7, 4)
        self.hit(beat, "stomp", 0.4)
        self.hit(beat, "clap", 0.24)


class Player:
    def __init__(self, recordings):
        self.recordings = recordings

    def pluck(self, random, turns, player, midi, volume, seconds):
        notes = getattr(self.recordings, player)
        near = min(abs(n[0] - midi) for n in notes)
        if near > 4:
            raise ValueError(f"No {player} recording near {midi}")
        takes = [n for n in notes if abs(n[0] - midi) == near]
        turns[player, midi] = turns.get((player, midi), -1) + 1
        recorded, cents, x = takes[turns[player, midi] % len(takes)]

        # Two plucks are never quite in the same place on the string
        off = midi - recorded - cents / 100 + random.normal(0, 0.03)
        rate = 2 ** (off / 12)
        length = min(int((len(x) - 1) / rate), int((seconds + 0.16) * RATE))
        x = np.interp(np.arange(length) * rate, np.arange(len(x)), x)
        fade = min(length, int(0.16 * RATE))
        x[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade)) ** 2
        top = 1800 if player == "bass" else 1500 + 2600 * volume
        return low_pass(x, top * random.uniform(0.85, 1.2)) * volume

    def room(self, side, random):
        """A small wooden room: separate, soft reflections off its walls.

        Not the usual decaying noise. Under this many notes that never dies
        away, and is heard as a hiss behind the band.
        """
        out = np.zeros(len(side))
        dull = low_pass(side, 1100)
        for at in np.geomspace(0.011, 0.19, 14) * random.uniform(0.9, 1.1, 14):
            delay = int(at * RATE)
            level = 0.075 * np.exp(-at * 12) * random.choice([-1, 1])
            out[delay:] += dull[:-delay] * level
        return out

    def mix(self, song):
        random = np.random.default_rng(99)
        length = int((max(e[0] for e in song.events) + 2.4) * RATE)
        out = np.zeros((2, length))
        turns = {}
        for at, player, midi, volume, seconds, pan in song.events:
            if player in ("guitar", "bass"):
                x = self.pluck(random, turns, player, midi, volume, seconds)
            else:
                takes = self.recordings.hits[player]
                turns[player] = turns.get(player, -1) + 1
                x = takes[turns[player] % len(takes)] * volume
            start = int(at * RATE)
            x = x[: length - start]
            angle = (pan + 1) * np.pi / 4
            out[0, start : start + len(x)] += x * np.cos(angle)
            out[1, start : start + len(x)] += x * np.sin(angle)

        for side in out:
            side += self.room(side, random)

        out /= np.abs(out).max() / 0.8
        out = np.tanh(1.3 * out) / 1.3
        out[:, -int(0.4 * RATE) :] *= np.linspace(1, 0, int(0.4 * RATE))
        return out


def loudness(args, filters="", data=None):
    log = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", *args]
        + ["-af", filters + "loudnorm=print_format=json", "-f", "null", "-"],
        input=data,
        capture_output=True,
        check=True,
    ).stderr.decode()
    found = json.loads(log[log.rindex("{") : log.rindex("}") + 1])
    return float(found["input_i"]), float(found["input_tp"])


def record(song, player, folder):
    out = player.mix(song)
    data = out.T.astype(np.float32).tobytes()
    raw = ["-f", "f32le", "-ac", "2", "-ar", str(RATE), "-i", "-"]
    gain = LOUDNESS - loudness(raw, TONE + ",", data)[0]
    file = Path(folder) / f"{song.name}.m4a"
    limiter = "alimiter=limit=0.75:level=0:attack=3:release=60"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", *raw]
        + ["-af", f"{TONE},volume={gain:.2f}dB,{limiter}"]
        + ["-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(file)],
        input=data,
        check=True,
    )
    lufs, peak = loudness(["-i", str(file)])
    return out.shape[1] / RATE, lufs, peak
