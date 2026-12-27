"""Repository entry point: one environment, project registry and output root."""
import argparse
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import uuid

from build_sync import SOURCE_MANIFEST, sync_sources
from bundle_assets import generated_assets
from workspace import project_lock, ROOT, config, inside, output_dir, projects, project_config, python_path, hyperframes_version

sys.path.insert(0, str(ROOT / 'writing'))
from manuscript import check_if_managed, check_prepared


def invoke(command, **kwargs):
    return subprocess.run([str(x) for x in command], cwd=kwargs.pop('cwd', ROOT), check=True, **kwargs)


def prepare_project(project, *, verify=False):
    record = project_config(project)
    if record.get('engine') == 'manim':
        raise ValueError('Use shuyu math prepare/run --project <id> for Manim projects')
    source = inside(record['source'])
    check_if_managed(source)
    if record.get('build'):
        invoke([sys.executable, '-X', 'utf8', inside(record['build'])])
        check_prepared(source, output_dir(project))
        return output_dir(project)
    destination = output_dir(project, 'project', create=True)
    aliases = record.get('fonts', {})
    stats = sync_sources(source, destination, project, verify=verify, generated=generated_assets(aliases))
    print('source sync: {copied} copied, {reused} reused, {removed} removed'.format(**stats), file=sys.stderr)
    invoke([sys.executable, '-X', 'utf8', ROOT / 'scripts/prepare-film.py', destination])
    from font_assets import build_subset
    if aliases:
        text = ''.join(p.read_text(encoding='utf-8') for suffix in ('*.html', '*.js')
                       for p in source.rglob(suffix) if 'vendor' not in p.parts)
        for name, font in aliases.items():
            build_subset(font, text, destination / f'assets/fonts/{name}.woff2')
    check_prepared(source, destination)
    return destination


def layout_report():
    cfg = config()
    errors, aliases = [], []
    for old, new in cfg.get('legacyOutputAliases', {}).items():
        path = ROOT / old
        if path.exists() and path.resolve() == inside(new):
            aliases.append({'path': old, 'target': new})
        elif path.exists():
            errors.append(f'Legacy output has independent storage: {old}')
    for module in ('motion', 'math', 'character', 'brand', 'sound', 'writing', 'cover', 'publish', 'examples'):
        for parent, dirs, files in os.walk(ROOT / module, followlinks=False):
            for name in list(dirs):
                path = Path(parent) / name
                if name in ('node_modules', '.venv', 'output', 'out', 'renders', 'runs'):
                    if any(path.iterdir()):
                        errors.append(f'Module owns generated/dependency directory: {path.relative_to(ROOT)}')
                    dirs.remove(name)
                elif name in ('.hyperframes', '__pycache__', '.pytest_cache'):
                    dirs.remove(name)
    return {'ok': not errors, 'errors': errors, 'python': python_path().relative_to(ROOT).as_posix(),
            'dependencyManifests': ['package.json', 'package-lock.json', 'requirements.txt', 'requirements-math.txt', 'requirements-dev.txt', 'requirements-asr.txt'],
            'outputs': cfg['outputRoot'], 'fontRegistry': cfg['fonts'],
            'fontCache': cfg['cacheRoot'] + '/fonts', 'legacyAliases': aliases}


