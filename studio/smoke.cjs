// Launch the real renderer in an isolated, hidden Electron profile. No submissions or model calls.
const { app } = require('electron')
const { join } = require('node:path')
const fs = require('node:fs')
const { strict: assert } = require('node:assert')
const base = join(__dirname, '../.cache/studio')
app.commandLine.appendSwitch('mute-audio')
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
    await wait(
      "Math.abs(document.querySelector('video').currentTime-" +
        at +
        ")<.1&&!document.querySelector('video').seeking",
    )
    await wait("!document.querySelector('.loading-text')")
    assert(await exec("document.querySelector('canvas').toDataURL('image/jpeg').length>500"))
    await screenshot('editor')
    if (at === 10) assert(await exec("document.querySelector('.time').innerText.startsWith('00:10')"))
  }
  for (const i of [1, 2, 4, 5, 6, 0, 3]) {
    await exec('document.querySelectorAll("nav button")[' + i + '].click()')
    await sleep(i === 4 ? 750 : 160)
    assert.equal(await exec('document.querySelectorAll("nav button")[' + i + '].className'), 'active')
    if (i === 1) {
      await screenshot('writing')
      await exec("Array.from(document.querySelectorAll('.doc-head button')).find(b=>b.innerText==='导演稿')?.click()")
      await wait("document.querySelector('.shot-lessons summary')")
      await exec("document.querySelector('.shot-lessons summary').click()")
      await wait("document.querySelector('.shot-lessons article')")
      await screenshot('lessons')
    }
    if (i === 4) await screenshot('library')
    if (i === 5) {
      await wait("document.querySelector('.pub-editor') || document.querySelector('.pub-error')")
      assert.equal(await exec("document.querySelector('.pub-error')?.innerText || ''"), '')
      const slots = await exec("Array.from(document.querySelectorAll('.platforms span'), el => el.innerText)")
      assert.deepEqual(slots, ['B 站 19:30', '视频号 20:00'])
      await screenshot('publish-two')
      win.setContentSize(1010, 680)
      await wait('innerWidth <= 1010')
      await exec("document.querySelector('.platforms button:last-of-type').click()")
      await wait("document.querySelector('.platforms button:last-of-type.on')")
      await wait("document.querySelector('#pub-collection')")
      assert(await exec("!!document.querySelector('#pub-collection option[value=\"name:数学科普\"]')"))
      assert(await exec("!!document.querySelector('#pub-collection option[value=\"\"]')"))
      await exec("document.querySelector('.pub-collection').scrollIntoView({block:'center'})")
      assert(await exec(`(() => {
        const area = document.querySelector('.pub-scroll')
        const preview = document.querySelector('.pub-preview').getBoundingClientRect()
        return area.scrollWidth <= area.clientWidth && preview.top >= area.getBoundingClientRect().bottom &&
          preview.bottom <= innerHeight
      })()`))
      await screenshot('publish-small')
      win.setContentSize(1450, 870)
    }
    if (i === 6) {
      const tabs = await exec("Array.from(document.querySelectorAll('.metrics button'), el => el.innerText)")
      assert.deepEqual(tabs, ['B 站', '视频号'])
      await screenshot('metrics-two')
      await exec("document.querySelector('.shot-lessons summary').click()")
      await wait("document.querySelector('.shot-lessons form')")
      await screenshot('record-trial')
    }
    if (i === 2) {
      await exec("document.querySelector('.board-mode button:last-child')?.click()")
      await wait("document.querySelector('.board-work')")
      await sleep(1350)
      await screenshot('board')
    }
  }
  win.setContentSize(1010, 680)
  await screenshot('small')
  assert(await exec('document.documentElement.scrollWidth<=innerWidth'))
  // Optional local fixture. Never save a draft, approve a take or overwrite a user project.
  if (await exec("!!document.querySelector('[title$=gauss-bonnet-flow]')")) {
    await exec("document.querySelector('[title$=gauss-bonnet-flow]').click()")
    await wait(
      "document.querySelector('.current[title$=gauss-bonnet-flow]')&&!document.querySelector('.task')",
    )
    await exec("document.querySelectorAll('nav button')[2].click()")
    await wait("document.querySelector('.board-mode')")
    await exec("document.querySelector('.board-mode button').click()")
    await wait("document.querySelector('.overview-list')")
    if (await exec("!!document.querySelector('.rehearsal')")) {
      await screenshot('overview-small')
      // Check a real 30 fps boundary that falls just after the rounded
      // millisecond, and the three-second external intro, on a local release.
      if (
        fs.existsSync(join(__dirname, '../output/gauss-bonnet-flow/renders/gauss-bonnet-flow.mp4')) &&
        await exec("document.querySelectorAll('.overview-item').length===17 && !!document.querySelector('.step-head button')")
      ) {
        await exec(`{
          const box=document.querySelector('.lookup input')
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(box,'19.14')
          box.dispatchEvent(new Event('input',{bubbles:true}))
        }`)
        await wait("document.querySelectorAll('.overview-item').length===3")
        await exec("document.querySelector('.step-head button').click()")
        await wait("document.querySelector('.source-note details')")
        await exec("document.querySelector('.source-note summary').click()")
        await wait("document.querySelector('.source-hit')?.innerText.includes('19.14')")
        await wait(`(() => {
          const hit = document.querySelector('.source-hit').getBoundingClientRect()
          return ['.overview-list','.source-note pre'].every(selector=>{
            const bounds=document.querySelector(selector).getBoundingClientRect()
            return hit.top>=bounds.top-1 && hit.bottom<=bounds.bottom+1
          })
        })()`)
        await screenshot('source-1914')
        await exec(`{
          const box=document.querySelector('.lookup input')
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(box,'')
          box.dispatchEvent(new Event('input',{bubbles:true}))
        }`)
        await wait("document.querySelectorAll('.overview-item').length===17")
        await exec("document.querySelectorAll('.row-content')[7].click()")
        await wait("document.querySelector('.watch-release')")
        await exec("document.querySelector('.watch-release').click()")
        await wait("document.querySelector('.screen video') && document.querySelector('.screen video').readyState>=2 && !document.querySelector('.screen video').seeking")
        assert.equal(await exec("Math.floor(document.querySelector('.screen video').currentTime*30)"), 2173)
        await wait("!document.querySelector('.loading-text')")
        await screenshot('linked-film')
        if (fs.existsSync(join(__dirname, '../films/gauss-bonnet-flow/assets/voice/phrasing/return.json'))) {
          await exec("document.querySelector('.screen video').currentTime=164.4")
          await wait("!document.querySelector('.screen video').seeking && document.querySelector('.open-join')")
          await exec("document.querySelector('.open-join').click()")
          await wait("document.querySelector('.join-sample') && !document.querySelector('.voice-join .border').disabled")
          assert.equal(await exec("Array.from(document.querySelectorAll('.join-sample mark'),m=>m.textContent).join('')"),'总曲率')
          assert(await exec("document.querySelectorAll('.voice-join select')[1].selectedOptions[0].textContent.includes('200 毫秒')"))
          await screenshot('voice-join')
          for (const i of [0,1]) {
            await exec("document.querySelectorAll('.voice-join .border')["+i+"].click()")
            await wait("!document.querySelector('.voice-join audio').paused && document.querySelector('.voice-join audio').currentTime>1.9")
            await wait("!document.querySelector('.voice-join .border').disabled")
          }
          await exec("document.querySelector('.voice-join [title=关闭]').click()")
          await wait("!document.querySelector('.voice-join')")
          await exec(`{
            const box=document.querySelector('.composer textarea')
            Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(box,'2分44s的总曲率连读')
            box.dispatchEvent(new Event('input',{bubbles:true}))
          }`)
          await wait("document.querySelector('.composer .join-request')")
          await exec("document.querySelector('.composer .join-request').click()")
          await wait("document.querySelector('.join-sample mark')")
          assert.equal(await exec("Array.from(document.querySelectorAll('.join-sample mark'),m=>m.textContent).join('')"),'总曲率')
          await exec(`{
            document.querySelector('.voice-join [title=关闭]').click()
            const box=document.querySelector('.composer textarea')
            Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(box,'')
            box.dispatchEvent(new Event('input',{bubbles:true}))
          }`)
        }
        await exec("document.querySelectorAll('nav button')[2].click()")
        await wait("document.querySelector('.overview-list')")
        await exec("document.querySelector('.overview-list').scrollTop=0")
      }
      await exec("document.querySelector('.listen-toggle').click()")
      await wait(
        "!document.querySelector('.rehearsal audio').paused && document.querySelector('.rehearsal audio').currentTime > .07",
      )
      await exec("document.querySelector('.listen-toggle').click()")
      await wait("document.querySelector('.rehearsal audio').paused")
      await exec("document.querySelector('.step-head input').click()")
      await wait("document.querySelector('.overview-actions .border')")
      await exec("document.querySelector('.controls [aria-pressed]').click()")
      assert(await exec("!!document.querySelector('.loop-span')"))
      win.setContentSize(1500, 930)
      await sleep(180)
      await screenshot('overview')
      if (await exec("!!document.querySelector('.step-head button')")) {
        await exec("document.querySelector('.step-head button').click()")
        await wait("document.querySelector('.source-note')")
        assert(await exec("!!document.querySelector('.math-line .katex')"))
        await screenshot('evidence')
      }
      await exec("document.querySelector('.overview-item .row-content').click()")
      await wait("document.querySelector('.row-detail')")
      await exec("document.querySelector('.row-detail').scrollIntoView({block:'center'})")
      await screenshot('transcript')
      await exec("document.querySelector('.overview-actions .border').click()")
      await wait("document.querySelector('.batch-value')")
      await exec(`{
        const el = document.querySelector('.batch-value')
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el,'测试衔接 A1')
        el.dispatchEvent(new Event('input', { bubbles:true }))
      }`)
      await wait("!document.querySelector('.mass-edit .primary').disabled")
      await exec("document.querySelector('.mass-edit .primary').click()")
      await wait("document.querySelector('.edit-diff')")
      await screenshot('review-edits')
      await exec("document.querySelector('.board-modal .primary').click()")
      await wait("document.querySelector('.row-detail').innerText.includes('测试衔接 A1')")
      await exec("document.querySelector('[title=撤销]').click()")
      await wait("!document.querySelector('.row-detail').innerText.includes('测试衔接 A1')")
      win.setContentSize(1010, 680)
    }
    await exec("document.querySelector('.board-mode button:last-child').click()")
    await wait("document.querySelector('.board-work')")
    if (await exec("!!document.querySelector('.cue-reader .word')")) {
      const visible = await exec("document.querySelectorAll('.shot-row').length")
      assert(visible > 0)
      await exec("document.querySelector('.cue-reader .word').click()")
      await wait(
        "document.querySelector('.cue-reader audio').currentTime>0.1&&!document.querySelector('.cue-reader audio').paused",
      )
      await exec("document.querySelector('.cue-reader audio').pause()")
      await exec("document.querySelector('.voice-check .on').click()")
      await wait("document.querySelector('.voice-check .border')")
      const report = await exec("document.querySelector('.voice-check small').innerText")
      assert.match(report, /仅测量，未试听/)
      await wait(
        "document.querySelector('.voice-check small').getBoundingClientRect().bottom <= document.querySelector('.inspector-body').getBoundingClientRect().bottom + 1",
      )
      await exec("document.querySelector('.voice-check .border').click()")
      await wait("document.querySelector('.composer textarea').value.includes('仅测量，未试听')")
      const draft = await exec("document.querySelector('.composer textarea').value")
      assert(draft.includes(report))
      assert.doesNotMatch(draft, /data:audio|file:\/\/|input_audio/)
      await screenshot('voice-board-small')
      win.setContentSize(1450, 870)
      if (visible > 1) await exec("document.querySelectorAll('.shot-row')[1].click()")
      await screenshot('voice-board')
      assert(
        await exec(
          "document.querySelector('.board-work').scrollWidth<=document.querySelector('.board-work').clientWidth",
        ),
      )
      const target = await exec("document.querySelector('.shot-row.chosen .shot-top strong').innerText")
      if (await exec("!!document.querySelector('.cue-reader')")) {
        await exec("document.querySelector('.workflow .origin').click()")
        await wait("!!document.querySelector('[title=转到对应分镜]')")
        await screenshot('located')
        await exec("document.querySelector('[title=转到对应分镜]').click()")
        await wait("document.querySelector('.board-work')")
        assert.equal(
          await exec("document.querySelector('.shot-row.chosen .shot-top strong').innerText"),
          target,
        )
      }
      await exec("document.querySelector('.board-top .primary').click()")
      await wait("document.querySelector('.queue-list')")
      await screenshot('queue')
      await exec("document.querySelector('.board-modal [title=关闭]').click()")
    }
  }
  await exec("document.querySelector('.new').click()")
  await wait("document.querySelector('form')!==null")
  const selectedStyle = "document.querySelector('.art-options [aria-pressed=true]').textContent"
  assert.equal(await exec(selectedStyle), '数语暖白')
  await exec("document.querySelector('.art-options button:last-child').click()")
  await wait(selectedStyle + "==='黑白线条风'")
  await exec("document.querySelector('.modes button:last-child').click()")
  await wait("document.querySelector('.modes button:last-child').classList.contains('on')")
  assert.equal(await exec(selectedStyle), '黑白线条风')
  await screenshot('create-line-art')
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
