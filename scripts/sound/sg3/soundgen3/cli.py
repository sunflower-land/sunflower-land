"""sg3: make a game sound effect in one hit, locally.

    sg3 list [--group G]                 the manifest: every sound and what is shipped
    sg3 show <name>                      one sound: prompt, the exact text sent, local takes
    sg3 add <name> --group G --prompt "..." --duration 1.0 [--loop] [--character "..."]
    sg3 make <name>... [--takes N] [--prompt "..."] [--duration S] [--no-ship]
    sg3 ship <name> --take N             put an older or different take in the game
    sg3 check <file>...                  run the ear gate over any audio file

`make` is the whole pipeline: compose the text from the manifest, ask
ElevenLabs, finish (post.py), measure (qc.py), re-roll anything the gate
refuses, keep the take under .soundgen3/takes/, and ship the best one
into assets/ under the name the game references. `--json` on any
command prints the result as JSON.
"""

import argparse
import json
import os
import shutil
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from . import elevenlabs, gate, post, qc
from .manifest import DEFAULT_INFLUENCE, Manifest, check_duration, find_root


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def _say(args, message: str) -> None:
    """Progress goes to stderr so `--json` stdout stays one document."""
    print(message, file=sys.stderr if args.json else sys.stdout, flush=True)


def _sound_view(manifest: Manifest, group: str, name: str, entry: dict) -> dict:
    file, registered = manifest.registered_file(name)
    view = {
        "group": group,
        "name": name,
        "prompt": entry["prompt"],
        "durationS": entry["durationS"],
        "loop": bool(entry.get("loop")),
        "influence": entry.get("influence", manifest.data.get("influence", DEFAULT_INFLUENCE)),
        "bare": bool(entry.get("bare")),
        "kind": entry.get("kind", "sfx"),
        "file": file,
        "registered": registered,
        "shipped": entry.get("shipped"),
        "takes": manifest.takes(name),
    }
    try:
        view["text"] = manifest.text_for(entry)
    except ValueError as err:
        view["error"] = str(err)
    return view


def _take_summary(take: dict) -> str:
    flags = ", ".join(take["flags"]) or "clean"
    sharp = take["qc"].get("sharpnessAcum")
    sharp_text = f"  sharp {sharp:.2f}" if sharp is not None else ""
    return f"take {take['n']}: {take['durationS']:.2f}s  {take['lufs']} LUFS{sharp_text}  [{flags}]"


def _judge(entry: dict, raw: Path) -> dict:
    """Finish a raw take with the sound's own settings and measure it."""
    return gate.judge(
        elevenlabs.decode(raw),
        elevenlabs.RATE,
        bool(entry.get("loop")),
        entry.get("levelDb", post.LIGHT_LEVEL_DB),
        entry.get("trimDb", post.LIGHT_TRIM_DB),
        bool(entry.get("musical")),
    )


def _write_take(manifest: Manifest, entry: dict, judged: dict, raw: Path, **fields) -> dict:
    """The finished m4a and its json, next to the raw take."""
    m4a = raw.with_suffix(".m4a")
    with tempfile.TemporaryDirectory() as work:
        wav = Path(work) / "take.wav"
        post.write_wav(wav, judged["audio"], judged["rate"])
        post.encode_m4a(wav, m4a)
    stats = judged["stats"]
    take = {
        **fields,
        "durationS": round(stats.duration_s, 3),
        "loop": bool(entry.get("loop")),
        "lufs": stats.lufs,
        "truePeakDbfs": stats.true_peak_dbfs,
        "flags": judged["qc"]["flags"],
        "qc": judged["qc"],
        "file": str(m4a.relative_to(manifest.root)),
    }
    raw.with_suffix(".json").write_text(json.dumps(take, indent=2) + "\n")
    return take


def _render_take(manifest: Manifest, name: str, entry: dict, text: str, args) -> dict:
    """One shippable take on disk (m4a + json), or gate.Refused."""
    folder = manifest.takes_dir(name)
    folder.mkdir(parents=True, exist_ok=True)
    n = max((take["n"] for take in manifest.takes(name)), default=0) + 1
    raw = folder / f"take_{n}.mp3"

    def generate() -> dict:
        elevenlabs.generate(
            text, entry["durationS"], bool(entry.get("loop")), entry.get("influence", manifest.data.get("influence", DEFAULT_INFLUENCE)), raw
        )
        return _judge(entry, raw)

    try:
        judged, rerolls = gate.pick_take(generate, log=lambda line: _say(args, line))
    except gate.Refused:
        raw.unlink(missing_ok=True)
        raise
    return _write_take(
        manifest, entry, judged, raw,
        n=n, createdAt=_now(), generator=f"elevenlabs:{elevenlabs.MODEL}", text=text, rerolls=rerolls,
    )


