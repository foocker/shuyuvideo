"""Resolve selectable visual styles from the shared style registry."""
from __future__ import annotations

import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / 'style' / 'registry.json'


def load_registry(path: Path = REGISTRY) -> dict:
    return json.loads(path.read_text(encoding='utf-8-sig'))


def selectable(registry: dict | None = None) -> list[dict]:
    data = registry or load_registry()
    return [item for item in data.get('styles', []) if item.get('status') == 'local_ready']


def choices(registry: dict | None = None) -> dict[str, str]:
    result = {}
    for item in selectable(registry):
        for name in [item['id'], item['label'], *item.get('aliases', [])]:
            result[name] = item['label']
    return result


def resolve(value: str | None = None, registry: dict | None = None) -> dict:
    data = registry or load_registry()
    requested = value or data.get('defaultStyle')
    folded = str(requested).casefold()
    for item in selectable(data):
        names = [item['id'], item['label'], *item.get('aliases', [])]
        if any(folded == str(name).casefold() for name in names):
            return item
    raise ValueError(f'Unknown visual style: {requested}')


def default_id(registry: dict | None = None) -> str:
    return resolve(None, registry)['id']


def direction_section(style: dict) -> str:
    lines = [f"\n## 视觉风格 · {style['label']}\n", f"按 `{style['guide']}` 执行。"]
    lines.extend(style.get('direction', []))
    return '\n'.join(lines) + '\n'
