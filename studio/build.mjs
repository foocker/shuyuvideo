import { build } from 'esbuild'
import { mkdir, copyFile } from 'node:fs/promises'

const outdir = '.cache/studio'
await mkdir(outdir, { recursive: true })
await Promise.all([
  copyFile('studio/index.html', outdir + '/index.html'),
  build({
    entryPoints: ['studio/main.ts', 'studio/preload.ts'],
    platform: 'node',
    packages: 'external',
    bundle: true,
    outdir,
    outExtension: { '.js': '.cjs' },
    target: 'node22',
  }),
  build({
    entryPoints: ['studio/app.tsx'],
    bundle: true,
    outdir,
    jsx: 'automatic',
    loader: { '.woff2': 'file', '.woff': 'file', '.ttf': 'file' },
    assetNames: 'fonts/[name]-[hash]',
    minify: true,
    target: 'chrome130',
    define: { 'process.env.NODE_ENV': '"production"' },
  }),
])
