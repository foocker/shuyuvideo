"""One checked delivery, one Shanghai date, independently recorded submissions."""
from datetime import date, datetime, time, timedelta, timezone
from html import escape
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import uuid

import production as cover
from editions import artwork, edition, overrides, read, sources, validate_overrides
from targets import NAMES, active, require_target
from workspace import ROOT, inside, config, output_dir, project_lock

SHANGHAI = timezone(timedelta(hours=8), 'Asia/Shanghai')
HERE = Path(__file__).resolve().parent
BACKEND = HERE / 'backends/social-auto-upload.json'
SAU = ROOT.parent / 'social-auto-upload'
PYTHON = SAU / '.venv' / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
LEAD = {'bilibili': 4, 'tencent': 2}
RESERVED = {'sending', 'uncertain', 'submitted'}


def now():
    return datetime.now(SHANGHAI)


def aliases():
    local = HERE / 'accounts.local.json'
    return active(read(local)) if local.is_file() else {}


def backend():
    settings = read(BACKEND)
    return {**settings, 'platforms': active(settings['platforms']), 'runtime_found': PYTHON.is_file(),
            'accounts_configured': [n for n, alias in aliases().items() if alias]}


def account(name):
    value = aliases().get(name)
    if not isinstance(value, str) or not re.fullmatch(r'[\w.-]+', value) or value in ('.', '..'):
        raise ValueError(f'{name} 请先在 publish/accounts.local.json 指定本地登录别名')
    return value


def account_job(name, alias=None):
    job = {'platform': name, 'account': alias or account(name)}
    if name == 'bilibili':
        path = HERE / 'profiles.local.json'
        profile = read(path).get(name) if path.is_file() else None
        homepage = profile.get('homepage') if isinstance(profile, dict) else None
        match = re.fullmatch(r'https://space\.bilibili\.com/([1-9][0-9]{0,19})/?', str(homepage))
        if not match:
            raise ValueError('请先在 publish/profiles.local.json 设置 B 站个人主页以锁定投稿 UID')
        job['expected_uid'] = match[1]
    return job


def collection_cache():
    return inside(Path(config()['outputRoot']) / 'distribution/tencent-collections.json')


def valid_names(names):
    return isinstance(names, list) and all(isinstance(n, str) and n.strip() for n in names)


def cached_collections(alias):
    path = collection_cache()
    if alias and path.is_file():
        try:
            cache = read(path)
            if (isinstance(cache, dict) and cache.get('account') == alias
                    and isinstance(cache.get('updated'), str) and valid_names(cache.get('collections'))):
                return cache
        except (OSError, ValueError):
            pass  # A missing or unreadable cache must not prevent offline editing.
    return None


def refresh_collections():
    path = collection_cache()
    with project_lock(path.parent / '.lock'):
        alias = account('tencent')
        report = worker('collections', {'platform': 'tencent', 'account': alias})
        names = report.get('collections')
        if report.get('state') != 'ready' or not valid_names(names):
            raise ValueError(report.get('reason') or '请更新视频号上传工具后刷新合集')
        if account('tencent') != alias:
            raise ValueError('视频号账号已更换，请重新刷新合集')
        result = dict(account=alias, collections=names, updated=now().isoformat())
        cover.write_json(path, result)
        return result


def choose_date(settings, current, occupied, requested=None):
    """Roll the whole batch forward. Allow an extra hour to upload the movie."""
    start = date.fromisoformat(requested) if requested else current.date()
    if current.tzinfo is None:
        raise ValueError('排期缺少时区')
    slots = {}
    for name, spec in settings.items():
        require_target(name)
        if not isinstance(spec['time'], str) or not re.fullmatch(r'\d\d:\d\d', spec['time']):
            raise ValueError(f'{name} 时间必须为 HH:MM')
        slots[name] = time.fromisoformat(spec['time'])
    for offset in range(1 if requested else 7):
        day = start + timedelta(days=offset)
        times = {k: datetime.combine(day, t, SHANGHAI) for k, t in slots.items()}
        if all(t > current + timedelta(hours=LEAD[k]+1) and t < current + timedelta(days=7)
               and (k, account(k), t.isoformat()) not in occupied for k, t in times.items()):
            return times
    raise ValueError('该排期时间不足、已占用或超出未来七天。可省略 --date 自动顺延')


