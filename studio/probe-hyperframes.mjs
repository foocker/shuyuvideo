// npm exec --yes --ignore-scripts --package=@hyperframes/sdk@0.10.60 -- node studio/probe-hyperframes.mjs
// This probe is deliberately detached from the renderer and only edits an in-memory fixture.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const version = '0.10.60'
const dir = process.env.PATH.split(delimiter)
  .map((entry) => join(entry, '..', '@hyperframes', 'sdk'))
  .find(
    (path) =>
      existsSync(join(path, 'package.json')) &&
      JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')).version === version,
  )
if (!dir) throw new Error('Use npm exec with @hyperframes/sdk@' + version)
const { openComposition } = await import(pathToFileURL(join(dir, 'dist/index.js')).href)
const clip = await openComposition('<div class="clip" data-start="0" data-duration="4">切向分量</div>')
const [id] = clip.find({ text: '切向分量' })
assert(id)
const initial = clip.serialize()
clip.batch(() => {
  clip.setText(id, '切向分量为零')
  clip.setTiming(id, { start: 1.25, duration: 3 })
})
const changed = clip.serialize()
assert(changed.includes('切向分量为零') && changed.includes('1.25'))
clip.undo()
assert.equal(clip.serialize(), initial)
clip.redo()
assert.equal(clip.serialize(), changed)
clip.dispose()
const projects = []
for (const filename of process.argv.slice(2)) {
  const html = readFileSync(filename, 'utf8')
  const document = await openComposition(html)
  const result = document.serialize()
  projects.push({
    filename,
    elements: document.getElements().length,
    byteIdentical: result === html,
    stableIds: (result.match(/data-hf-id=/g) || []).length,
  })
  document.dispose()
  assert.equal(html, readFileSync(filename, 'utf8'))
}
console.log(JSON.stringify({ version, batchUndoRedo: true, projects }, null, 2))
