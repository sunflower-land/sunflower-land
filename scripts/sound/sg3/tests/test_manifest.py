"""The manifest is the library: what is sent, under which file name."""

import json

import pytest

from soundgen3.manifest import MAX_PROMPT_CHARS, Manifest, check_duration


def _manifest(tmp_path, registry=""):
    (tmp_path / "scripts/sound").mkdir(parents=True)
    (tmp_path / "keys.ts").write_text(registry)
    (tmp_path / "scripts/sound/manifest.json").write_text(json.dumps({
        "style": "Cozy cartoon video game sound effect, clean and dry.",
        "palette": "warm wood and soft rubber",
        "assets": "assets/sounds",
        "registry": "keys.ts",
        "groups": {"UI": {"character": "woody pips", "sounds": {
            "tap": {"prompt": "One soft wooden pip.", "durationS": 0.5, "loop": False},
            "fanfare": {"prompt": "A short brass ta-da. Clean, no reverb.", "durationS": 2, "loop": False, "bare": True},
        }}},
    }))
    return Manifest(tmp_path)


def test_the_style_line_follows_the_prompt_and_the_palette_is_never_stitched_on(tmp_path):
    manifest = _manifest(tmp_path)
    text = manifest.text_for(manifest.find("tap")[1])
    assert text == "One soft wooden pip. Cozy cartoon video game sound effect, clean and dry."
    assert "rubber" not in text and "woody pips" not in text


def test_a_bare_prompt_is_sent_as_written(tmp_path):
    manifest = _manifest(tmp_path)
    assert manifest.text_for(manifest.find("fanfare")[1]) == "A short brass ta-da. Clean, no reverb."


def test_a_prompt_over_the_cap_is_refused_before_it_costs_a_generation(tmp_path):
    manifest = _manifest(tmp_path)
    with pytest.raises(ValueError, match=str(MAX_PROMPT_CHARS)):
        manifest.text_for({"prompt": "x" * MAX_PROMPT_CHARS})


def test_the_registry_names_the_file(tmp_path):
    manifest = _manifest(tmp_path, registry='TAP: "sounds/tap_1.m4a", OTHER: "sounds/retap.m4a"')
    assert manifest.registered_file("tap") == ("tap_1.m4a", True)
    assert manifest.registered_file("fanfare") == ("fanfare.m4a", False)


def test_a_name_inside_another_name_is_not_a_match(tmp_path):
    manifest = _manifest(tmp_path, registry='"sounds/retap.m4a"')
    assert manifest.registered_file("tap") == ("tap.m4a", False)


def test_adding_a_sound_twice_is_refused(tmp_path):
    manifest = _manifest(tmp_path)
    with pytest.raises(ValueError, match="already exists"):
        manifest.add("UI", "tap", {"prompt": "p", "durationS": 1, "loop": False})


def test_duration_is_held_to_the_endpoint_range():
    assert check_duration(0.5) == 0.5
    with pytest.raises(ValueError):
        check_duration(0.2)
    with pytest.raises(ValueError):
        check_duration(31)


def test_a_group_with_lead_opens_each_prompt_with_its_character(tmp_path):
    manifest = _manifest(tmp_path)
    group = next(iter(manifest.data["groups"].values()))
    group["character"] = "A contented old hen, calm and warm; an animal voice, never words"
    group["lead"] = True
    name = next(iter(group["sounds"]))
    text = manifest.text_for(group["sounds"][name])
    assert text.startswith("A contented old hen, calm and warm. ")
    assert "never words" not in text


def test_the_short_style_line_is_used_when_the_full_one_passes_the_cap(tmp_path):
    manifest = _manifest(tmp_path)
    manifest.data["style"] = "s" * 100
    manifest.data["styleShort"] = "Short."
    text = manifest.text_for({"prompt": "x" * (MAX_PROMPT_CHARS - 60)})
    assert text.endswith(" Short.")


def test_the_opening_comes_before_every_prompt_but_a_bare_one(tmp_path):
    manifest = _manifest(tmp_path)
    manifest.data.update(opening="Clay world sound effect:", style="", styleShort="")
    _, entry = next((g, e) for g, _, e in manifest.sounds())
    entry["prompt"] = "one tap."
    entry.pop("bare", None)
    assert manifest.text_for(entry) == "Clay world sound effect: one tap."
    assert manifest.text_for({**entry, "bare": True}) == "one tap."