def preview_page(plan, target):
    cards = []
    for name, job in plan['jobs'].items():
        images = ''.join(f'<img alt="{k}" src="{name}/{k}.jpg">' for k in job['covers'])
        tags = ' '.join(f'<span>#{escape(t)}</span>' for t in job['tags'])
        note = {'bilibili': f'分区 {job.get("tid")}', 'tencent': f'短标题　{job.get("short_title")}'}[name]
        declaration = ('简介披露 AI 生成' if name == 'bilibili' else '含 AI 生成内容') if job['ai'] else '不添加 AI 标注'
        if name == 'tencent':
            declaration += ' · 合集 ' + (job.get('collection') or '不加入合集')
        else:
            note += ' · 目标 UID ' + job['expected_uid']
        cards.append(f'<article><header>{NAMES[name]} <b>{job["schedule"][11:16]}</b></header>'
                     f'<small>{escape(job["account"])} · {escape(note)}</small><figure>{images}</figure>'
                     f'<h2>{escape(job["title"])}</h2><p>{escape(job["description"])}</p>'
                     f'<footer>{tags}</footer><small>{escape(declaration)}</small></article>')
    page = """<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>数语 · 分发预览</title>
<style>body{margin:5vw;background:#f5f3ec;color:#183b36;font:16px/1.65 system-ui,sans-serif}
main{max-width:1440px;margin:auto}section{display:grid;gap:20px;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr))}
article{background:#fffefa;border:1px solid #dedfd7;border-radius:16px;padding:24px;overflow-wrap:anywhere}
header{font-weight:700;font-size:21px}b{float:right;color:#b44932;font-variant-numeric:tabular-nums}
small{color:#62746e}figure{display:flex;gap:8px;align-items:center;margin:20px 0;height:270px}
img{min-width:0;width:100%;height:100%;object-fit:contain}h2{font-size:20px}
p{white-space:pre-wrap}footer{color:#267060;margin-bottom:16px}footer span{display:inline-block}
section{align-items:start}h1{line-height:1.2;margin:14px 0 32px}</style>
<main><strong>数语　/　分发预览　·　北京时间　""" + plan['date'] + '</strong><h1>' + escape(plan['title'])
    page += '</h1><section>' + ''.join(cards) + '</section><p>排期预览，投稿进度以发布记录为准。</p></main></html>'
    (target / 'index.html').write_text(page, encoding='utf-8')


def build_plan(project, delivery, media, names, target, occupied, requested=None, *, edits=None):
    for name in names:
        require_target(name)
    defaults = read(BACKEND)['platforms']
    edits = overrides(media['source']) if edits is None else validate_overrides(edits)
    copy = sources(media['source'])
    settings = {n: {**defaults[n], **edits.get(n, {}), 'custom_tags': 'tags' in edits.get(n, {})}
                for n in names}
    slots = choose_date(settings, now(), occupied, requested)
    jobs = {}
    for name, spec in settings.items():
        jobs[name] = dict(**account_job(name), schedule=slots[name].isoformat(),
                          movie=str(media['movie']), sha256=delivery['video']['sha256'],
                          **edition(name, spec, copy, edits['ai']),
                          covers=artwork(name, media, target / name, spec.get('covers', {})))
    plan = {'project': project, 'title': copy[0], 'date': next(iter(slots.values())).date().isoformat(),
            'source_cover': delivery['cover']['sha256'], 'jobs': jobs}
    cover.write_json(target / 'plan.json', plan)
    preview_page(plan, target)
    return plan


def review_id(plan, prior):
    """The same approved content may live in a different submission directory."""
    jobs = {n: {**job, 'covers': {k: c['sha256'] for k, c in job['covers'].items()}}
            for n, job in plan['jobs'].items()}
    snapshot = {**plan, 'jobs': jobs, 'prior': prior}
    return hashlib.sha256(json.dumps(snapshot, sort_keys=True).encode()).hexdigest()


