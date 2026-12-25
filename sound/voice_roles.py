"""Narrator roles and literal .env configuration; credentials never enter profiles.

Selecting a narrator only needs one row in ROLES. Each row is a display name
plus a profile (provider, voice, optional model/sample_rate/resource_id);
- voice None means the ID comes from <PROVIDER>_VOICE_ID in .env;
- allow_instruction: only roles that declare it receive the optional text
  (Qwen: instruction, Doubao TTS 2.0: additions.context_texts).
"""
import os
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
ENV_FILE = ROOT / '.env'

QWEN_MODEL = 'qwen-audio-3.1-tts-plus'
QWEN_PATH = '/api/v1/services/audio/tts/SpeechSynthesizer'
WORKSPACE_ID = re.compile(r'[A-Za-z0-9][A-Za-z0-9_-]{0,63}')
QWEN_REGION = re.compile(r'[a-z]{2}-[a-z]+(?:-\d+)?')
DOUBAO_URL = 'https://openspeech.bytedance.com/api/v3/tts/unidirectional/sse'
DOUBAO_RESOURCES = ('seed-tts-2.0', 'seed-tts-2.0-concurr', 'seed-icl-2.0', 'seed-icl-2.0-concurr')


def _qwen(name, label, voice):
    return {'qwen-' + name: (label, {
        'provider': 'qwen', 'voice': voice, 'model': QWEN_MODEL,
        'sample_rate': 24000, 'allow_instruction': True})}


def _doubao(name, label, voice, resource='seed-tts-2.0'):
    # TTS 2.0 system voices carry the seed-tts-2.0 resource; cloned voices
    # (voice None) default to ICL 2.0 via SEED_ICL_RESOURCE.
    return {'doubao-' + name: (label, {
        'provider': 'doubao', 'voice': voice, 'resource_id': resource,
        'sample_rate': 24000, 'allow_instruction': True})}


def _minimax(name, label, voice):
    return {name: (label, {'provider': 'minimax', 'voice': voice, 'model': 'speech-2.8-hd',
                           'sample_rate': 44100})}


def _custom(name, label, provider, **extra):
    # The voice ID comes from <PROVIDER>_VOICE_ID in tools/shuyuvideo/.env.
    return {name: (label, {'provider': provider, 'voice': None, **extra})}


SEED_ICL_RESOURCE = 'seed-icl-2.0'


# Single table for choosing a narrator: role name -> (display name, profile).
# A person's role name is the provider prefix plus the surname given explicitly
# (qwen-xunan, doubao-magnetic ...), never derived from the vendor voice ID, so
# stable role names survive a vendor renaming its IDs. Adding a voice is one row.
DEFAULT_ROLE = 'qwen-xunan'
ROLES = {
    'edge': ('Edge · 使用稿件中的音色', {'provider': 'edge', 'voice': None}),
    **_qwen('xunan', 'Qwen · 许南川（磁性讲述）', 'xunanchuan_v3.1'),
    **_qwen('lingxin', 'Qwen · 龙安灵心（温柔陪伴）', 'longanlingxin_v3.1'),
    **_qwen('huan', 'Qwen · 龙安欢（活泼）', 'longanhuan_v3.1'),
    **_qwen('fengyue', 'Qwen · 龙安风悦（播报）', 'longanfengyue_v3.1'),
    **_doubao('magnetic', '豆包 · 磁性解说男声 2.0', 'zh_male_cixingjieshuonan_uranus_bigtts'),
    **_doubao('young', '豆包 · 阳光青年 2.0', 'zh_male_yangguangqingnian_uranus_bigtts'),
    **_doubao('gaoleng', '豆包 · 高冷沉稳 2.0', 'zh_male_gaolengchenwen_uranus_bigtts'),
    **_doubao('xiaoming', '豆包 · 解说小明 2.0', 'zh_male_jieshuoxiaoming_uranus_bigtts'),
    **_doubao('yichen', '豆包 · 儒雅逸辰 2.0', 'zh_male_ruyayichen_uranus_bigtts'),
    **_doubao('shenyeboke', '豆包 · 深夜播客 2.0', 'zh_male_shenyeboke_uranus_bigtts'),
    **_doubao('yunzhou', '豆包 · 云舟 2.0', 'zh_male_m191_uranus_bigtts'),
    **_minimax('minimax-gentle', 'MiniMax · 温润青年', 'Chinese (Mandarin)_Gentle_Youth'),
    **_minimax('minimax-elite', 'MiniMax · 精英青年', 'male-qn-jingying'),
    **_custom('doubao-custom', '豆包 · 自定义／克隆音色', 'doubao', resource_id=SEED_ICL_RESOURCE, allow_instruction=True),
    **_custom('minimax-custom', 'MiniMax · 自定义／克隆音色', 'minimax'),
    **_custom('qwen-custom', 'Qwen · 自定义／复刻音色', 'qwen', allow_instruction=True),
}