def assets_dir(manifest: Manifest) -> Path:
    """Where shipped files go: SG3_ASSETS (an images checkout elsewhere), or
    the manifest's `assets`, relative to this repo."""
    return Path(os.environ.get("SG3_ASSETS") or manifest.root / manifest.data["assets"])


def _ship(manifest: Manifest, name: str, entry: dict, take: dict, args) -> str:
    # Finished again from the raw take, so a new levelDb or trimDb applies
    # without paying for another generation.
    raw = (manifest.root / take["file"]).with_suffix(".mp3")
    if raw.exists():
        kept = {key: take[key] for key in ("n", "createdAt", "generator", "text", "rerolls") if key in take}
        take = _write_take(manifest, entry, _judge(entry, raw), raw, **kept)
    file, registered = manifest.registered_file(name)
    target = assets_dir(manifest) / file
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(manifest.root / take["file"], target)
    entry["shipped"] = {
        "take": take["n"],
        "generator": take["generator"],
        "text": take["text"],
        "at": _now(),
        "durationS": take["durationS"],
        "lufs": take["lufs"],
        "sharpnessAcum": take["qc"].get("sharpnessAcum"),
        "flags": take["flags"],
    }
    manifest.save()
    shipped = os.path.relpath(target, manifest.root)
    _say(args, f"  shipped take {take['n']} -> {shipped}")
    if not registered:
        _say(args, f"  NOTE {file} is not referenced in {manifest.data.get('registry')} yet - register it in the game")
    return shipped


def cmd_list(manifest: Manifest, args) -> int:
    views = [
        _sound_view(manifest, group, name, entry)
        for group, name, entry in manifest.sounds()
        if not args.group or group.lower() == args.group.lower()
    ]
    if args.json:
        print(json.dumps({
            "style": manifest.data.get("style", ""),
            "palette": manifest.data.get("palette", ""),
            "characters": {group: body.get("character", "") for group, body in manifest.data["groups"].items()},
            "sounds": views,
        }))
        return 0
    group = None
    for view in views:
        if view["group"] != group:
            group = view["group"]
            print(f"\n{group} - {manifest.data['groups'][group].get('character', '')}")
        shipped = view["shipped"] or {}
        made_by = shipped.get("generator", "not shipped")
        print(f"  {view['name']:<34} {view['durationS']:>5}s{' loop' if view['loop'] else '     '}  {made_by}")
    return 0


def cmd_show(manifest: Manifest, args) -> int:
    group, entry = manifest.find(args.name)
    view = _sound_view(manifest, group, args.name, entry)
    if args.json:
        print(json.dumps(view))
        return 0
    print(f"{view['group']} / {view['name']}  ({view['durationS']}s{', loop' if view['loop'] else ''}, {view['kind']})")
    print(f"character: {manifest.data['groups'][group].get('character', '')}")
    print(f"prompt:    {view['prompt']}")
    print(f"sent as:   {view.get('text', view.get('error'))}")
    print(f"file:      {view['file']}{'' if view['registered'] else '  (not registered in the game yet)'}")
    print(f"shipped:   {json.dumps(view['shipped']) if view['shipped'] else 'nothing'}")
    for take in view["takes"]:
        print("  " + _take_summary(take))
    return 0


def cmd_add(manifest: Manifest, args) -> int:
    entry = {"prompt": args.prompt.strip(), "durationS": check_duration(args.duration), "loop": bool(args.loop)}
    if args.influence is not None:
        entry["influence"] = args.influence
    if args.bare:
        entry["bare"] = True
    manifest.add(args.group, args.name, entry, character=args.character)
    manifest.text_for(entry)  # refuse an over-long prompt before it is saved
    manifest.save()
    _say(args, f"added {args.group} / {args.name} - `sg3 make {args.name}` generates it")
    if args.json:
        print(json.dumps(_sound_view(manifest, args.group, args.name, entry)))
    return 0


def cmd_make(manifest: Manifest, args) -> int:
    if len(args.names) > 1 and (args.prompt or args.duration):
        raise ValueError("--prompt and --duration edit one sound; name a single sound with them")
    failed = False
    results = []
    for name in args.names:
        group, entry = manifest.find(name)
        if entry.get("kind") == "music":
            raise ValueError(f"{name} is music - sg3 makes sound effects only; its file stays as shipped")
        if args.prompt:
            entry["prompt"] = args.prompt.strip()
        if args.duration:
            entry["durationS"] = check_duration(args.duration)
        if args.influence is not None:
            entry["influence"] = args.influence
        check_duration(entry["durationS"])
        text = manifest.text_for(entry)
        if args.prompt or args.duration or args.influence is not None:
            manifest.save()
        _say(args, f"{group} / {name}: {text}")
        made, errors = [], []
        for _ in range(args.takes):
            try:
                take = _render_take(manifest, name, entry, text, args)
            except gate.Refused as err:
                errors.append(str(err))
                _say(args, f"  REFUSED {err}")
                continue
            made.append(take)
            _say(args, "  " + _take_summary(take))
        shipped = None
        if made and not args.no_ship:
            best = min(made, key=lambda take: (len(take["flags"]), take["n"]))
            shipped = _ship(manifest, name, entry, best, args)
        if not made:
            failed = True
            _say(args, f"  {name} FAILED - rewrite the prompt the way the refusal says, then make it again")
        results.append({"name": name, "takes": made, "errors": errors, "shipped": shipped})
    if args.json:
        print(json.dumps({"results": results}))
    return 1 if failed else 0


