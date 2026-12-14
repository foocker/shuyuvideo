"""Read project inputs and accepted outputs without preparing or rendering."""
import json
import sys

from workspace import ROOT, inside, output_dir, project_config

sys.path[:0] = [str(ROOT / name) for name in ('sound', 'cover', 'writing')]
from audio_state import validate_mix_state, validate_voice
from manuscript import check_if_managed
import production as cover


def inspect_project(project):
    record = project_config(project)
    source = inside(record['source'])
    if not source.is_dir():
        raise ValueError(f'Missing project source: {source}')
    directory = output_dir(project)
    bundle = directory if record.get('build') else directory / 'project'
    audio = source if (source / 'voice-timings.json').exists() else bundle
    mix = source if (source / 'assets/audio/mix-report.json').exists() else bundle
    files = cover.paths(project)
    checks = {}

    def inspect(name, path, check, missing='absent'):
        if not path.is_file():
            checks[name] = {'status': missing}
            return
        try:
            check()
            checks[name] = {'status': 'ok'}
        except (ValueError, KeyError, TypeError, OSError) as exc:
            checks[name] = {'status': 'error', 'detail': str(exc)}

    clock = audio / 'voice-timings.json'
    inspect('writing', source / '.writing.json', lambda: check_if_managed(source), 'unmanaged')
    inspect('clock', clock, lambda: validate_voice(audio, json.loads(clock.read_text(encoding='utf-8'))))
    inspect('mix', mix / 'assets/audio/mix-report.json', lambda: validate_mix_state(mix))
    if cover.required(record) or (source / 'cover.json').exists():
        inspect('cover', source / 'cover.json', lambda: cover.check(project))
        inspect('delivery', files['delivery'], lambda: cover.check_delivery(project))
    versions = files['movie'].parent / 'versions'
    return {'project': project, 'source': record['source'], 'checks': checks,
            'errors': [name for name, row in checks.items() if row['status'] == 'error'],
            'clockSource': 'source' if audio == source else 'bundle' if clock.exists() else None,
            'mixSource': 'source' if mix == source else 'bundle' if checks['mix']['status'] != 'absent' else None,
            'video': str(files['movie']) if files['movie'].is_file() else None,
            'savedVideos': len(list(versions.rglob('*.mp4'))),
            'scope': 'Checks existing files only. Missing stages, visual changes and human review are separate.'}
