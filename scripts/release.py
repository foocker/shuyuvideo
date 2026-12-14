"""Stage a complete delivery, preserve the previous edition, then publish manifest last."""
from contextlib import contextmanager
from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory

from build_sync import identical, write_if_changed


@contextmanager
def stage(files):
    base = files['delivery'].parent
    base.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=base, prefix='.candidate-') as temp:
        pending = {k: Path(temp) / p.relative_to(base) for k, p in files.items() if k != 'source'}
        pending['movie'].parent.mkdir(parents=True)
        yield {**pending, 'source': files['source']}


def archive(files, backup, reason):
    """Keep history separate from hand-curated manifests and user-selected versions."""
    base = files['delivery'].parent
    versions = files['movie'].parent / 'versions'
    versions.mkdir(parents=True, exist_ok=True)
    index = versions / 'auto-index.json'
    entries = json.loads(index.read_text(encoding='utf-8')) if index.exists() else []
    number = len(entries) + 1
    while (versions / f'v{number:03d}-before-{reason}').exists():
        number += 1
    folder = versions / f'v{number:03d}-before-{reason}'
    for name in ('movie', 'cover', 'delivery', 'report', 'thumbnail'):
        src = files[name]
        dst = backup / src.relative_to(base)
        if src.is_file() and not dst.exists():
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
    entry = {'version': folder.name, 'savedAt': datetime.now(timezone.utc).isoformat(),
             'files': sorted(p.relative_to(backup).as_posix() for p in backup.rglob('*') if p.is_file())}
    backup.rename(folder)
    entries.append(entry)
    write_if_changed(index, json.dumps(entries, ensure_ascii=False, indent=2) + '\n')
    return folder


def publish(files, pending, reason, extra=()):
    """Caller holds the project lock. Inputs have passed all checks before this point."""
    base = files['delivery'].parent
    root = pending['delivery'].parent
    candidates = [*extra, *(pending[k] for k in ('movie', 'cover', 'thumbnail', 'report', 'delivery'))]
    changes = []
    backup = root / 'previous'
    for src in candidates:
        if not src.is_file():
            continue
        relative = src.relative_to(root)
        dest = base / relative
        if identical(src, dest):
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        if dest.is_file():
            old = backup / relative
            old.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(dest, old)
        changes.append(relative)

    if files['movie'].is_file() and any(base / p in (files['movie'], files['cover'])
                                         and (base / p).is_file() for p in changes):
        backup = archive(files, backup, reason)

    installed = []
    try:
        for relative in changes:
            (root / relative).replace(base / relative)
            installed.append(relative)
    except BaseException:
        for relative in reversed(installed):
            old, dest = backup / relative, base / relative
            if old.is_file():
                shutil.copy2(old, root / relative)
                (root / relative).replace(dest)
            else:
                dest.unlink(missing_ok=True)
        raise