ROLES['default'] = ('默认 · ' + ROLES[DEFAULT_ROLE][0], ROLES[DEFAULT_ROLE][1])


def _default_voice_id(entry, env):
    """Resolve the speaker ID for a role: table voice, else <PROVIDER>_VOICE_ID."""
    voice = entry.get('voice')
    if voice:
        return voice
    return env.get(f"{entry['provider'].upper()}_VOICE_ID", '')


def read_env(path=ENV_FILE, environ=None):
    """Read UTF-8 literals (no shell execution or variable expansion). OS wins."""
    values = {}
    if path.exists():
        for number, raw in enumerate(path.read_text(encoding='utf-8-sig').splitlines(), 1):
            line = raw.strip()
            if not line or line.startswith('#'):
                continue
            if line.startswith('export '):
                line = line[7:].lstrip()
            key, sep, value = line.partition('=')
            key, value = key.strip(), value.strip()
            if not sep or not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', key):
                raise ValueError(f'.env line {number}: expected NAME=value')
            if value.startswith(('"', "'")):
                if len(value) < 2 or value[-1] != value[0]:
                    raise ValueError(f'.env line {number}: unmatched quote')
                value = value[1:-1]
            else:
                value = re.split(r'\s+#', value, maxsplit=1)[0].rstrip()
            values[key] = value
    values.update(os.environ if environ is None else environ)
    return values


