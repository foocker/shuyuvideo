"""Incremental source sync for the editable copy inside output/<project>/project."""
import json
import os
from pathlib import Path
import shutil
import tempfile


SOURCE_MANIFEST = '.shuyu-source.json'
IGNORE = shutil.ignore_patterns('output', 'out', 'renders', 'node_modules', '.git', '.hyperframes',
                                '__pycache__', '.pytest_cache', '.env', '.env.*', SOURCE_MANIFEST)
LARGE_FILE = 1024 * 1024


def write_if_changed(path, content):
    data = content.encode('utf-8')
    if path.is_file() and path.read_bytes() == data:
        return False
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as output:
        pending = Path(output.name)
    try:
        pending.write_bytes(data)
        pending.replace(path)
    finally:
        pending.unlink(missing_ok=True)
    return True


def identical(source, target):
    if not target.is_file() or source.stat().st_size != target.stat().st_size:
        return False
    with source.open('rb') as left, target.open('rb') as right:
        while block := left.read(LARGE_FILE):
            if block != right.read(LARGE_FILE):
                return False
        return not right.read(1)


def copy_if_changed(source, target):
    if identical(source, target):
        return False
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as output:
        pending = Path(output.name)
    try:
        shutil.copy2(source, pending)
        pending.replace(target)
    finally:
        pending.unlink(missing_ok=True)
    return True


def stamp(path):
    st = path.stat()
    return [st.st_size, st.st_mtime_ns, st.st_ctime_ns, st.st_ino]


def fail_walk(error):
    # A missing or unreadable source is never an empty project.
    raise error


def sync_sources(source, destination, project, *, verify=False, generated=()):
    manifest = destination / SOURCE_MANIFEST
    previous = json.loads(manifest.read_text(encoding='utf-8')) if manifest.exists() else {'files': []}
    cached = previous.get('large', {})
    files, large = [], {}
    copied = removed = 0
    for parent, dirs, names in os.walk(source, onerror=fail_walk):
        skipped = IGNORE(parent, dirs + names)
        dirs[:] = [name for name in dirs if name not in skipped]
        relative = Path(parent).relative_to(source)
        folder = destination / relative
        if not folder.resolve().is_relative_to(destination.resolve()):
            raise ValueError(f'Build folder outside project: {relative}')
        folder.mkdir(parents=True, exist_ok=True)
        for name in names:
            if name in skipped:
                continue
            key = (relative / name).as_posix()
            if key in generated:
                continue
            files.append(key)
            src, dst = source / key, folder / name
            if key == 'package.json':
                # Scripts relative to the source directory do not belong in the portable copy.
                copied += write_if_changed(dst, json.dumps({'name': project, 'private': True}))
                continue
            before = stamp(src)
            if before[0] >= LARGE_FILE:
                if not verify and dst.is_file() and cached.get(key) == [before, stamp(dst)]:
                    large[key] = cached[key]
                    continue
            copied += copy_if_changed(src, dst)
            if before[0] >= LARGE_FILE:
                if stamp(src) != before:
                    raise ValueError(f'Source changed during prepare: {key}. Retry when editing is complete.')
                large[key] = [before, stamp(dst)]

    # Only remove tracked source copies, never untracked takes or generated mixes.
    current = {Path(key) for key in files} | {Path(key) for key in generated}
    for old in {Path(key) for key in previous['files']} - current:
        target = destination / old
        if old.is_absolute() or '..' in old.parts or not target.resolve().is_relative_to(destination.resolve()):
            raise ValueError(f'Invalid build manifest entry: {old}')
        if target.is_file():
            target.unlink()
            removed += 1
    write_if_changed(manifest, json.dumps({'files': sorted(files), 'large': large},
                                         sort_keys=True, ensure_ascii=False, indent=1))
    return {'copied': copied, 'reused': len(files) - copied, 'removed': removed}
