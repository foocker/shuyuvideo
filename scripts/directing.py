"""Choose shot experiments locally. Only explicit trials can endorse a particular shot."""
import argparse
from itertools import chain
import json
import re
import sys

from validation import accumulation as retro
from reference_library import load_registry as load_references, public_record as reference_record
from workspace import ROOT, inside, project_config

sys.path.insert(0, str(ROOT / 'writing'))
from manuscript import script_path, state_for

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


def suggest(root, project, text):
    lessons = retro.load(root / 'scripts/templates/lessons.json')
    references = load_references(root / 'docs/reference-registry.json')
    records, skipped = history(root, project)
    text = text.casefold()
    titles = '\n'.join(re.findall(r'^# (.+)$', text, re.M))
    matches = {key: [word for word in row['keywords'] if word.casefold() in text]
               for key, row in lessons.items()}
    keys = [key for key in lessons if matches[key]]
    choices = []
    for key in keys:
        row = lessons[key]
        reference = reference_record(references, row['referenceId'])
        related = [r for r in records if r['lesson'] == key or
                   (row.get('method') and r['method'] == row['method'])]
        # Local trial outcomes describe one implementation. They never qualify
        # a reference clip as a quality benchmark and do not rank suggestions.
        counts = {outcome: len({r['project'] for r in related if not r['example']
                                and r['lesson'] == key and r['outcome'] == outcome})
                  for outcome in retro.OUTCOMES}
        advice = ('已通过人工确认的质量参照，只覆盖已批准维度。' if reference['qualityBenchmark']
                  else '局部观察候选，尚未通过质量标杆审查。')
        choices.append({'lesson': key, 'matched': matches[key], 'title': row['title'],
                        'action': row['action'], 'check': row['check'], 'reference': row['reference'],
                        'implementationExamples': row.get('implementationExamples', []),
                        'referenceEvidence': reference, 'localTrialCounts': counts, 'advice': advice,
                        'history': related})

    def rank(choice):
        terms = choice['matched']
        return (sum(word.casefold() in titles for word in terms), len(terms),
                bool(choice['referenceEvidence']['qualityBenchmark']))

    choices.sort(key=rank, reverse=True)
    reason = None if choices else '没有找到明确匹配。简报或脚本形成具体问题后，用 --focus 指定镜头难点。'
    return {'project': project, 'lessons': choices[:3], 'skipped': skipped, 'reason': reason,
            'benchmarkPolicy': '仓库自产内容仅作实现和局部试拍记录，不作为质量标杆。'}


def direction(report):
    """Render evidence-scoped suggestions only after a concrete query."""
    lines = ['', '## 参考片段试法', '',
             '以下仅提供与本片问题匹配的片段观察。局部观察不代表整片质量。仓库自产作品只用于实现和试拍记录。', '']
    for row in report['lessons']:
        evidence = row['referenceEvidence']
        time = '–'.join(f'{value:g}' for value in evidence['time'])
        dims = '、'.join(evidence['approvedDimensions']) if evidence['approvedDimensions'] else '尚无批准维度'
        lines.append(f"- **{row['title']}**（{evidence['sourceTitle']}，{time} 秒，`{row['lesson']}`）")
        lines.append(f"  - 证据范围：{evidence['scope']} 支持：{'；'.join(evidence['supports'])}")
        lines.append(f"  - 标杆状态：{row['advice']} 批准维度：{dims}。不能据此推出：{'；'.join(evidence['doesNotEstablish'])}")
        lines.append(f"  - 可试操作：{row['action']}")
        if row['implementationExamples']:
            lines.append(f"  - 本地实现试作入口：{', '.join(f'`{path}`' for path in row['implementationExamples'])}。只用于技术试作，不是质量标杆。")
        lines.append(f"  - {row['check']}")
        for r in sorted(row['history'], key=lambda r: retro.OUTCOMES.index(r['outcome']), reverse=True)[:3]:
            kind = '样例' if r['example'] else '同方法' if r['method'] else '作品'
            if re.fullmatch(r'[a-z0-9_/-]+/retro\.json', r['source']):
                lines.append(f"  - 本地{kind}试拍记录 `{r['source']}`，{r['at'][0]:g}–{r['at'][1]:g} 秒，{r['outcome']}。仅供本地实现参考，不是质量标杆。")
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
        return suggest(root, project, focus)
    # Ignore unchanged prompt lines and the generated suggestions themselves.
    boilerplate = (root / 'scripts/templates' / mode / 'BRIEF.md').read_text(encoding='utf-8')
    prompts = set(boilerplate.splitlines())
    inputs = [line for line in body.splitlines() if line not in prompts
              and not line.startswith(('制作模式：', '按 publish/SKILL.md'))]
    state = state_for(source)
    script = script_path(source, state['script'] if state else 'SCRIPT.md')
    if script.is_file():
        inputs.append(script.read_text(encoding='utf-8-sig'))
    return suggest(root, project, '\n'.join(inputs) or project)


def main(argv):
    parser = argparse.ArgumentParser(prog='shuyu learn', description='按具体镜头问题查片段观察及质量标杆审核范围。只读。')
    parser.add_argument('project')
    parser.add_argument('--focus', help='按一个具体镜头难点匹配。省略时读取已有简报和稿件')
    args = parser.parse_args(argv)
    source = inside(project_config(args.project)['source'])
    if not source.is_dir():
        parser.error(f'Missing project source: {source}')
    print(json.dumps(project_lessons(args.project, source, args.focus), ensure_ascii=False, indent=2))
    return 0
