"""The one outside call: ElevenLabs text-to-sound-effects, through the
official CLI (see ../../elevenlabs.md). The CLI carries the sign-in:
the browser OAuth login in the OS keychain, or ELEVENLABS_API_KEY when
that is set. Nothing here reads or stores a credential.
"""

import fcntl
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np

MODEL = "eleven_text_to_sound_v3"
#: The CLI version this was verified against (16 Nov 2026). Override
#: with SG3_ELEVENLABS_CLI, e.g. "elevenlabs" for a global install.
CLI = "@elevenlabs/cli@1.11.0"
#: What the finish works at; the Starter tier answers in
#: 44.1 kHz mp3 and lossless needs Pro, so every take is decoded to this.
RATE = 44100


class GenerationError(RuntimeError):
    pass


def _command() -> list[str]:
    override = os.environ.get("SG3_ELEVENLABS_CLI")
    return override.split() if override else ["npx", "-y", CLI]


def generate(text: str, duration_s: float, loop: bool, influence: float, out: Path) -> Path:
    """One generation, written to `out` (mp3). Raises GenerationError
    with the CLI's own words on failure."""
    out.parent.mkdir(parents=True, exist_ok=True)
    args = [
        *_command(), "text-to-sound-effects", "convert",
        "--text", text,
        "--model-id", MODEL,
        "--duration-seconds", str(duration_s),
        "--prompt-influence", str(influence),
        "--output", str(out),
        "--format", "json",
    ]
    if loop:
        args += ["--loop", "true"]
    try:
        # One call at a time across every sg3 process: they share one sign-in,
        # and two calls refreshing it together can sign the CLI out.
        with open(Path(tempfile.gettempdir()) / "sg3-elevenlabs.lock", "w") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            result = subprocess.run(args, capture_output=True, text=True, timeout=240)
    except FileNotFoundError as err:
        raise GenerationError(f"could not run {args[0]}: {err}") from err
    except subprocess.TimeoutExpired as err:
        raise GenerationError("ElevenLabs did not answer within 4 minutes") from err
    if result.returncode != 0 or not out.exists() or out.stat().st_size == 0:
        detail = " ".join(f"{result.stdout} {result.stderr}".split())[:600]
        hint = ""
        if any(word in detail.lower() for word in ("unauthor", "401", "not logged", "login")):
            hint = " - sign in with `npx -y @elevenlabs/cli@latest auth login` (the user runs this)"
        elif any(word in detail.lower() for word in ("quota", "credit", "payment_required")):
            hint = " - the plan is out of credits"
        raise GenerationError(f"ElevenLabs generation failed: {detail}{hint}")
    return out


def decode(path: Path, rate: int = RATE) -> np.ndarray:
    """Any audio file ffmpeg reads, as mono float32 at `rate`."""
    result = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(rate), "-"],
        capture_output=True,
    )
    if result.returncode != 0:
        raise GenerationError(f"ffmpeg could not decode {path.name}: {result.stderr.decode(errors='replace')[:300]}")
    return np.frombuffer(result.stdout, dtype=np.float32).copy()
