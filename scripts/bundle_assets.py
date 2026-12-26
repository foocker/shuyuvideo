"""Shared targets populated after each source sync."""
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
NPM = REPO / 'node_modules'
FILES = {
    'vendor/gsap.min.js': NPM / 'gsap/dist/gsap.min.js',
    'vendor/MotionPathPlugin.min.js': NPM / 'gsap/dist/MotionPathPlugin.min.js',
    'vendor/MorphSVGPlugin.min.js': NPM / 'gsap/dist/MorphSVGPlugin.min.js',
    'vendor/kontra.min.js': NPM / 'kontra/kontra.min.js',
    'vendor/KONTRA-LICENSE.txt': NPM / 'kontra/LICENSE',
    'vendor/katex/katex.min.js': NPM / 'katex/dist/katex.min.js',
    'vendor/katex/katex.min.css': NPM / 'katex/dist/katex.min.css',
    'lib/omega-shape.js': REPO / 'character/omega/lib/omega-shape.js',
    'lib/omega.js': REPO / 'character/omega/lib/omega.js',
    'lib/stage.js': REPO / 'character/omega/stage.js',
    'lib/camera.js': REPO / 'motion/runtime/camera.js',
    'lib/construction.js': REPO / 'motion/runtime/construction.js',
    'lib/travel.js': REPO / 'motion/runtime/travel.js',
    'lib/footsteps.js': REPO / 'motion/runtime/footsteps.js',
    'lib/lecture-motion.js': REPO / 'motion/runtime/lecture-motion.js',
    'lib/board-actor.js': REPO / 'character/line-actor/board-actor.js',
    'lib/lecturer.js': REPO / 'character/line-actor/lecturer.js',
    'lib/line-art.js': REPO / 'motion/runtime/line-art.js',
    'lib/line-actor.js': REPO / 'character/line-actor/line-actor.js',
    'lib/illustrator.js': REPO / 'character/line-actor/illustrator.js',
    'lib/sprite-rig.js': REPO / 'motion/runtime/sprite-rig.js',
    'lib/math-model.js': REPO / 'character/math-actor/math-model.js',
    'lib/math-skin.js': REPO / 'character/math-actor/math-skin.js',
    'lib/math-feet.js': REPO / 'character/math-actor/math-feet.js',
    'lib/actor-motion.js': REPO / 'motion/runtime/actor-motion.js',
    'lib/dance.js': REPO / 'motion/runtime/dance.js',
    'lib/landmarks.js': REPO / 'motion/runtime/landmarks.js',
    'lib/math-actor.js': REPO / 'character/math-actor/math-actor.js',
    'lib/ink-mathematician-portraits.js': REPO / 'character/line-art-mathematicians/portraits.js',
    'lib/ink-mathematician-cast.js': REPO / 'character/line-art-mathematicians/cast.js',
    'lib/pen-actor.js': REPO / 'character/line-actor/pen-actor.js',
    'lib/pen-skin.js': REPO / 'character/line-actor/pen-skin.js',
    'lib/surveyor.js': REPO / 'character/surveyor/surveyor.js',
    'lib/orbit.js': REPO / 'motion/runtime/orbit.js',
    'lib/band.js': REPO / 'motion/runtime/band.js',
    'lib/tex.js': REPO / 'style/adapters/tex.js',
    'lib/sanlian.js': REPO / 'brand/lib/sanlian.js',
    'style/tokens.css': REPO / 'style/tokens.css',
    'style/tokens.js': REPO / 'style/tokens.js',
}
BUNDLES = {
    # Preserve the published file and legacy check API without duplicating
    # the continuity implementation in the animation runtime.
    'lib/transitions.js': (
        REPO / 'motion/checks/continuity.js',
        REPO / 'motion/runtime/transitions.js',
    ),
}
FONTS = [('shuyu', 'sans'), ('shuyu-bold', 'sans-bold')]


def generated_assets(aliases):
    targets = set(FILES) | set(BUNDLES)
    targets.update(f'fonts/{name}.woff2' for name, _ in FONTS)
    targets.update(f'fonts/{name}.woff2' for name in aliases)
    targets.update(('fonts/manifest.json', 'vendor/GSAP-NOTICE.txt', 'vendor/katex/LICENSE'))
    targets.update(f'vendor/katex/fonts/{p.name}' for p in (NPM / 'katex/dist/fonts').glob('*.woff2'))
    return {'assets/' + path for path in targets}