def cmd_ship(manifest: Manifest, args) -> int:
    _group, entry = manifest.find(args.name)
    take = next((take for take in manifest.takes(args.name) if take["n"] == args.take), None)
    if take is None:
        raise ValueError(f"{args.name} has no local take {args.take} - `sg3 show {args.name}` lists them")
    shipped = _ship(manifest, args.name, entry, take, args)
    if args.json:
        print(json.dumps({"name": args.name, "take": take["n"], "file": shipped}))
    return 0


def cmd_check(manifest: Manifest, args) -> int:
    reports = []
    bad = False
    for file in args.files:
        path = Path(file)
        name = path.stem.removesuffix("_1")
        try:
            loop = bool(manifest.find(name)[1].get("loop"))
        except KeyError:
            loop = False
        loop = loop or args.loop
        x = elevenlabs.decode(path)
        if post.is_empty(x):
            report = {"file": file, "flags": ["empty"]}
        else:
            report = {
                "file": file,
                "durationS": round(len(x) / elevenlabs.RATE, 3),
                "lufs": round(post.integrated_lufs(x, elevenlabs.RATE), 2),
                "truePeakDbfs": round(post.true_peak_dbfs(x, elevenlabs.RATE), 2),
                **qc.measure(x, elevenlabs.RATE, loop),
            }
        hard = sorted(set(report["flags"]) & (qc.HARD_FLAGS | {"empty"}))
        bad = bad or bool(hard)
        reports.append(report)
        if not args.json:
            flags = ", ".join(report["flags"]) or "clean"
            print(f"{file}: {report.get('durationS', 0)}s  {report.get('lufs')} LUFS  sharp {report.get('sharpnessAcum')}  [{flags}]")
    if args.json:
        print(json.dumps({"reports": reports}))
    return 1 if bad else 0


def build_parser() -> argparse.ArgumentParser:
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--json", action="store_true", help="print the result as JSON")
    common.add_argument("--manifest", help="manifest path (default: scripts/sound/manifest.json in the repo)")

    parser = argparse.ArgumentParser(prog="sg3", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)

    listing = commands.add_parser("list", parents=[common])
    listing.add_argument("--group")

    show = commands.add_parser("show", parents=[common])
    show.add_argument("name")

    add = commands.add_parser("add", parents=[common])
    add.add_argument("name")
    add.add_argument("--group", required=True)
    add.add_argument("--prompt", required=True)
    add.add_argument("--duration", type=float, required=True)
    add.add_argument("--loop", action="store_true")
    add.add_argument("--influence", type=float)
    add.add_argument("--bare", action="store_true", help="send the prompt without the style line")
    add.add_argument("--character", help="the group's character, when the group is new")

    make = commands.add_parser("make", parents=[common])
    make.add_argument("names", nargs="+")
    make.add_argument("--takes", type=int, default=1)
    make.add_argument("--prompt", help="replace the stored prompt first")
    make.add_argument("--duration", type=float)
    make.add_argument("--influence", type=float)
    make.add_argument("--no-ship", action="store_true", help="keep the takes local; do not touch assets/")

    ship = commands.add_parser("ship", parents=[common])
    ship.add_argument("name")
    ship.add_argument("--take", type=int, required=True)

    check = commands.add_parser("check", parents=[common])
    check.add_argument("files", nargs="+")
    check.add_argument("--loop", action="store_true")

    return parser


COMMANDS = {
    "list": cmd_list, "show": cmd_show, "add": cmd_add,
    "make": cmd_make, "ship": cmd_ship, "check": cmd_check,
}


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    root = find_root(Path.cwd())
    manifest = Manifest(root, Path(args.manifest).resolve() if args.manifest else None)
    try:
        return COMMANDS[args.command](manifest, args)
    except (KeyError, ValueError, elevenlabs.GenerationError) as err:
        message = err.args[0] if isinstance(err, KeyError) and err.args else str(err)
        print(f"sg3: {message}", file=sys.stderr)
        if args.json:
            print(json.dumps({"error": message}))
        return 2


if __name__ == "__main__":
    sys.exit(main())
