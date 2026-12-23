"""Supported destinations shared by the desktop bridge and the publisher."""

NAMES = {'bilibili': 'B 站', 'tencent': '视频号'}


def require_target(name):
    if name not in NAMES:
        raise ValueError('仅支持 B 站和视频号')


def active(values):
    return {name: values[name] for name in NAMES if name in values}
