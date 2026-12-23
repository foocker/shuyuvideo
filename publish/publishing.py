"""数语成片预览、自动分发和投稿记录。"""
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'scripts'), str(ROOT / 'cover')]

import distribution


def main(argv=None):
    parser = argparse.ArgumentParser(prog='shuyu publish', description=__doc__)
    commands = parser.add_subparsers(dest='action', required=True)
    commands.add_parser('backend', help='查看上传环境与默认设置')
    accounts = commands.add_parser('accounts', help='检查平台登录状态')
    commands.add_parser('collections', help='联网刷新当前视频号的合集列表，不投稿')
    preview = commands.add_parser('preview', help='生成离线预览')
    auto = commands.add_parser('auto', help='提交定时投稿')
    history = commands.add_parser('history', help='查看作品投稿记录')
    resolve = commands.add_parser('resolve', help='记录已核实的投稿结果')
    for command in (preview, auto, history, resolve):
        command.add_argument('project', help='作品 ID')
    for command in (accounts, preview, auto):
        command.add_argument('--platform', choices=tuple(distribution.NAMES), help='默认包含 B 站和视频号')
    for command in (preview, auto):
        command.add_argument('--date', help='指定北京时间日期 YYYY-MM-DD，默认两站同日错峰')
    auto.add_argument('--dry-run', action='store_true', help='离线验证上传任务')
    resolve.add_argument('--attempt', required=True, help='待核对的投稿记录 ID')
    resolve.add_argument('--outcome', required=True, choices=['submitted', 'not_submitted'])
    resolve.add_argument('--note', required=True, help='核对依据')
    args = parser.parse_args(argv)
    try:
        result = distribution.backend() if args.action == 'backend' else distribution.run(args)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 1 if result.get('ok') is False else 0
    except (ValueError, OSError, KeyError) as error:
        print(json.dumps({'ok': False, 'error': str(error)}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