def setup(args):
    target = python_path()
    if not target.is_file():
        invoke([sys.executable, '-m', 'venv', target.parent.parent])
    requirements = 'requirements-math.txt' if '--math' in args else 'requirements.txt'
    invoke([target, '-m', 'pip', 'install', '-r', ROOT / requirements])
    if '--dev' in args:
        invoke([target, '-m', 'pip', 'install', '-r', ROOT / 'requirements-dev.txt'])
    invoke([shutil.which('npm') or 'npm', 'ci', '--no-audit', '--no-fund'])
    return 0


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    target = python_path()
    # npm, PowerShell and direct Python invocations all converge here.
    if target.is_file() and Path(sys.prefix).resolve() != target.parent.parent.resolve():
        return subprocess.call([str(target), '-X', 'utf8', str(Path(__file__).resolve()), *argv], cwd=ROOT)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['setup', 'start', 'learn', 'character', 'list', 'layout', 'doctor', 'test', 'math', 'writing', 'listen', 'cover', 'deliver', 'publish', 'validate',
                                         'prepare', 'draft', 'render', 'check', 'snapshot', 'preview', 'status',
                                         'timeline', 'music', 'remix', 'revoice', 'exec'])
    parser.add_argument('args', nargs=argparse.REMAINDER)
    opts = parser.parse_args(argv)
    args = opts.args
    if opts.command == 'setup':
        return setup(args)
    if opts.command == 'start':
        from start import main as start_main
        return start_main(args)
    if opts.command == 'learn':
        from directing import main as learn_main
        return learn_main(args)
    if opts.command == 'character':
        sys.path.insert(0, str(ROOT / 'character'))
        from library import main as character_main
        return character_main(args)
    if opts.command == 'status':
        if len(args) != 1:
            parser.error('Use shuyu status <project>')
        from project_status import inspect_project
        report = inspect_project(args[0])
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return int(bool(report['errors']))
    if opts.command == 'timeline':
        import film_clock
        options = argparse.ArgumentParser(prog='shuyu timeline')
        options.add_argument('project')
        options.add_argument('--json', action='store_true')
        params = options.parse_args(args)
        record = project_config(params.project)
        folder = (output_dir(params.project) if record.get('build') else inside(record['source']))
        clock = film_clock.resolve(folder)
        if params.json:
            print(json.dumps(clock, ensure_ascii=False, indent=2))
        else:
            for shot in clock['shots']:
                print(f"{shot['index']:02}  {shot['start']:8.3f}–{shot['end']:8.3f}  "
                      f"{shot['id']}  {shot.get('action', shot.get('subject', ''))}")
        return 0
    if opts.command == 'music':
        from music_library import main as music_main
        return music_main(args)
    if opts.command == 'remix':
        sys.path[:0] = [str(ROOT / 'sound'), str(ROOT / 'cover')]
        from remix import main as remix_main
        return remix_main(args)
    if opts.command == 'revoice':
        sys.path[:0] = [str(ROOT / 'sound'), str(ROOT / 'cover')]
        from revoice import main as revoice_main
        return revoice_main(args)
    if opts.command in ('list', 'layout'):
        report = layout_report() if opts.command == 'layout' else [
            {'id': key, **value, 'output': str(output_dir(key).relative_to(ROOT))}
            for key, value in projects().items()]
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0 if opts.command == 'list' or report['ok'] else 1
    if opts.command == 'doctor':
        invoke([sys.executable, ROOT / 'scripts/doctor.py', *args])
    elif opts.command == 'test':
        invoke([sys.executable, '-m', 'unittest', 'discover', '-s', 'tests', '-v'])
        if '--math' in args:
            temporary = output_dir('verification', 'math-tests', create=True) / uuid.uuid4().hex
            invoke([sys.executable, '-m', 'pytest', '-c', 'math/pytest.ini', 'math/tests', '--basetemp', temporary,
                    '-o', 'cache_dir=' + str(output_dir('verification', 'pytest-cache'))])
    elif opts.command == 'math':
        invoke([sys.executable, '-X', 'utf8', ROOT / 'math/shuyu_astra.py', *args])
    elif opts.command == 'writing':
        from manuscript import main as writing_main
        return writing_main(args)
    elif opts.command == 'listen':
        if not args:
            parser.error('listen requires a project ID; use shuyu list')
        project = args[0]
        source = inside(project_config(project)['source'])
        if not (source / 'voice-timings.json').is_file():
            source = output_dir(project, 'project')
        output = output_dir(project, 'reports', 'voice-review')
        invoke([sys.executable, '-X', 'utf8', ROOT / 'sound/listen.py', source,
                '--output', output, *args[1:]])
    elif opts.command == 'publish':
        sys.path.insert(0, str(ROOT / 'publish'))
        from publishing import main as publish_main
        return publish_main(args)
    elif opts.command in ('cover', 'deliver'):
        sys.path.insert(0, str(ROOT / 'cover'))
        from production import main as cover_main, delivery_main
        return cover_main(args) if opts.command == 'cover' else delivery_main(args)
    elif opts.command == 'validate':
        if args[:1] == ['screen']:
            invoke([sys.executable, '-X', 'utf8', ROOT / 'scripts/validation/screen_text.py', *args[1:]])
        elif args[:1] == ['compare']:
            invoke([sys.executable, '-X', 'utf8', ROOT / 'scripts/validation/compare.py', *args[1:]])
        elif args[:1] and args[0] in ('defects', 'retro', 'summary', 'reuse'):
            invoke([sys.executable, '-X', 'utf8', ROOT / 'scripts/validation/accumulation.py', *args])
        else:
            invoke([sys.executable, '-X', 'utf8', ROOT / 'scripts/validation/validate.py', *args])
    elif opts.command == 'exec':
        if not args:
            parser.error('exec requires a repository script path')
        script = inside(args[0])
        invoke([sys.executable, '-X', 'utf8', script, *args[1:]])
    else:
        if not args:
            parser.error('Provide a project ID; use shuyu list')
        project, extra = args[0], args[1:]
        record = project_config(project)
        with project_lock(output_dir(project, create=True)):
            return build_command(opts.command, project, record, extra)
    return 0


