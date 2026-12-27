# PR previews

Every pull request against `main` gets a throwaway, UI-only build of the game
and a comment with a link to it, so maintainers and testers can click through
a contributor's change without running their code locally. The preview is an
ART_MODE build: no server, an offline farm.

## How it works

```
pull_request (opened / ready) ──► Preview build (no secrets) ──► artifact: preview-dist
                                                                     │
                                                    workflow_run (main's code, secrets)
                                                                     ▼
                     Preview deploy ─► find the PR ─► aws s3 sync → s3://sunflower-land-ci-preview/pr-N/
                                                  ─► sticky PR comment with the link
pull_request_target: closed ──► Preview cleanup ─► aws s3 rm pr-N/ --recursive
```

| Piece                                   | What it does                                                                                                                              |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/preview-build.yml`   | Builds the PR with `VITE_API_URL` unset (ART_MODE) and uploads `preview-dist` as an artifact. Runs with no secrets and a read-only token. |
| `.github/workflows/preview-deploy.yml`  | Runs from `main` on `workflow_run`. Finds the PR, syncs the artifact to `pr-N/` in the preview S3 bucket, comments the link.              |
| `.github/workflows/preview-cleanup.yml` | Deletes the `pr-N/` prefix when the PR closes.                                                                                            |

## Shaping the state from the URL

The preview is an ART_MODE build: there is no API, auth starts connected and
the farm comes from `landData.ts`. The URL can change that farm. Parameters
go in the normal query string, **before** the hash route:

```
https://<preview>/?fixture=test&patch=<base64url json>&ls=<base64url json>#/world/plaza
```

| Param     | Meaning                                                                                                                                                                                                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fixture` | Base farm: `default`, `new` (`INITIAL_FARM`), `test` (`TEST_FARM`, what unit tests use), `static` (`landDataStatic.ts`), or an island name `basic` … `marble` (fully expanded via `getDynamicIsland`).                                                        |
| `patch`   | Partial `GameState` deep-merged over the fixture. Base64url-encoded JSON, or raw JSON. Objects merge, arrays replace, `null` deletes a key. Numbers merged over a `Decimal` (inventory, balance…) become Decimals, as do new keys in a Decimal-valued record. |
| `ls`      | JSON object of localStorage keys to seed before boot.                                                                                                                                                                                                         |
| `intro=1` | Keep the one-off boot gates (Terms & Conditions, welcome bonus, daily chest, Pumpkin Pete intro, VIP promo, the world's username prompt). By default any preview param skips them so the tester lands on the farm; see below.                                 |

By default a preview acknowledges the terms, marks the welcome bonus claimed,
marks today's daily chest as collected and names the Bumpkin `Tester`. Each of
these only fills a value the fixture and patch left unset, so a link that
is about one of them patches that field instead (for example
`"dailyRewards": {"chest": {"collectedAt": "$now-1d"}}` makes the chest
claimable again). The username prompt is the exception: `"username": null`
deletes the key and the default fills it again, so pass `intro=1` to see it.

Any string value can be a **relative time token**, resolved when the page
loads, so a link that means "chicken fed two hours ago" keeps meaning that
next week:

- `$now`, `$now-2h`, `$now+30m`, `$now-1.5d` → epoch milliseconds
- `$date`, `$date-1d` → ISO-8601 string (for localStorage dates)
- units: `ms`, `s`, `m`, `h`, `d`, `w`

Example patch, before encoding:

```json
{
  "inventory": { "Hen House": 1, "Hay": 5 },
  "henHouse": {
    "animals": { "0": { "state": "idle", "awakeAt": "$now-2h" } }
  }
}
```

Only the ART_MODE branch of the game machine reads these params; a real
session ignores them entirely.

### Sharing the state you are looking at

In any ART_MODE build (local dev without `VITE_API_URL` included) the console
exposes:

```js
__sflPreview.link(); // URL reproducing the current state (diff vs. the fixture)
__sflPreview.patch(); // just the patch object
await __sflPreview.copy(); // link → clipboard
```

Click into an interesting state, copy the link, paste it on the PR.

## Threat model

Contributors' code is treated as hostile. The design holds because:

1. **Secrets never meet PR code.** The build runs on `pull_request`, where
   GitHub removes secrets and the token is read-only. The PR's vite config,
   plugins and `postinstall` scripts run there and can steal nothing.
2. **The deploy job executes nothing from the PR.** It runs `main`'s workflow
   file, strips symlinks from the artifact, and syncs the rest to S3 as inert
   static files. The `pr-N/` prefix comes from the GitHub API (the open PR
   whose head matches the build run), never from the artifact, so one PR
   can't overwrite another's preview, let alone testnet.
3. **Previews live on a different origin from the game.** The bucket's
   `*.s3.us-east-1.amazonaws.com` hostname shares no cookies or
   localStorage with sunflower-land.com, so a malicious preview cannot read a
   tester's real session. ART_MODE has no token anyway. All PR previews do
   share the bucket origin with each other, which only matters for
   localStorage leftovers between previews.
4. **First-time contributors still need approval.** GitHub's "require approval
   for first-time contributors" setting gates the `pull_request` build, so a
   human has looked at the PR before any runner touches it.

## Setup

Secrets in the `develop` environment (already present for the testnet
deploy): `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` with read/write/delete
on the preview bucket.

One S3 bucket, created by hand. The name and region are the `PREVIEW_BUCKET`
/ `AWS_REGION` env values at the top of `preview-deploy.yml` and
`preview-cleanup.yml`:

- Bucket `sunflower-land-ci-preview` in `us-east-1`.
- Public read for objects: turn off "Block public access" and attach

  ```json
  {
    "Version": "2012-10-17",
    "Statement": [
      {
        "Sid": "PublicReadPreviews",
        "Effect": "Allow",
        "Principal": "*",
        "Action": "s3:GetObject",
        "Resource": "arn:aws:s3:::sunflower-land-ci-preview/pr-*/*"
      }
    ]
  }
  ```

- No static-website hosting needed: links use the HTTPS REST endpoint and
  name `index.html` explicitly, and the app is a HashRouter built with
  `base: "./"`, so deep links never need a rewrite.
- Optional safety net: a lifecycle rule expiring objects after ~14 days, in
  case a cleanup run fails.

## Running locally

With `VITE_API_URL` commented out in `.env`, `yarn dev` is itself an ART_MODE
build, so `http://localhost:3000/?fixture=spring&patch=…` behaves exactly like
a preview link.
