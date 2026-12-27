# Compact movement channel (client)

Behind `PLAZA_SCALE` (testnet only). Code: `src/features/world/lib/movementFrame.ts`
(byte layout), `movementChannel.ts` (frame state, pid mapping, pets),
`movementRoom.ts` (join option and room wiring), plus `SceneRoster`'s `external`
positions and `move()`.

## What the client sends and receives

- Join option `protocol: 2` when the flag is on.
- Room message `"movement"` once after joining: `{ version: 1, intervalMs }`.
  The channel is live, and frames come every `intervalMs` (100 by default).
- Room message `"m"`: binary frames, one per tick, holding the players in the
  client's scene who moved since the last frame (or everyone in the scene,
  right after joining or changing scene):

  | bytes | field                                                 |
  | ----- | ----------------------------------------------------- |
  | 1     | format version (1)                                    |
  | 2     | `pid` uint16 LE, the player's `pid` in the room state |
  | 2     | `x` int16 LE, whole world px                          |
  | 2     | `y` int16 LE, whole world px                          |

  The last three repeat per mover. `movementFrame.test.ts` pins the bytes for a
  fixture; the server's test asserts the same bytes.

- Positions the client sends are rounded to whole pixels when the flag is on.

## How it is used

- `SceneRoster` takes positions from the channel once it is active: the state's
  `x`/`y` only give a starting point when nothing came on the channel yet.
  Moves become interpolation snapshots exactly like before.
- Pets are not taken from the state: each owner move moves the pet with the
  same follow rule (behind the owner, a fifth of the gap per move).
- Other players and pets are walked on the client towards their newest
  position (`remoteWalker.ts`): about 300 ms behind at walking speed, up to
  twice as fast to catch up after a stall, and put in place only when over
  120 px away. The snapshot buffer still records the positions; its
  timeline sampler (`sampleSnapshots`) is no longer what the scenes draw.
- A room that does not speak the channel sends no hello and no frames, so the
  channel stays inactive and everything reads the state as before.
- `BaseScene.latestPlayerPosition` gives the newest known position for scene
  code that used to read the state's `x`/`y` (Beach dig site).

## Measured (local server, art-mode production build, headless Chrome, M5)

| case                                               | browser WS down                       | drawn motion                                                                                      | state x/y                       |
| -------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------- |
| desktop, 300 bots on the channel                   | 13.1 kB/s, 9.9 frames/s               | 153 of 154 visible walkers moving, step p99 1.02 px, 0 steps over 2 px, snapshot gap p50 101.6 ms | unchanged for 3 s (not patched) |
| phone, 600 bots on the channel                     | 25.7 kB/s, 9.9 frames/s               | 138 of 142 moving, step p99 0.99 px, 0 over 2 px, gap p50 101 ms                                  | unchanged                       |
| desktop, 300 bots on schema positions (mixed room) | 34.7 kB/s (state patches plus frames) | 154 moving, step p99 1.00 px, 0 over 2 px                                                         | patched (for the old clients)   |

Screenshots: `$HOME/phaser-perf/shots/protocol-*.png`.