def worker(action, job):
    """No shell, secrets or browser output in plans, logs or error responses."""
    require_target(job['platform'])
    if not PYTHON.is_file():
        return {'state': 'blocked', 'reason': '缺少 social-auto-upload 虚拟环境'}
    if job['platform'] == 'bilibili' and action == 'submit':
        # Older workers ignore expected_uid. Never give one a live submission.
        status = worker('account', {k: job[k] for k in ('platform', 'account', 'expected_uid')})
        if status['state'] != 'ready':
            return status
    try:
        proc = subprocess.run([str(PYTHON), '-X', 'utf8', '-m', 'sau_commands.distribute', action],
                              input=json.dumps(job, ensure_ascii=False), cwd=SAU, capture_output=True,
                              encoding='utf-8', errors='replace', timeout=4500 if action == 'submit' else 120)
        status = next(line[7:] for line in reversed(proc.stdout.splitlines()) if line.startswith('SHUYU: '))
        report = json.loads(status)
        if proc.returncode == 0 and report.get('state') == ('submitted' if action == 'submit' else 'ready'):
            if job['platform'] == 'bilibili':
                field = 'expected_uid' if action == 'validate' else 'uid'
                if not job.get('expected_uid') or report.get(field) != job['expected_uid']:
                    return {'state': 'uncertain' if action == 'submit' else 'blocked',
                            'reason': '上传工具未确认目标 UID，请核对账号和上传工具版本'}
            return report
        if report.get('state') == 'blocked' or (action == 'submit' and report.get('state') == 'uncertain'):
            return report
    except OSError:
        return {'state': 'blocked', 'reason': '无法启动上传进程'}
    except (subprocess.TimeoutExpired, StopIteration, ValueError):
        pass
    return {'state': 'uncertain' if action == 'submit' else 'blocked',
            'reason': '上传进程超时或未返回可靠结果，请检查平台和本地日志'}


def history(path):
    records = read(path) if path.exists() else []
    if not isinstance(records, list) or any(not isinstance(r, dict) or
            not {'project', 'platform', 'account', 'sha256', 'state', 'schedule', 'id'} <= r.keys()
            or r['state'] not in RESERVED | {'blocked', 'not_submitted'} for r in records):
        raise ValueError('发布记录格式错误，请先恢复记录，避免重复投稿')
    return records


def summary(records, project):
    return [r for r in records if r['project'] == project and r['platform'] in NAMES]


def attempt(job, project, target, ledger, records):
    name = job['platform']
    require_target(name)
    result = {'id': uuid.uuid4().hex, 'project': project, 'started': now().isoformat(),
              'plan': str(target / 'plan.json'), 'state': 'sending',
              **{k: job[k] for k in ('platform', 'account', 'sha256', 'schedule')}}
    if name == 'tencent':
        result['collection'] = job.get('collection')
    elif name == 'bilibili':
        result['expected_uid'] = job.get('expected_uid')
    records.append(result)
    cover.write_json(ledger, records)  # Durable reservation before anything can leave the machine.
    try:
        intact = (cover.digest(job['movie']) == job['sha256'] and
                  all(cover.digest(v['path']) == v['sha256'] for v in job['covers'].values()))
    except OSError:
        intact = False
    if datetime.fromisoformat(job['schedule']) <= now() + timedelta(hours=LEAD[name]):
        report = {'state': 'blocked', 'reason': '排期窗口不足，重新安排'}
    elif not intact:
        report = {'state': 'blocked', 'reason': '成片或封面在投稿前发生变化'}
    else:
        print(f'{NAMES[name]} · {job["schedule"]} · 正在提交', file=sys.stderr, flush=True)
        report = worker('submit', job)
    result.update(report, finished=now().isoformat())
    cover.write_json(ledger, records)
    return report


