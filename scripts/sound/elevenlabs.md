# ElevenLabs sound effects: what `sg3` calls

Condensed from the official `sound-effects` skill in
[elevenlabs/skills](https://github.com/elevenlabs/skills) (MIT, commit
`64271c1`, 16 Nov 2026; licence in `elevenlabs-skill-LICENSE.txt`).
`sg3/soundgen3/elevenlabs.py` is the only code that makes this call.

## The command

```sh
npx -y @elevenlabs/cli@1.11.0 text-to-sound-effects convert \
  --text "<prompt and style line>" \
  --model-id eleven_text_to_sound_v3 \
  --duration-seconds 0.8 --prompt-influence 0.75 \
  --output take.mp3 --format json        # plus `--loop true` for a loop
```

| Parameter          | Range                     | Notes                                                               |
| ------------------ | ------------------------- | ------------------------------------------------------------------- |
| `text`             | up to 450 characters      | the API rejects longer                                              |
| `model_id`         | `eleven_text_to_sound_v3` | the default is still v2; v3 follows multi-part prompts more closely |
| `duration_seconds` | 0.5-30                    | auto when omitted; `sg3` always states it                           |
| `prompt_influence` | 0-1 (API default 0.3)     | `sg3` uses 0.75                                                     |
| `loop`             | boolean                   | a seamlessly looping take                                           |

There is **no seed and no negative prompt**.

## Sign-in

The CLI finds credentials itself: `ELEVENLABS_API_KEY` if set, otherwise
the OAuth login stored in the OS keychain by `elevenlabs auth login`
(the user runs that; an agent never does, and never runs `onboard init`,
which writes a key into the project). `sg3` reads and stores no
credential. Set `SG3_ELEVENLABS_CLI=elevenlabs` to use a global install
instead of `npx`.

## Output and plan

- The default (and the Starter plan's only) output is stereo
  `mp3_44100_128`. `sg3` decodes it to mono 44.1 kHz for the finish.
  Lossless (`wav_44100`, `pcm_44100`) needs the Pro plan.
- Errors: 401 not signed in, 422 a parameter out of range, 429 rate
  limited, `quota` / `payment_required` out of credits.

## Licence notes (read 16 Nov 2026, not legal advice)

- Only audio generated **while on a paid plan** may ship commercially,
  and it stays licensed after cancelling. Anything made on the free plan
  cannot ship.
- Output may go inside a game; it may not be distributed as standalone
  sound files or a sound library - the files go to the
  images repository, never this public one.
- Music is under separate terms with studio-size and revenue limits,
  which is why this tool makes effects only.
