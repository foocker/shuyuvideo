"""Read the local music catalog. Only a scoped, user-confirmed recording can be a default."""
import argparse
import hashlib
import json
from pathlib import Path

from workspace import ROOT


AUDIO = {'.flac', '.mp3', '.wav', '.m4a', '.aac', '.ogg', '.opus'}


def normalize(text):
    return ''.join(text.casefold().split())


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def resolve_default(library, topic, rows):
    policy = library / 'music-defaults.json'
    if not topic or not policy.is_file():
        return None, 'no_default'
    matches = [rule for rule in read(policy)['defaults']
               if isinstance(rule['topics'], list)
               and any(normalize(t) == topic for t in rule['topics'])]
    if not matches:
        return None, 'no_default'
    if len(matches) != 1:
        return None, 'ambiguous_default'
    rule, = matches
    candidates = [row for row in rows if row['id'] == rule['id']]
    if len(candidates) != 1:
        return None, 'default_unavailable'
    track, = candidates
    # Pin the file the user approved, even if the catalog later reuses an ID.
    with Path(track['path']).open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    if digest != rule['sha256'] or digest != track.get('sha256'):
        return None, 'checksum_mismatch'
    return track['id'], 'matched'


def query(library: Path, *, topic=None, track_id=None):
    """Return local paths and metadata only. Search hits never imply approval."""
    library = library.resolve()
    term = normalize(topic or '')
    if topic is not None and not term:
        raise ValueError('主题不能为空')
    index = library / 'index.json'
    if not index.is_file():
        return {'ok': True, 'reason': 'library_missing', 'defaultId': None,
                'requiresConfirmation': True, 'tracks': []}
    catalog = read(index)
    rows = []
    for row in catalog.get('music', []):
        path = (library / row['path']).resolve()
        if not path.is_relative_to(library) or path.suffix.lower() not in AUDIO or not path.is_file():
            continue
        if not isinstance(row['id'], str) or not row['id'].strip():
            raise ValueError('无效曲目 ID')
        item = {k: row[k] for k in ('id', 'title', 'author', 'style', 'durationSeconds', 'use',
                                     'license', 'attributionRequired', 'sha256') if k in row}
        rows.append({**item, 'path': str(path)})

    default, reason = resolve_default(library, term, rows)
    if track_id is not None:
        if default is not None and default != track_id:
            default, reason = None, 'not_default'
        rows = [r for r in rows if r['id'] == track_id]
    elif term:
        rows = [r for r in rows if r['id'] == default or any(
            term in normalize(r.get(k) or '') for k in ('title', 'style', 'use'))]
    for row in rows:
        row['requiresConfirmation'] = row['id'] != default
    rows.sort(key=lambda row: row['requiresConfirmation'])
    return {'ok': True, 'reason': reason, 'defaultId': default,
            'requiresConfirmation': default is None, 'tracks': rows}


def main(argv=None):
    parser = argparse.ArgumentParser(prog='shuyu music', description='只读查询本机配乐库，输出 JSON。省略条件列出可用曲目。')
    parser.add_argument('--topic', help='精确匹配本地默认主题，同时搜索曲名、曲风和用途')
    parser.add_argument('--id', help='精确查询曲目，可与主题一起检查该曲是否为默认')
    opts = parser.parse_args(argv)
    try:
        result = query(ROOT / 'sound/library', topic=opts.topic, track_id=opts.id)
    except (OSError, RuntimeError, ValueError, TypeError, AttributeError, KeyError):
        result = {'ok': False, 'reason': 'invalid_library', 'defaultId': None,
                  'requiresConfirmation': True, 'tracks': [],
                  'error': '请检查主题、本机 sound/library 索引、默认设置和文件。'}
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result['ok'] else 1
