// Launch the real renderer in an isolated, hidden Electron profile. No submissions or model calls.
const { app } = require('electron')
const { join } = require('node:path')
const fs = require('node:fs')
const { strict: assert } = require('node:assert')
const base = join(__dirname, '../.cache/studio')
app.setPath('userData', join(base, 'smoke-profile'))
const { launch } = require(join(base, 'main.cjs'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function test() {
  const { Codex } = await import('@openai/codex-sdk')
  const thread = new Codex().startThread({ sandboxMode: 'read-only' })
  assert.equal(typeof thread.run, 'function')
  const win = await launch(false)
  const web = win.webContents
  web.setBackgroundThrottling(false)
  const exec = (s) => web.executeJavaScript(s)
  const errors = []
  web.on('console-message', (d) => {
    if (d.level === 'error') errors.push(d.message)
  })
  const wait = async (s) => {
    for (let i = 0; i < 100; i++) {
      if (await exec('!!(' + s + ')')) return
      await sleep(130)
    }
    throw new Error('Timeout: ' + s + ' ' + (await exec('document.body.innerText.slice(-550)')))
  }
  const screenshot = async (name) => {
    // Wake the compositor before reading a hidden window's next frame.
    await web.capturePage()
    await sleep(350)
    fs.writeFileSync(join(base, name + '.png'), (await web.capturePage()).toPNG())
  }
  win.setContentSize(1450, 870)
  await wait("document.querySelector('nav') || document.body.innerText.includes('开始一部新作品')")
  if (!(await exec("!!document.querySelector('nav')"))) {
    console.log('Empty workspace OK')
    return
  }
  await wait("!document.querySelector('.task')")
  await exec("if(!document.querySelector('.sidebar'))document.querySelector('[title=展开作品]').click()")
  await sleep(100)
  await exec("document.querySelector('[title$=plane-symmetry]')?.click()")
  await sleep(200)
  await wait("!document.querySelector('.task')")
  if (await exec("!!document.querySelector('video')")) {
    await wait("document.querySelector('video').readyState>=2")
    const at = await exec("Math.min(10,document.querySelector('video').duration/2)")
    await exec("document.querySelector('video').currentTime=" + at)
    await wait("Math.abs(document.querySelector('video').currentTime-" + at + ")<.1&&!document.querySelector('video').seeking")
    await wait("!document.querySelector('.loading-text')")
    assert(await exec("document.querySelector('canvas').toDataURL('image/jpeg').length>500"))
    await screenshot('editor')
    if (at === 10) assert(await exec("document.querySelector('.time').innerText.startsWith('00:10')"))
  }
  for (const i of [1, 3, 4, 5, 0, 2]) {
    await exec('document.querySelectorAll("nav button")[' + i + '].click()')
    await sleep(i === 3 ? 750 : 160)
    assert.equal(await exec('document.querySelectorAll("nav button")[' + i + '].className'), 'active')
    if (i === 1) await screenshot('writing')
    if (i === 3) await screenshot('library')
  }
  win.setContentSize(1010, 680)
  await screenshot('small')
  assert(await exec('document.documentElement.scrollWidth<=innerWidth'))
  await exec("document.querySelector('.new').click()")
  await wait("document.querySelector('form')!==null")
  await exec(
    "document.querySelector('.modal input').value='试片'; document.querySelectorAll('.modal input')[1].value='studio-1'",
  )
  assert(await exec("document.querySelector('form').checkValidity()"))
  assert.deepEqual(errors, [])
  console.log('Studio smoke OK')
}
test()
  .then(() => app.exit(0))
  .catch((e) => {
    console.error(e)
    app.exit(1)
  })
