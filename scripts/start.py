"""Start a local film with a production-mode brief, before writing or animation."""
import argparse
import json
import re
import sys

from workspace import ROOT, projects
from style_library import (choices as style_choices, default_id as default_style,
                           direction_section as style_direction, resolve as resolve_style)


MODES = {'explainer': '讲解模式', 'story-animation': '无讲解模式（剧情动画）'}
STYLES = style_choices()
RESERVED = {'con', 'prn', 'aux', 'nul', *(f'com{i}' for i in range(1, 10)),
            *(f'lpt{i}' for i in range(1, 10))}


def start_film(project, mode='explainer', *, title=None, omega=None, manim='auto', narration=None, captions=None,
               style=None):
    style_spec = resolve_style(style)
    style = style_spec['id']
    if not re.fullmatch(r'[a-z0-9][a-z0-9_-]*', project) or project in RESERVED:
        raise ValueError('Project ID must use lowercase letters, digits, hyphens or underscores; not a reserved filename')
    if mode not in MODES or manim not in ('auto', 'selected', 'off'):
        raise ValueError('Invalid production mode or manim choice')
    narration = narration if narration is not None else ('off' if mode == 'story-animation' else 'voiceover')
    captions = captions if captions is not None else ('on' if mode == 'explainer' and narration == 'voiceover' else 'off')
    if narration not in ('off', 'voiceover') or captions not in ('on', 'off'):
        raise ValueError('Invalid narration or captions choice')
    if narration == 'off' and captions != 'off':
        raise ValueError('narration: off requires captions: off; object labels are independent of speech captions')
    omega = omega if omega is not None else 'off'
    if omega not in ('on', 'off'):
        raise ValueError('omega must be on or off')
    if mode == 'story-animation' and omega != 'off':
        raise ValueError('无讲解模式 requires omega: off; story characters may act, but must not present to the audience')
    title = project if title is None else title.strip()
    if not title or '\n' in title or '\r' in title:
        raise ValueError('Title must be a nonempty single line')
    if project in projects():
        raise ValueError(f'Project already registered: {project}; edit its BRIEF.md to change choices')
    film = ROOT / 'films' / project
    if not film.resolve().is_relative_to(ROOT.resolve()):
        raise ValueError('Film path escapes repository')

    # Read everything before creating the directory; never replace existing work.
    template = ROOT / 'scripts/templates' / mode
    body = (template / 'BRIEF.md').read_text(encoding='utf-8')
    direction = (template / 'DIRECTION.md').read_text(encoding='utf-8')
    if mode == 'explainer':
        if narration == 'voiceover':
            direction += ('\n## 旁白与动画\n\n'
                          '写下关键句与对应的动作。旁白交代为什么做、凭什么推出下一步。'
                          '把指代落到能看见的对象上，用实测词时间标出动作、落定和留给观察的区间。\n')
        else:
            direction += '\n关闭旁白时，用连续动作和必要标注交代条件、推理和结论。\n'
        if omega == 'on':
            direction += '\n## Omega\n\n注明正文出镜时机、指向的对象和退出时机，检查遮挡。\n'
    direction += style_direction(style_spec)
    direction += ('\n## 参考片段与质量标杆\n\n'
                  '新项目创建时不预填历史镜头建议。先明确本片解释难点、形成简报或脚本，再运行 '
                  f'`shuyu learn {project} --focus "具体镜头难点"` 查询片段。结果区分局部观察和质量标杆，并显示证据范围与未能证明的内容。'
                  '仓库自产作品、示例和技术测试永不作为质量标杆。用户学习视频可进入候选池，只有经过人类审核并按视觉、叙事、解释清晰度、节奏或声音明确批准的片段，才可在对应维度作为质量参照。\n')
    direction += ('\n## 角色素材触发\n\n'
                  '先查 `character/registry.json` 和 `character/AGENTS.md`。从 BRIEF、SCRIPT、mathematics、DIRECTION '
                  '及分镜识别人名、数学主题和动作需求。人名命中时优先复用十二个 ink-ball profile（九位历史数学家和三个概念拟人）。未命中时按数学元素选用六个通用参数化原型，'
                  '命中历史人物 profile 时用对应 factory 和 design，概念拟人只在明确选择时用。未命中时先匹配数学元素和通用原型。把本片实际姓名、design、element、driver 和依据写入 `assets/characters.json`，不把通用原型写成历史肖像。'
                  '动作统一走 `ShuyuMathActor` 与 `ShuyuActorMotion`，讲解用 `actor.play`，走位用 `walk`，全身动作用 '
                  '`actor.dance`，参考视频用 `actor.landmarks`，脚部接管时用 `ShuyuMathFeet.fit`。先用 '
                  '`python character/library.py --topic "..." --person "..." --motion present` 做确定性选择，'
                  '再在镜头代码中实现并检查接触点、支撑脚、遮挡和动作窗口。\n')
    sound_choice = ('零人声、零台词；按镜头时钟编排音乐与非人声音效。' if narration == 'off'
                    else ('按显式 narration: voiceover 选择制作画外音剧情变体；' if mode == 'story-animation'
                          else '保留画外配音；') + f'配音字幕为 {captions}。')
    brief = (f'---\nmode: {mode}\nstyle: {style}\nomega: "{omega}"\nmanim: {manim}\n'
             f'narration: "{narration}"\ncaptions: "{captions}"\n---\n\n# {title}\n\n'
             f'制作模式：{MODES[mode]}。{sound_choice}\n\n' + body)
    film.parent.mkdir(parents=True, exist_ok=True)
    film.mkdir(exist_ok=False)
    brief += (f'\n## 成片分发\n\n按 publish/SKILL.md 准备本片 publish/distribution.json，'
              f'核对生成内容声明、B 站和视频号的文案、封面与时间。用 shuyu publish preview {project} 检查。'
              f'正式交付时由代理执行 shuyu publish auto {project}，同一份成片分别定时投稿。\n')
    (film / 'BRIEF.md').write_text(brief, encoding='utf-8')
    (film / 'DIRECTION.md').write_text(direction, encoding='utf-8')
    if mode == 'explainer' and narration == 'voiceover':
        (film / 'SCRIPT.md').write_text(f'# {title}\n\n', encoding='utf-8')
    (film / 'package.json').write_text(json.dumps(
        {'name': project, 'private': True},
        ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return {'project': project, 'source': film.relative_to(ROOT).as_posix(), 'mode': mode, 'style': style,
            'referenceSuggestions': 'deferred-until-concrete-focus',
            'omega': omega, 'manim': manim, 'narration': narration, 'captions': captions,
            'next': '完善 BRIEF.md 与 DIRECTION.md，按所选模式完成分镜、声音及 index.html 后再 prepare/check/render；此命令仅创建制作起点。'}


def main(argv=None):
    parser = argparse.ArgumentParser(description='创建本地影片的简报与导演稿，选择讲解或无讲解模式。')
    parser.add_argument('project', help='new film ID, e.g. geometry-adventure')
    parser.add_argument('--mode', choices=MODES, help='默认 explainer 讲解，story-animation 为无讲解剧情动画')
    parser.add_argument('--title')
    parser.add_argument('--style', choices=STYLES, default=default_style(),
                        help='visual style id, display name, or registered alias')
    parser.add_argument('--omega', choices=('on', 'off'), help='讲解角色默认关闭，讲解片可用 --omega on 启用')
    parser.add_argument('--manim', choices=('auto', 'selected', 'off'), default='auto')
    parser.add_argument('--narration', choices=('off', 'voiceover'),
                        help='story-animation 默认 off（零人声、零台词）；voiceover 仅用于明确要求的配音变体')
    parser.add_argument('--captions', choices=('on', 'off'),
                        help='讲解配音默认 on；剧情动画默认 off；narration off 时必须 off')
    args = parser.parse_args(argv)
    if args.mode is None and sys.stdin.isatty():
        print('1. 讲解模式（默认）：动画与旁白共同讲解，Omega 默认关闭\n'
              '2. 无讲解模式：零人声、零台词、无配音字幕；故事、动作、音乐与音效驱动')
        try:
            choice = input('选择制作模式 [1/2，回车选 1]：').strip() or '1'
        except EOFError:
            parser.error('未选择模式；可使用 --mode 指定')
        args.mode = {'1': 'explainer', '2': 'story-animation'}.get(choice, choice)
        if args.mode not in MODES:
            parser.error('请选择 1 或 2，或使用 --mode 指定')
    try:
        result = start_film(args.project, args.mode or 'explainer', title=args.title, omega=args.omega,
                            manim=args.manim, narration=args.narration, captions=args.captions, style=args.style)
    except (ValueError, OSError) as exc:
        parser.error(str(exc))
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    raise SystemExit(main())
