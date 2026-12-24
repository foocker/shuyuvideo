"""Prepare shared libraries and font subsets inside a portable film bundle.

Workspace entry: shuyu prepare <project>
Direct helper: python scripts/prepare-film.py output/<project>/project

HyperFrames resolves assets only inside the film folder (no ../ paths, no
network), so each film carries its own copies. Re-run after editing a shared
library or adding new on-screen text. Needs `npm ci` in tools/shuyuvideo.
"""
import json
import re
import sys
from pathlib import Path

from build_sync import copy_if_changed, write_if_changed
from bundle_assets import BUNDLES, FILES, FONTS, NPM
from font_assets import build_subset


def prepare_libraries(assets):
    brief = assets.parent / 'BRIEF.md'
    front = brief.read_text(encoding='utf-8-sig').split('---', 2) if brief.is_file() else []
    line_art = len(front) == 3 and not front[0].strip() and re.search(
        r'''^style:[ \t]*["']?line-art["']?[ \t]*$''', front[1], re.M)
    for target, source in FILES.items():
        dest = assets / target
        dest.parent.mkdir(parents=True, exist_ok=True)
        if target == 'style/tokens.css' and line_art:
            write_if_changed(dest, source.read_text(encoding='utf-8') + '\n' +
                             source.with_name('line-art.css').read_text(encoding='utf-8'))
        elif target == 'vendor/katex/katex.min.css':
            # KaTeX_Main is shipped below. HyperFrames otherwise resolves the
            # unused Times fallback to remote EB Garamond and can stall offline.
            css = source.read_text(encoding='utf-8')
            # Only WOFF2 is shipped in the offline bundle.
            css = re.sub(r',url\(fonts/[^)]+\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)', '', css)
            write_if_changed(dest, css.replace('KaTeX_Main,Times New Roman,serif', 'KaTeX_Main,serif'))
        else:
            copy_if_changed(source, dest)
    for target, sources in BUNDLES.items():
        dest = assets / target
        dest.parent.mkdir(parents=True, exist_ok=True)
        write_if_changed(dest, '\n;\n'.join(source.read_text(encoding='utf-8') for source in sources))


def main(film):
    assets = film / 'assets'
    prepare_libraries(assets)
    fonts = assets / 'vendor/katex/fonts'
    fonts.mkdir(parents=True, exist_ok=True)
    for f in (NPM / 'katex/dist/fonts').glob('*.woff2'):
        copy_if_changed(f, fonts / f.name)

    # Text written by scripts (labels, captions) needs glyphs too; vendored and
    # copied library files under assets/ are not film text.
    pages = [film / 'index.html', *sorted((film / 'compositions').rglob('*.html')),
             *sorted(film.glob('*.js')), *sorted((film / 'compositions').rglob('*.js'))]
    text = ''.join(p.read_text(encoding='utf-8') for p in pages if p.exists())
    text = ''.join(sorted(set(re.findall(r'[^\x00-\x7f]', text)))) + ''.join(map(chr, range(32, 127)))
    (assets / 'fonts').mkdir(parents=True, exist_ok=True)
    records = [build_subset(source, text, assets / 'fonts' / f'{name}.woff2') for name, source in FONTS]
    write_if_changed(assets / 'fonts/manifest.json', json.dumps(records, ensure_ascii=False, indent=2))
    copy_if_changed(NPM / 'katex/LICENSE', assets / 'vendor/katex/LICENSE')
    # The npm GSAP package declares its license in package.json and README;
    # it does not ship a standalone LICENSE file in this pinned release.
    gsap_package = json.loads((NPM / 'gsap/package.json').read_text(encoding='utf-8'))
    gsap_notice = (NPM / 'gsap/README.md').read_text(encoding='utf-8').split('### License', 1)[1].strip()
    write_if_changed(assets / 'vendor/GSAP-NOTICE.txt',
        f"GSAP {gsap_package['version']}\n\n{gsap_notice}\n")
    print(f'prepared {len(FILES) + len(BUNDLES)} libraries and KaTeX fonts; font subset has {len(text)} characters')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main(Path(sys.argv[1]).resolve())
