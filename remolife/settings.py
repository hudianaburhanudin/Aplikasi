"""Pengaturan sisi komputer, dibaca ulang tiap dipakai agar menu langsung berlaku."""
import json, os
from pathlib import Path

FILE = Path.home() / ".remolife-settings.json"
DEFAULTS = {"allow_input": True, "clipboard": True, "receive_files": True, "keep_awake": True, "lid_screen": False, "save_dir": ""}


def load():
    try:
        return {**DEFAULTS, **json.loads(FILE.read_text())}
    except (OSError, ValueError, TypeError):
        return dict(DEFAULTS)


def get(name):
    return load()[name]


def put(name, value):
    data = {**load(), name: value}
    fd = os.open(FILE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        json.dump(data, f)
