"""
Catálogo de assets gerados — persiste em catalog.json.
"""

from __future__ import annotations
import json
from pathlib import Path
from datetime import datetime

CATALOG_PATH = Path(__file__).parent.parent / "catalog.json"


def load() -> dict:
    if CATALOG_PATH.exists():
        return json.loads(CATALOG_PATH.read_text())
    return {"assets": []}


def save(catalog: dict) -> None:
    CATALOG_PATH.write_text(json.dumps(catalog, indent=2, ensure_ascii=False))


def add(
    catalog: dict,
    name: str,
    project: str,
    description: str,
    native_path: str,
    preview_path: str,
    width: int,
    height: int,
    palette: str | None,
    prompt_used: str,
) -> dict:
    entry = {
        "id": f"{project}/{name}",
        "name": name,
        "project": project,
        "description": description,
        "native": native_path,
        "preview": preview_path,
        "width": width,
        "height": height,
        "palette": palette,
        "prompt": prompt_used,
        "created_at": datetime.now().isoformat(),
    }
    catalog["assets"].append(entry)
    return entry


def find(catalog: dict, project: str | None = None) -> list:
    assets = catalog["assets"]
    if project:
        assets = [a for a in assets if a["project"] == project]
    return assets
