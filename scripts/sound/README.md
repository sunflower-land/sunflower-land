# Game sound effects

Every effect under `sfx/clay-farm` is generated with ElevenLabs from a prompt
in `manifest.json`, so any of them can be re-made or extended in the same
style. The audio itself lives in the images repository
(`assets/sfx/clay-farm`), never here.

## Setup

- `uv`, `ffmpeg` and Node on the path.
- Sign in once: `npx -y @elevenlabs/cli@latest auth login`. Shipped audio must
  be made on a paid plan ([details](elevenlabs.md)).
- `export SG3_ASSETS=<images repo>/assets/sfx/clay-farm` (default:
  `../images/assets/sfx/clay-farm`).

## Making a sound

```sh
scripts/sound/sg3/sg3 list                       # every sound and its prompt
scripts/sound/sg3/sg3 make chop --takes 3 --no-ship
scripts/sound/sg3/sg3 ship chop --take 2         # copy the one you like out
scripts/sound/sg3/sg3 --help
```

Takes stay in `.soundgen3/` (ignored by git). A silent take, or one with a hole
or a loop click, is refused and made again. Other flags are only advice.

For a new sound, also add its `<name>.m4a` to
`src/assets/sound-effects/soundEffects.ts`, and set its volume where it plays:
`useSound.ts` for React, `farmEngine/core/sounds.ts` for the farm, or the
`play` call in a world scene.

## Writing prompts

- What happens, one event, how many hits, how it ends: "One axe blow landing
  in a seasoned log, a single deep woody thock; one hit, ends clean".
- The manifest's `style` line is added to every prompt. `bare: true` leaves it
  off, for musical cues.
- Name a real object. Say "right at the start" when a sound answers a tap.
- There is no negative prompt: say what it is, not what it isn't.

Settings per sound: `levelDb` (loudness), `trimDb` (cut a quiet lead-in closer),
`musical` (allow rests and fades). They apply on `ship`, with no new generation.

`mix-observatory.sh` joins the three Observatory parts into one clip timed to
its animation.