def draft(project, directory, command, extra):
    """Keep quick review clips separate from accepted full-length renders."""
    import intro
    sys.path.insert(0, str(ROOT / 'scripts/validation'))
    from render_check import composition, expects_audio
    parser = argparse.ArgumentParser(prog=f'shuyu draft {project}')
    part = parser.add_mutually_exclusive_group()
    part.add_argument('--range', metavar='START:END', help='Body time in seconds, e.g. 12.5:17')
    part.add_argument('--scene', help='Shot ID or one-based index from shuyu timeline')
    parser.add_argument('--pad', type=float, default=0, help='Context in seconds around the shot')
    parser.add_argument('--fps', type=int, choices=(24, 25, 30, 60), default=24)
    opts = parser.parse_args(extra)
    if opts.scene is not None:
        import film_clock
        a, b = film_clock.select(film_clock.resolve(directory), opts.scene, opts.pad)
        opts.range = f'{a}:{b}'
    elif opts.pad:
        parser.error('--pad requires --scene')
    _, _, duration = composition(directory)
    options = ['--quality', 'draft', '--fps', str(opts.fps)]
    label = 'full'
    if opts.range is not None:
        try:
            start, end = map(float, opts.range.split(':'))
        except ValueError:
            parser.error('Expected --range START:END in seconds')
        if not (0 <= start < end and math.isfinite(end)) or (duration is not None and end > duration + .001):
            parser.error('Range must be positive and within the composition')
        options += ['--start', str(start), '--end', str(end)]
        duration = end - start
        label = f'{start:.3f}-{end:.3f}'
    folder = output_dir(project, 'reports', 'drafts', create=True)
    target = folder / f'{project}-{label}-{opts.fps}fps.mp4'
    with TemporaryDirectory(dir=folder) as temp:
        movie = Path(temp) / target.name
        invoke([*command, '--output', str(movie), *options], cwd=directory)
        info = intro.probe(movie)
        if duration is not None and abs(info['duration'] - duration) > .1:
            raise ValueError(f"Unexpected draft length: {info['duration']}s, expected {duration}s")
        if expects_audio(directory) and not info['audio']:
            raise ValueError('Draft is missing the project soundtrack')
        movie.replace(target)
    print(target)
    return 0


