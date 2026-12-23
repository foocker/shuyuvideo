"""An optional, read-only production outline with references into a local TeX book.

Only literal includes are followed. No TeX engine, shell, macros or external links.
"""

from __future__ import annotations

import json
import re

import planning

SCHEMA = 'shuyu-outline/v1'


def _file(base, name):
    if not isinstance(name, str) or not name or name.startswith('/') or re.search(r'[:\\\x00]', name):
        raise ValueError('章节路径无效')
    path = (base / name).resolve()
    if not path.is_relative_to(base.resolve()) or path.suffix.lower() != '.tex':
        raise ValueError('章节必须是 story 目录下的 TeX 文件')
    if not path.is_file() or path.stat().st_size > 8_000_000:
        raise ValueError(f'找不到章节或章节过大，请核对 {path.name}')
    return path


def _chapter(root, manifest):
    library = (root / 'story').resolve()
    if not library.is_relative_to(root.resolve()):
        raise ValueError('资料目录不在工作区内')
    book = _file(library, manifest['book'])
    chapter = _file(book.parent, manifest['chapter'])
    if book != chapter:
        main = re.sub(r'(?<!\\)%[^\n]*', '', book.read_text(encoding='utf-8-sig'))
        includes = re.findall(r'\\(?:input|include)\s*\{([^}]+)\}', main)
        if not any(
            name.strip().removesuffix('.tex') == manifest['chapter'].removesuffix('.tex') for name in includes
        ):
            raise ValueError('主文件未直接引入所选章节，请核对章节路径')
    return chapter.read_text(encoding='utf-8-sig').splitlines()


def _entry(group, lines):
    start, end = group['lines']
    if not (type(start) is type(end) is int and 1 <= start <= end <= len(lines) and end - start < 120):
        raise ValueError('参考行号越界或过长')
    cues = group['cues']
    if (
        not isinstance(cues, list)
        or not cues
        or not all(isinstance(key, str) and re.fullmatch(r'[a-zA-Z0-9_-]{1,160}', key) for key in cues)
    ):
        raise ValueError('缺少有效段落编号')
    text = '\n'.join(lines[start - 1 : end])
    fields = {name: group[name] for name in ('title', 'claim', 'check', 'ref', 'formula')}
    if not all(isinstance(s, str) and 0 < len(s) <= 1000 for s in fields.values()):
        raise ValueError('请核对分段说明和公式')
    anchor = group.get('anchor')
    if not isinstance(anchor, str) or not anchor or anchor not in text:
        raise ValueError(f'{fields["ref"]} 的参考行已变化，请重新定位')
    # Keep the anchor visible even for source ranges with unusually long lines.
    position = text.index(anchor)
    anchor_line = start + text.count('\n', 0, position)
    low = max(0, min(position - 4000, len(text) - 12000))
    excerpt = text[low:low + 12000]
    if low:
        excerpt = '…' + excerpt
    if low + 12000 < len(text):
        excerpt += '…'
    return dict(**fields, cues=cues, start=start, end=end, excerpt=excerpt,
                excerptStart=start + text.count('\n', 0, low), anchorLine=anchor_line)


def read(root, folder, docs):
    path = folder / 'studio-outline.json'
    if not path.exists():
        # Ordinary projects can navigate the director's table without a new file.
        rows = planning.director_rows(docs.get('direction', {}).get('text', ''), False)
        return dict(
            groups=[
                dict(cues=r['cues'], title=r['title'], claim=r['goal'] or r['visual'])
                for r in rows
                if r['cues']
            ]
        )
    try:
        if path.is_symlink() or path.stat().st_size > 500_000:
            raise ValueError('分段说明文件无效')
        data = json.loads(path.read_text(encoding='utf-8-sig'))
        if data['schema'] != SCHEMA or not 1 <= len(data['groups']) <= 80:
            raise ValueError('请核对分段说明版本和数量')
        low, high = data['target']
        if not (type(low) is type(high) is int and 0 < low <= high <= 86400):
            raise ValueError('目标时长应为秒数区间')
        lines = _chapter(root, data)
        groups = [_entry(g, lines) for g in data['groups']]
        ids = [cue for row in groups for cue in row['cues']]
        if len(ids) != len(set(ids)):
            raise ValueError('同一段落不能分属多个证明步骤')
        return dict(
            groups=groups,
            book=data['book'],
            chapter=data['chapter'],
            target=[low, high],
            title=str(data['title'])[:160],
            digest=planning.digest(groups),
        )
    except (ValueError, TypeError, KeyError, OSError, AttributeError) as exc:
        # A moved reference must not prevent opening, editing or saving the original board.
        return dict(groups=[], warning=f'核对 studio-outline.json。{exc}')
