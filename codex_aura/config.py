from __future__ import annotations

import json
import math
import os
from pathlib import Path
import re
import tempfile

ROOT = Path(__file__).resolve().parent.parent
DEFAULTS = {
    "enabled": True,
    "idle_minutes": 5.0,
    "animation": "ribbons",
    "shuffle": False,
    "shuffle_seconds": 120,
    "speed": 1.0,
    "brightness": 0.85,
    "fps": 30,
    "show_clock": True,
    "show_projects": True,
    "show_status": True,
    "only_when_running": False,
    "all_screens": False,
}


def config_path() -> Path:
    return Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config")) / "codex-aura/settings.json"


def validate(values: dict, animation_ids: set[str] | None = None) -> dict:
    if not isinstance(values, dict):
        raise ValueError("Settings must be a JSON object.")
    result = dict(DEFAULTS)
    unknown = set(values) - set(DEFAULTS)
    if unknown:
        raise ValueError("Unknown settings: " + ", ".join(sorted(unknown)))
    for key, value in values.items():
        if isinstance(DEFAULTS[key], bool):
            if not isinstance(value, bool):
                raise ValueError(f"{key} must be true or false.")
        elif key in {"idle_minutes", "speed", "brightness", "shuffle_seconds", "fps"}:
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
                raise ValueError(f"{key} must be a finite number.")
            low, high = {"idle_minutes": (0.05, 240), "speed": (0.25, 2.0), "brightness": (0.15, 1), "shuffle_seconds": (15, 3600), "fps": (15, 60)}[key]
            if not low <= value <= high:
                raise ValueError(f"{key} must be between {low} and {high}.")
            if key in {"fps", "shuffle_seconds"} and int(value) != value:
                raise ValueError(f"{key} must be a whole number.")
        elif key == "animation":
            if not isinstance(value, str) or not re.fullmatch(r"[a-z0-9_-]{1,50}", value):
                raise ValueError("Invalid animation id.")
            if animation_ids is not None and value not in animation_ids:
                raise ValueError("That animation is not installed.")
        result[key] = value
    return result


def load(path: Path | None = None) -> dict:
    path = path or config_path()
    if not path.exists():
        return dict(DEFAULTS)
    return validate(json.loads(path.read_text()))


def save(values: dict, path: Path | None = None) -> dict:
    result = validate(values)
    path = path or config_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(prefix=".settings-", dir=path.parent)
    try:
        with os.fdopen(descriptor, "w") as file:
            json.dump(result, file, indent=2)
            file.write("\n")
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)
    return result


def animations(extra: Path | None = None) -> list[dict]:
    user = extra or Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local/share")) / "codex-aura/animations"
    found = {}
    for base in [ROOT / "web/animations", user]:
        if not base.exists():
            continue
        for manifest in sorted(base.glob("*/manifest.json")):
            try:
                entry = json.loads(manifest.read_text())
                ident = entry["id"]
                if not re.fullmatch(r"[a-z0-9_-]{1,50}", ident):
                    continue
                script = (manifest.parent / entry.get("script", "scene.js")).resolve()
                if not script.is_relative_to(manifest.parent.resolve()) or not script.is_file():
                    continue
                found[ident] = {"id": ident, "name": str(entry.get("name", ident))[:80], "description": str(entry.get("description", ""))[:180], "tag": str(entry.get("tag", "CUSTOM"))[:30], "accent": str(entry.get("accent", "#74d8ff")), "script": script.as_uri(), "collection": "classic" if entry.get("collection") == "classic" else "ambient"}
            except (OSError, ValueError, KeyError, TypeError):
                continue
    order = {name: i for i, name in enumerate(["ribbons", "bubbles", "aurora", "starfield", "pipes", "maze", "mystify", "beziers", "flower-box", "flying-windows", "flying-objects", "classic-starfield", "text-3d"])}
    return sorted(found.values(), key=lambda item: (order.get(item["id"], 99), item["name"]))