def render(project, record, directory, command, extra):
    import intro
    import production as cover
    import release
    sys.path.insert(0, str(ROOT / 'sound'))
    sys.path.insert(0, str(ROOT / 'scripts/validation'))
    from audio_state import validate_mix_state
    from render_check import composition, frame_rate
    validate_mix_state(directory)
    choice = True if '--intro' in extra else False if '--no-intro' in extra else None
    extra = [x for x in extra if x not in ('--intro', '--no-intro')]
    with_intro = intro.wanted(project, choice)
    fps = composition(directory)[1]
    for i, arg in enumerate(extra):
        if arg in ('--fps', '-f') and i + 1 < len(extra):
            fps = frame_rate(extra[i + 1])
        elif arg.startswith(('--fps=', '-f=')):
            fps = frame_rate(arg.split('=', 1)[1])
    files = cover.paths(project)
    with release.stage(files) as pending:
        movie = pending['movie']
        body = movie.with_name(movie.stem + '-body.mp4') if with_intro else movie
        invoke([*command, '--output', str(body), '--quality', 'delivery', *extra], cwd=directory)
        seconds = intro.join(intro.intro_file(), body, movie) if with_intro else 0
        report = pending['report'].with_name('render-check.json')
        result = subprocess.call([sys.executable, '-X', 'utf8', ROOT / 'scripts/validation/render_check.py',
                                  movie, '--project', directory, '--intro-seconds', str(seconds),
                                  '--fps', str(fps), '--report', report], cwd=ROOT)
        if result:
            if report.exists():
                failed = files['report'].with_name('render-failed.json')
                failed.parent.mkdir(parents=True, exist_ok=True)
                report.replace(failed)
            return result
        measurement = json.loads(report.read_text(encoding='utf-8'))
        if not measurement.get('ok') or not movie.is_file() or not movie.stat().st_size:
            raise ValueError('Missing or invalid render output')
        measurement['video'] = (files['movie'].relative_to(ROOT).as_posix()
                                if files['movie'].is_relative_to(ROOT) else files['movie'].name)
        cover.write_json(report, measurement)
        if cover.required(record):
            cover.build(project, files=pending)
            cover.package_delivery(project, measurement, files=pending)
        release.publish(files, pending, 'render', [report, body] if with_intro else [report])
    print(f"video: {files['movie']}" + (f" | cover: {files['cover']}" if cover.required(record) else ''))
    return 0


def build_command(action, project, record, extra):
    if action == 'render':
        sys.path.insert(0, str(ROOT / 'cover'))
        import production as cover
        if any(x in ('-o', '--output') or x.startswith(('--output=', '-o=')) for x in extra):
            raise ValueError('Render output is managed by the workspace; change the video name in workspace.json')
        if any(x.split('=', 1)[0] in ('--start', '--end', '--range') for x in extra):
            raise ValueError(f'For a partial render use shuyu draft {project} --range START:END')
        if cover.required(record):
            cover.preflight(project)
    directory = prepare_project(project, verify='--verify' in extra and action == 'prepare')
    if action == 'prepare':
        print(directory)
        return 0
    command = [shutil.which('npx') or 'npx', '--yes',
               '--registry=https://registry.npmjs.org', f'hyperframes@{hyperframes_version(project)}',
               'render' if action == 'draft' else action]
    if action == 'draft':
        return draft(project, directory, command, extra)
    if action == 'render':
        return render(project, record, directory, command, extra)
    if action == 'snapshot':
        command += ['--output', str(output_dir(project, 'reports', 'snapshots', create=True))]
    elif action == 'check':
        command += ['--json']
    elif action == 'preview':
        command += ['--background']
    if action == 'check':
        # HyperFrames exits non-zero on failed checks; keep its report either way.
        result = subprocess.run([str(x) for x in (*command, *extra)], cwd=directory,
                                stdout=subprocess.PIPE, text=True, encoding='utf-8')
        reports = output_dir(project, 'reports', create=True)
        report = reports / 'check.json'
        report.write_text(result.stdout, encoding='utf-8')
        try:
            ok = result.returncode == 0 and json.loads(result.stdout).get('ok') is True
        except json.JSONDecodeError:
            ok = False
        sys.path.insert(0, str(ROOT / 'scripts/validation'))
        from screen_text import scan
        findings = scan(directory)
        screen = reports / 'screen-text.json'
        screen.write_text(json.dumps({'ok': not findings, 'kind': 'screen-text', 'findings': findings},
                                     ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        print(json.dumps({'ok': ok and not findings, 'hyperframes': ok, 'report': report.relative_to(ROOT).as_posix(),
                          'screenText': not findings, 'screenTextReport': screen.relative_to(ROOT).as_posix(),
                          'screenTextFindings': len(findings)}, ensure_ascii=False))
        return 0 if ok and not findings else 1
    invoke([*command, *extra], cwd=directory)
    return 0


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    try:
        raise SystemExit(main())
    except (ValueError, OSError, RuntimeError, subprocess.CalledProcessError) as exc:
        print(str(exc), file=sys.stderr)
        raise SystemExit(1)