def run(args):
    action = args.action
    if action == 'collections':
        return {'ok': True, **refresh_collections()}
    names = list(NAMES)
    if getattr(args, 'platform', None) is not None:
        require_target(args.platform)
        names = [args.platform]
    if action == 'accounts':
        results = {n: worker('account', account_job(n)) for n in names}
        return {'ok': all(r['state'] == 'ready' for r in results.values()), 'accounts': results}
    project = args.project
    directory = inside(Path(config()['outputRoot']) / 'distribution')
    ledger = directory / 'history.json'
    base = output_dir(project)
    with project_lock(base), project_lock(directory / '.lock'):
        records = history(ledger)
        if action == 'history':
            return {'ok': True, 'records': summary(records, project)}
        if action == 'resolve':
            if not args.attempt or not args.outcome or not args.note.strip():
                raise ValueError('核对平台结果后提供 --attempt、--outcome 和 --note')
            item = next((r for r in summary(records, project) if r['id'] == args.attempt), None)
            if not item or item['state'] not in ('uncertain', 'sending'):
                raise ValueError('只能核对同一作品中结果未知的投稿')
            item.update(state=args.outcome, resolution=args.note, resolved_at=now().isoformat())
            cover.write_json(ledger, records)
            return {'ok': True, 'record': item}
        media = cover.paths(project)
        if not media['source'].is_relative_to(ROOT / 'films'):
            raise ValueError('自动分发仅处理 films 下的成片，不投稿示例或测试素材')
        delivery = cover.check_delivery(project)
        if delivery['measurements'].get('ok') is not True:
            raise ValueError('成片交付检查未通过')
        reserved = [r for r in records if r['platform'] in NAMES and r['state'] in RESERVED]
        occupied = {(r['platform'], r['account'], r['schedule']) for r in reserved}
        results = {}
        dry_run = action == 'auto' and getattr(args, 'dry_run', False)
        live = action == 'auto' and not dry_run
        studio = getattr(args, 'studio', False)
        if live or studio:
            if live and read(BACKEND).get('enabled') is not True:
                raise ValueError('分发后端已停用')
            for n in names:
                dest = account_job(n)
                prior = next((r for r in reversed(reserved) if r['sha256'] == delivery['video']['sha256']
                              and r['platform'] == n and (r['account'] == dest['account'] or
                              (n == 'bilibili' and r.get('expected_uid') == dest['expected_uid']))), None)
                if prior:
                    results[n] = {'state': 'skipped' if prior['state'] == 'submitted' else 'uncertain',
                                  'prior': prior['id'], 'schedule': prior['schedule'],
                                  **{k: prior[k] for k in ('uid', 'nickname', 'receipt') if k in prior}}
            if not studio:
                names = [n for n in names if n not in results]
        if names:
            folder = now().strftime('%Y%m%d-%H%M%S-') + uuid.uuid4().hex[:8] if live else 'preview'
            if studio and not live:
                folder = 'studio-preview'
            target = output_dir(project, 'publish', 'distribution', folder)
            plan = build_plan(project, delivery, media, names, target, occupied, args.date,
                              edits=getattr(args, 'edits', None))
            if studio:
                token = review_id(plan, results)
                if live and getattr(args, 'review', None) != token:
                    raise ValueError('成片、账号、稿件、排期或投稿记录有变化。请重新预览确认。')
                if not live:
                    checks = {n: results[n] if n in results else worker('validate', j)
                              for n, j in plan['jobs'].items()}
                    return dict(review=token, jobs=plan['jobs'], checks=checks, date=plan['date'],
                                enabled=read(BACKEND).get('enabled') is True)
            if not live:
                checks = {n: worker('validate', j) for n, j in plan['jobs'].items()} if dry_run else {}
                return {'ok': all(c['state'] == 'ready' for c in checks.values()),
                        'state': 'dry_run' if dry_run else 'preview', 'checks': checks, 'page': str(target / 'index.html'),
                        'plan': str(target / 'plan.json'), 'date': plan['date'], 'platforms': names}
            for name, job in plan['jobs'].items():
                if name in results:
                    continue
                results[name] = attempt(job, project, target, ledger, records)
                results[name]['schedule'] = job['schedule']
        return {'ok': all(r['state'] in ('submitted', 'skipped') for r in results.values()),
                'results': results, 'history': str(ledger)}