def resolve_role(config, role=None, env=None):
    env = read_env() if env is None else env
    role = role or env.get('SHUYU_VOICE_ROLE') or 'default'
    if role == 'default':
        role = DEFAULT_ROLE
    if role not in ROLES:
        raise ValueError('Unknown voice role; use --list-roles')
    _, entry = ROLES[role]
    profile = {'role': role, **entry}
    # allow_instruction is wiring, not sound identity: keep it out of the
    # profile so it never changes a fingerprint or a take's voiceProfile.
    profile.pop('allow_instruction', None)
    provider = profile['provider']
    if provider == 'edge':
        profile['voice'] = config.get('voice', '')
        if not profile['voice']:
            raise ValueError('narration.json must name an Edge voice for --role edge')
        return profile
    voice_id = _default_voice_id(entry, env)
    if not voice_id:
        raise ValueError(f'{role}: fill {provider.upper()}_VOICE_ID in tools/shuyuvideo/.env')
    profile = {**profile, 'voice': voice_id}
    if provider == 'doubao':
        # System voices default to TTS 2.0; a clone (voice None) defaults to ICL 2.0.
        # An explicit DOUBAO_RESOURCE_ID in .env overrides the row's default.
        resource = env.get('DOUBAO_RESOURCE_ID') or entry.get('resource_id') or 'seed-tts-2.0'
        # This adapter requires the word subtitles provided by TTS/ICL 2.0.
        if resource not in DOUBAO_RESOURCES:
            raise ValueError('DOUBAO_RESOURCE_ID must select a TTS 2.0 or ICL 2.0 resource')
        profile.update(resource_id=resource, endpoint=env.get('DOUBAO_TTS_URL') or DOUBAO_URL)
        if env.get('DOUBAO_MODEL'):
            if not resource.startswith('seed-icl-2.0'):
                raise ValueError('DOUBAO_MODEL is only used with an ICL 2.0 clone resource')
            profile['model'] = env['DOUBAO_MODEL']
    elif provider == 'qwen':
        if env.get('QWEN_MODEL'):
            profile['model'] = env['QWEN_MODEL']
        region = env.get('QWEN_REGION') or 'cn-beijing'
        if not QWEN_REGION.fullmatch(region):
            raise ValueError('qwen: QWEN_REGION must look like cn-beijing or ap-southeast-1')
        endpoint = env.get('QWEN_TTS_URL')
        if not endpoint:
            workspace = env.get('QWEN_WORKSPACE_ID') or ''
            if not WORKSPACE_ID.fullmatch(workspace):
                raise ValueError('qwen: fill QWEN_WORKSPACE_ID in tools/shuyuvideo/.env')
            endpoint = f'https://{workspace}.{region}.maas.aliyuncs.com{QWEN_PATH}'
        profile['endpoint'] = endpoint
    else:
        if env.get('MINIMAX_MODEL'):
            profile['model'] = env['MINIMAX_MODEL']
        profile['endpoint'] = env.get('MINIMAX_TTS_URL') or 'https://api.minimax.cn/v1/t2a_v2'
    endpoint = urlsplit(profile['endpoint'])
    if (endpoint.scheme != 'https' or not endpoint.netloc or endpoint.username
            or endpoint.password or endpoint.query or endpoint.fragment):
        raise ValueError(f"{provider.upper()}_TTS_URL must be HTTPS without credentials, query or fragment")
    return profile


def credentials(profile, env):
    provider = profile['provider']
    if provider == 'edge':
        return {}
    if provider == 'minimax' and env.get('MINIMAX_API_KEY'):
        return {'Authorization': 'Bearer ' + env['MINIMAX_API_KEY']}
    if provider == 'qwen' and env.get('DASHSCOPE_API_KEY'):
        return {'Authorization': 'Bearer ' + env['DASHSCOPE_API_KEY']}
    if provider == 'doubao':
        if env.get('DOUBAO_API_KEY'):
            return {'X-Api-Key': env['DOUBAO_API_KEY']}
        if env.get('DOUBAO_APP_ID') and env.get('DOUBAO_ACCESS_TOKEN'):
            return {'X-Api-App-Id': env['DOUBAO_APP_ID'], 'X-Api-Access-Key': env['DOUBAO_ACCESS_TOKEN']}
    if provider == 'qwen':
        raise ValueError('qwen: fill DASHSCOPE_API_KEY in tools/shuyuvideo/.env (never in the manuscript)')
    raise ValueError(f'{provider}: fill API credentials in tools/shuyuvideo/.env (never in the manuscript)')


def credential_ready(profile, env):
    try:
        credentials(profile, env)
        return True
    except ValueError:
        return False


def supports_instruction(profile):
    """Whether a role forwards `instruction`: Qwen and Doubao TTS 2.0 do.

    Edge keeps the historical behaviour (ignored); every other API role must
    not silently drop the instruction, so callers reject it.
    """
    provider = profile.get('provider')
    if provider == 'edge':
        return True
    if provider == 'qwen':
        return True
    if provider == 'doubao':
        return profile.get('resource_id') in ('seed-tts-2.0', 'seed-tts-2.0-concurr',
                                               'seed-icl-2.0', 'seed-icl-2.0-concurr')
    return False


def instruction_error(profile):
    provider = profile.get('provider')
    return f'instruction requires a Qwen or Doubao TTS 2.0 role (not {provider})'
