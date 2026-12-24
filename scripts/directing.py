"""Choose shot experiments locally. Only explicit trials can endorse a particular shot."""
import argparse
from itertools import chain
import json
import re
import sys

from validation import accumulation as retro
from workspace import ROOT, inside, project_config

sys.path.insert(0, str(ROOT / 'writing'))
from manuscript import script_path, state_for

REFERENCE = '《数学漫步之旅》第二季第 3 集《非欧几何学》'


def history(root, project):
    records, skipped = [], []
    for path in retro.retro_files(root):
        source = path.relative_to(root).as_posix()
        if path.is_symlink() or not path.resolve().is_relative_to(root.resolve()):
            skipped.append({'path': source, 'errors': ['复盘文件必须在工作区内']})
            continue
        try:
            data = retro.load(path)
            errors = retro.check_retro(data)
        except (OSError, ValueError, OverflowError, RecursionError) as exc:
            errors = [str(exc)]
        if errors:
            skipped.append({'path': source, 'errors': errors})
            continue
        if data['project'] == project:
            continue
        methods = ((False, row) for row in data.get('methods', []))
        trials = ((True, row) for row in data.get('referenceTrials', []) if row.get('lesson'))
        for is_trial, entry in chain(methods, trials):
            if not isinstance(entry.get('evidence'), str) or not entry['evidence'].strip():
                continue
            change = next((entry[k] for k in ('change', 'note', 'purpose') if isinstance(entry.get(k), str)), '')
            records.append({
                'project': data['project'], 'source': source, 'example': source.startswith('examples/'),
                'method': None if is_trial else entry['id'],
                'lesson': entry['lesson'] if is_trial else None, 'at': entry['at'],
                'outcome': entry['outcome'], 'evidence': entry['evidence'],
                'change': change
            })
    return records, skipped


def suggest(root, project, text, mode='explainer'):
    lessons = retro.load(root / 'scripts/templates/lessons.json')
    records, skipped = history(root, project)
    text = text.casefold()
    titles = '\n'.join(re.findall(r'^# (.+)$', text, re.M))
    matches = {key: [word for word in row['keywords'] if word.casefold() in text]
               for key, row in lessons.items()}
    keys = [key for key in lessons if matches[key]]
    if not keys:
        keys = ['setting' if mode == 'story-animation' else 'viewpoint']
    choices = []
    for key in keys:
        row = lessons[key]
        related = [r for r in records if r['lesson'] == key or
                   (row.get('method') and r['method'] == row['method'])]
        # Keep methods as analogies. A working M08 in one film does not
        # establish that the more specific token experiment worked there.
        counts = {outcome: len({r['project'] for r in related if not r['example']
                                and r['lesson'] == key and r['outcome'] == outcome})
                  for outcome in retro.OUTCOMES}
        if counts['failed']:
            advice, priority = '先查失败片段，换一种做法再试', -1
        elif counts['unclear']:
            advice, priority = '效果待定，保留对照版', 0
        elif counts['worked']:
            advice, priority = '有作品验证，优先试拍', 1
        else:
            advice, priority = '候选试拍', 0
        choices.append({'lesson': key, 'matched': matches[key], 'title': row['title'],
                        'action': row['action'], 'check': row['check'], 'reference': row['reference'],
                        'counts': counts, 'advice': advice, 'priority': priority, 'history': related})

    def rank(choice):
        terms = choice['matched']
        return sum(word.casefold() in titles for word in terms), len(terms), choice['priority']

    choices.sort(key=rank, reverse=True)
    return {'project': project, 'lessons': choices[:3], 'skipped': skipped}


def direction(report):
    """The new director's draft gets short prompts and pointers, never old free-form notes."""
    lines = ['', '## 可试的镜头', '',
             '以下选段来自《数学漫步之旅》第二季第 3 集。按本片难点取舍，制作提示留在导演稿中。', '']
    for row in report['lessons']:
        lines.append(f"- **{row['title']}**（{row['reference']}，`{row['lesson']}`）")
        lines.append(f"  - {row['advice']}。{row['action']}")
        lines.append(f"  - {row['check']}")
        for r in sorted(row['history'], key=lambda r: retro.OUTCOMES.index(r['outcome']), reverse=True)[:3]:
            kind = '样例' if r['example'] else '同方法' if r['method'] else '作品'
            if re.fullmatch(r'[a-z0-9_/-]+/retro\.json', r['source']):
                lines.append(f"  - {kind} `{r['source']}`，{r['at'][0]:g}–{r['at'][1]:g} 秒，{r['outcome']}。")
    lines.extend(['', f"稿件更新后用 `shuyu learn {report['project']}` 重选。试拍后在本片 "
                  "`retro.json` 的 `referenceTrials` 里填入采用的 `lesson`、时间、结果和证据。", ''])
    return '\n'.join(lines)


def project_lessons(project, source, focus=None, *, root=ROOT):
    brief = source / 'BRIEF.md'
    if brief.is_symlink() or (source / '.writing.json').is_symlink():
        raise ValueError('简报和稿件登记文件必须保存在项目内')
    body = brief.read_text(encoding='utf-8-sig') if brief.is_file() else ''
    mode = 'story-animation' if re.search(r'^mode:\s*story-animation\s*$', body, re.M) else 'explainer'
    if focus:
        return suggest(root, project, focus, mode)
    # Ignore unchanged prompt lines and the generated suggestions themselves.
    boilerplate = (root / 'scripts/templates' / mode / 'BRIEF.md').read_text(encoding='utf-8')
    prompts = set(boilerplate.splitlines())
    inputs = [line for line in body.splitlines() if line not in prompts
              and not line.startswith(('制作模式：', '按 publish/SKILL.md'))]
    state = state_for(source)
    script = script_path(source, state['script'] if state else 'SCRIPT.md')
    if script.is_file():
        inputs.append(script.read_text(encoding='utf-8-sig'))
    return suggest(root, project, '\n'.join(inputs) or project, mode)


def main(argv):
    parser = argparse.ArgumentParser(prog='shuyu learn', description='按本片问题查看分镜试法、复盘结果和验收问题。只读。')
    parser.add_argument('project')
    parser.add_argument('--focus', help='只按这个镜头的难点匹配，省略时读取简报和稿件')
    args = parser.parse_args(argv)
    source = inside(project_config(args.project)['source'])
    if not source.is_dir():
        parser.error(f'Missing project source: {source}')
    print(json.dumps(project_lessons(args.project, source, args.focus), ensure_ascii=False, indent=2))
    return 0
