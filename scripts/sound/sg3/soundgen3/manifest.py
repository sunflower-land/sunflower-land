"""The prompt manifest: the project palette, each group's character and one
entry per sound. The file is the system of record for what every sound was
asked for; the audio in assets/ is the record of what came back
(ElevenLabs takes no seed, so a prompt never reproduces a take).

    {
      "style":   one short line appended to every prompt (unless `bare`),
      "styleShort": the line used instead when `style` would pass the cap,
      "palette": the game's voice - guidance for whoever writes a prompt,
                 never appended,
      "assets":  where shipped files go, "registry": the file whose
                 `<name>.m4a` / `<name>_1.m4a` mentions name them,
      "groups": { "<Group>": { "character": guidance, like the palette
                               (with `lead: true` its first clause opens
                               every prompt in the group),
                               "sounds": { "<name>": {...} } } }
    }

A sound: prompt, durationS, loop, and optionally influence (prompt
influence, 0-1), bare (send the prompt without the style line), kind
("music" entries are provenance only - this tool makes effects) and
shipped (what is in assets/ now and what made it).
"""

import json
import re
from pathlib import Path

MANIFEST_PATH = "scripts/sound/manifest.json"
TAKES_DIR = ".soundgen3/takes"

#: The ElevenLabs sound-effects endpoint's own limits.
MAX_PROMPT_CHARS = 450
MIN_DURATION_S = 0.5
MAX_DURATION_S = 30.0
DEFAULT_INFLUENCE = 0.75


def find_root(start: Path) -> Path:
    for folder in [start, *start.parents]:
        if (folder / MANIFEST_PATH).exists():
            return folder
    for folder in [start, *start.parents]:
        if (folder / ".git").exists():
            return folder
    return start


class Manifest:
    def __init__(self, root: Path, path: Path | None = None):
        self.root = root
        self.path = path or root / MANIFEST_PATH
        self.data = json.loads(self.path.read_text()) if self.path.exists() else {
            "style": "", "palette": "", "assets": "assets/sounds", "registry": "", "groups": {},
        }

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps(self.data, indent=2, ensure_ascii=False) + "\n")

    def sounds(self):
        """Every (group name, sound name, entry), in file order."""
        for group_name, group in self.data["groups"].items():
            for name, entry in group["sounds"].items():
                yield group_name, name, entry

    def find(self, name: str) -> tuple[str, dict]:
        for group_name, sound_name, entry in self.sounds():
            if sound_name == name:
                return group_name, entry
        raise KeyError(f"no sound named {name!r} in {self.path.relative_to(self.root)} - add it with `sg3 add`")

    def add(self, group: str, name: str, entry: dict, character: str | None = None) -> None:
        try:
            self.find(name)
        except KeyError:
            pass
        else:
            raise ValueError(f"{name!r} already exists - edit its prompt with `sg3 make {name} --prompt ...`")
        bucket = self.data["groups"].setdefault(group, {"character": character or "", "sounds": {}})
        if character:
            bucket["character"] = character
        bucket["sounds"][name] = entry

    def _group_of(self, entry: dict) -> dict:
        for group in self.data["groups"].values():
            if any(candidate is entry for candidate in group["sounds"].values()):
                return group
        return {}

    def text_for(self, entry: dict) -> str:
        """The exact text ElevenLabs is sent: the manifest's `opening`, the
        group's lead-in (only where the group sets `lead`), the prompt, then
        the style line. A `bare` sound is sent as written. The style falls
        back to the manifest's `styleShort` when the full one would pass
        the cap."""
        prompt = entry["prompt"].strip()
        if prompt and prompt[-1] not in ".!?":
            prompt += "."
        group = self._group_of(entry)
        lead = group.get("character", "").split(";")[0].strip() if group.get("lead") else ""
        if lead:
            prompt = f"{lead}. {prompt}"
        bare = entry.get("bare") or entry.get("kind") == "music"  # the style line is a sound-effect line
        if not bare and self.data.get("opening"):
            prompt = f"{self.data['opening'].strip()} {prompt}"
        styles = [] if bare else [self.data.get(key, "").strip() for key in ("style", "styleShort")]
        candidates = [f"{prompt} {style}" for style in styles if style] or [prompt]
        text = next((candidate for candidate in candidates if len(candidate) <= MAX_PROMPT_CHARS), candidates[-1])
        if len(text) > MAX_PROMPT_CHARS:
            raise ValueError(f"the prompt is {len(text)} characters with the style line; the cap is {MAX_PROMPT_CHARS}")
        return text

    def takes_dir(self, name: str) -> Path:
        return self.root / TAKES_DIR / name

    def takes(self, name: str) -> list[dict]:
        folder = self.takes_dir(name)
        if not folder.exists():
            return []
        found = [json.loads(p.read_text()) for p in folder.glob("*.json")]
        return sorted(found, key=lambda take: take["n"])

    def registered_file(self, name: str) -> tuple[str, bool]:
        """The file name the game references for this sound - `<name>.m4a`
        or the one-take run `<name>_1.m4a` - and whether the registry
        mentions it at all."""
        registry = self.data.get("registry")
        source = (self.root / registry).read_text() if registry and (self.root / registry).exists() else ""
        for candidate in (f"{name}.m4a", f"{name}_1.m4a"):
            if re.search(rf"(?<![A-Za-z0-9_-]){re.escape(candidate)}", source):
                return candidate, True
        return f"{name}.m4a", False


def check_duration(seconds: float) -> float:
    if not MIN_DURATION_S <= seconds <= MAX_DURATION_S:
        raise ValueError(f"duration {seconds}s is outside ElevenLabs' {MIN_DURATION_S}-{MAX_DURATION_S}s range")
    return seconds
