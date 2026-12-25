"""Desktop adapter for the same two uploaders, delivery checks and ledger as shuyu publish."""
from argparse import Namespace
from datetime import time
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess

from PIL import Image, ImageOps

import distribution as dist
import editions
import manuscript
from storyboard import path_in
from targets import NAMES, require_target
from workspace import config, inside, project_lock


def version(path):
    return dist.cover.digest(path) if path.is_file() else 'new'


def save(path, value):
    manuscript.atomic_write(path, json.dumps(value, ensure_ascii=False, indent=2) + '\n')


def records(key):
    # The submit process holds the writer lock and atomically replaces this file.
    ledger = inside(config()['outputRoot']) / 'distribution/history.json'
    rows = dist.summary(dist.history(ledger), key)
    fields = ('id', 'platform', 'state', 'schedule', 'reason', 'receipt', 'resolution', 'collection',
              'uid', 'nickname', 'expected_uid')
    return [{k: r[k] for k in fields if k in r} for r in rows[::-1]]


def settings(key, src, path):
    saved = editions.overrides(src)
    defaults = dist.backend()
    title, text = editions.sources(src) if (src/'cover.json').is_file() else (key, '')
    form = dict(ai=saved.get('ai', True))
    for name in NAMES:
        base = defaults['platforms'][name]
        # Leave the Bili declaration to edition(), so toggling it is reversible.
        fields = editions.edition(name, base, (editions.clip(title, 80), editions.clip(text, 1950) or title), False)
        fields.pop('ai')
        form[name] = dict(time=base['time'], covers={}, **fields)
        form[name].update(saved.get(name, {}))
    accounts = dist.aliases()
    return dict(form=form, revision=version(path), accounts=accounts,
                defaultCollection=defaults['platforms']['tencent'].get('collection'),
                collectionList=dist.cached_collections(accounts.get('tencent')),
                installed=defaults['runtime_found'] and (dist.SAU/'sau_commands/distribute.py').is_file(),
                enabled=defaults.get('enabled') is True, posts=records(key))


def validate(form, selected, src):
    edits = editions.validate_overrides(form)
    for name in selected:
        spec = edits.get(name, {})
        if not {'time', 'title', 'description', 'tags'} <= spec.keys():
            raise ValueError(f'请完整填写{NAMES[name]}稿件')
        if not re.fullmatch(r'\d\d:\d\d', spec['time']):
            raise ValueError('请填写北京时间，精确到分钟')
        time.fromisoformat(spec['time'])
        editions.edition(name, dict(spec, custom_tags=True), (spec['title'], spec['description']), edits['ai'])
        covers = spec.get('covers', {})
        if not isinstance(covers, dict) or covers.keys() - editions.SIZES[name].keys():
            raise ValueError('未知封面类型')
        for relative in covers.values():
            dist.cover.local_file(src, relative)
    return edits


def import_cover(req, src):
    name, kind = req['platform'], req['kind']
    require_target(name)
    width, height = editions.SIZES[name][kind]
    file = Path(req['file'])
    if not file.is_file() or file.stat().st_size > 32*1024*1024:
        raise ValueError('请选择 32 MB 以内的本地图片')
    with Image.open(file) as im:
        picture = ImageOps.exif_transpose(im).convert('RGB')
    if picture.width*height != picture.height*width:
        raise ValueError(f'请选择与 {width} × {height} 等比例的图片')
    from io import BytesIO
    blob = BytesIO()
    picture.resize((width, height), Image.Resampling.LANCZOS).save(blob, 'PNG')
    data = blob.getvalue()
    target = path_in(src, 'publish', 'covers', hashlib.sha256(data).hexdigest()[:24]+'.png')
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.is_file():
        with target.open('xb') as f:
            f.write(data)
    return target.relative_to(src).as_posix()


def login(name, alias):
    require_target(name)
    if not isinstance(alias, str) or not re.fullmatch(r'[\w][\w.-]{0,79}', alias):
        raise ValueError('请填写本机账号别名，可使用汉字、字母、数字和下划线')
    if os.name != 'nt' or not dist.PYTHON.is_file():
        raise ValueError('请在上传工具目录用 sau login 登录并配置本地别名')
    args = [str(dist.PYTHON), '-X', 'utf8', 'sau_cli.py', name, 'login', '--account', alias]
    if name == 'tencent':
        args.append('--headed')
    # Login is an explicit user action. The QR code stays in the local interactive window.
    with project_lock(inside(config()['outputRoot'])/'distribution/.lock'):
        result = subprocess.run(args, cwd=dist.SAU, creationflags=subprocess.CREATE_NEW_CONSOLE)
        if result.returncode:
            raise ValueError('未完成登录，原账号配置已保留')
        if name == 'bilibili':
            check = dist.worker('account', dist.account_job(name, alias))
            if check['state'] != 'ready':
                raise ValueError(check['reason'])
        save(dist.HERE/'accounts.local.json', {**dist.aliases(), name: alias})
    return alias


def run(req, src, out):
    op, key = req['op'], req['id']
    path = path_in(src, 'publish', 'distribution.json')
    if op == 'posting-history':
        return records(key)
    if op == 'posting-settings':
        return settings(key, src, path)
    if op == 'posting-collections':
        return dist.refresh_collections()
    if op == 'posting-login':
        return login(req['platform'], req['alias'])
    if op == 'posting-account':
        name = req['platform']
        require_target(name)
        return dist.worker('account', dist.account_job(name))
    if op == 'posting-cover':
        with project_lock(out):
            return import_cover(req, src)
    if op == 'posting-save':
        with project_lock(out):
            if req['revision'] != version(path):
                raise ValueError('稿件已在其他位置更新，请重新载入后核对')
            save(path, validate(req['form'], NAMES, src))
            return version(path)
    if op not in ('preview', 'publish'):
        raise ValueError('未知发布操作')
    scope = req.get('scope')
    if scope != 'both':
        require_target(scope)
    platform = None if scope == 'both' else scope
    edits = validate(req['form'], [platform] if platform else NAMES, src)
    live = op == 'publish'
    if live and not req.get('review'):
        raise ValueError('请先预览并确认投稿')
    result = dist.run(Namespace(project=key, action='auto', platform=platform, date=req.get('date') or None,
                                studio=True, dry_run=not live, edits=edits, review=req.get('review')))
    if live:
        return dict(ok=result['ok'], results=result['results'])
    for job in result['jobs'].values():
        job.pop('movie')
        job['covers'] = {k: Path(v['path']).as_uri() + '?v=' + v['sha256'][:12]
                         for k, v in job['covers'].items()}
    return result
