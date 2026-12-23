import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assistantInput } from './assistantInput.ts'
import { proposed, previewEdits, withFields } from './edits.ts'
import { speechSpan, projectRows, envelope } from './cutList.ts'
import {
  custom,
  isolateSelection,
  joinTime,
  matchShot,
  releasePosition,
  mergeSource,
  phase,
  manuscriptPosition,
  bounds,
  recordingFor,
  speechOverlaps,
} from './boardModel.ts'

test('route phrasing requests to release time, including the intro', () => {
  assert.equal(joinTime('2分44s的总曲率连读', 22), 164)
  assert.equal(joinTime('请把 02:44.6 这里连起来读', 22), 164.6)
  assert.equal(joinTime('在这里去掉停顿', 164), 164)
  assert.equal(joinTime('02:44 这里的公式是什么', 164), undefined)
})

function card(id, props = {}) {
  return { ...custom(1), id, link: 'line:' + id, title: id, cues: [id], ...props }
}
const plan = (shots, basis = 'A', marks = []) => ({ shots, basis, marks })

test('rounded board jumps seek the first frame of the selected shot after the intro', () => {
  const shots = [524, 1363, 2083, 2653, 3594].map((n) => ({ start: n / 30 }))
  for (const shot of shots) {
    const t = releasePosition(+shot.start.toFixed(3), shots)
    assert.equal(Math.floor((t + 3) * 30), Math.round(shot.start * 30) + 90)
  }
  assert.equal(releasePosition(69.432, shots), 69.432)
  assert.equal(releasePosition(42, []), 42)
})

test('frame rounding can overlap a take without touching its first word', () => {
  const voice = [
    {id:'a', text:'甲', start: .26, end: 8.708, words: [{start:.359, end:7.87}]},
    {id:'b', text:'乙', start: 8.988, end: 17.364, words: [{start:9.084, end:16.568}]},
  ]
  const shot = card('s', {at:0, duration:9, media:'film'})
  assert.deepEqual(recordingFor({voice}, shot), voice.slice(0,1))
  assert.equal(speechOverlaps({...voice[1], words:[], spokenStart:9.084}, 0,9),false)
  assert.equal(speechOverlaps(voice[1], 0,9.12),true)
  assert.equal(speechOverlaps({...voice[1], words:[]}, 0,9),true)
  const pieces = isolateSelection(plan([shot]), 'stamp', 3, 5, 12, voice)
  assert.deepEqual(pieces.shot.cues, ['a'])
  const silent = card('s', {at:8.7, duration:.3})
  const start = plan([silent])
  const edit = proposed(start, [silent], [{ id:'s', field:'track', value:'逐句配音' }])
  assert.throws(()=>previewEdits({voice, seed:start}, start, edit),/没有对应录音/)
})

test('multi-shot proposals are previewed, selectable and invalidate only changed takes', () => {
  const a = card('a', { pick: 'old' }),
    b = card('b', { pick: 'keep' })
  const initial = plan([a, b])
  const edit = proposed(initial, initial.shots, [
    { id: 'a', field: 'goal', value: '判断方向' },
    { id: 'b', field: 'duration', value: '8.1' },
  ])
  const one = previewEdits({ seed: initial }, initial, edit, new Set([0]))
  assert.equal(one.next.shots[0].pick, '')
  assert.equal(one.next.shots[1], b)
  assert.equal(one.changes[0].affected, true)
  assert.equal(initial.shots[0].pick, 'old')
  assert.equal(withFields(b, { title: b.title }), b)
  assert.equal(previewEdits({ seed: initial }, initial, edit).next.shots[1].duration, 8.1)
  assert.throws(() => previewEdits({ seed: initial }, one.next, edit), /已被修改/)
  assert.throws(() => previewEdits({ seed: plan([], 'B') }, initial, edit), /来源/)
  assert.throws(() => proposed(initial, [a], edit.edits), /未选/)
  assert.throws(() => proposed(initial, [a], [{ id: 'a', field: 'pick', value: 'x' }]), /未知/)
  assert.throws(() => proposed(initial, [a], [edit.edits[0], edit.edits[0]]), /多条/)
})

test('batch validation protects words, notes, and timing when one operation fails', () => {
  const a = card('a', { useVoice: true, at: 0, duration: 4 }),
    b = card('b')
  const initial = plan([a, b])
  const state = {
    seed: initial,
    voice: [
      {
        id: 'a',
        start: 0.1,
        end: 3.5,
        words: [
          { start: 0.2, end: 0.8 },
          { start: 2, end: 3 },
        ],
      },
    ],
  }
  const apply = (field, value) =>
    previewEdits(
      state,
      initial,
      proposed(initial, initial.shots, [
        { id: 'b', field: 'title', value: '先修改' },
        { id: 'a', field, value },
      ]),
    )
  assert.throws(() => apply('duration', '2.5'), /截断/)
  assert.throws(() => apply('duration', '1.1'), /丢失/)
  assert.throws(() => apply('duration', 'NaN'), /数字/)
  assert.throws(() => apply('track', '原片混音'), /原片/)
  assert.throws(() => apply('gain', '20'), /配乐/)
  assert.equal(initial.shots[1].title, 'b')
  assert.equal(apply('track', '静音').next.shots[0].useVoice, false)
  assert.equal(apply('duration', '3.6').next.shots[0].duration, 3.6)
})

test('original narration remains distinct from reordered storyboard time', () => {
  const voice = ['a', 'b', 'c'].map((id, i) => ({ id, start: i * 2 + 0.1, end: i * 2 + 1.6, words: [] }))
  const groups = [
    { title: '前提', cues: ['a', 'b'] },
    { title: '结论', cues: ['c', 'lost'] },
  ]
  const shots = ['a', 'c', 'b'].map((id) => card(id, { duration: 2 }))
  const result = projectRows(plan(shots), { voice, outline: { groups }, assets: [] })
  assert.equal(result.blocks.length, 3)
  assert.equal(result.rows[1].voice[0].start, 4.1)
  assert.equal(result.rows[1].start, 2)
  assert.deepEqual(result.unlinked, ['lost'])
  assert.equal(speechSpan(voice, shots.slice(0, 2), 6), null)
  assert.deepEqual(speechSpan(voice, [shots[0], shots[2]], 6), { start: 0, end: 3.7 })
  const bars = envelope(voice, { c: { envelope: [0.3, 0.5, 0.2] } }, 6, 60)
  assert.equal(Math.max(...bars.slice(0, 40)), 0)
  assert.equal(Math.max(...bars), 0.5)
})

test('assistant retains voice measurements and sound direction without sending audio', () => {
  const clip = 'data:audio/wav;base64,UklGRnNlY3JldA=='
  const { prompt, jpeg, shotDesign } = assistantInput({
    question: '本地检测，真峰值 -3 dBTP。' + clip + '，请检查。',
    manuscript: 'UklGR' + 'a'.repeat(512),
    frame: clip,
    input_audio: { data: 'private-samples' },
    history: [
      { role: 'user', text: '参考 file:///private/take.mp3' },
      { type: 'input_audio', audio_url: clip },
      { role: 'assistant', text: '核对两句间隔' },
    ],
    storyboard: { current: { sound: '留白半秒', keepAudio: true, audioUrl: 'private-take' } },
  })
  assert.equal(jpeg, undefined)
  assert.equal(shotDesign, true)
  assert.match(prompt, /不支持音频输入/)
  const context = prompt.split('\n').at(-1)
  assert.doesNotMatch(context, /input_audio|audioUrl|data:audio|UklGR|private/)
  assert.match(context, /真峰值 -3 dBTP/)
  assert.match(context, /请检查/)
  assert.match(context, /核对两句间隔/)
  assert.deepEqual(JSON.parse(context).storyboard.current, { sound: '留白半秒', keepAudio: true })
})

test('binary wrappers and nested audio metadata stay out of the text request', () => {
  const { prompt } = assistantInput({
    question: '请按字稿检查',
    history: [
      { type: 'output_audio', data: 'forbidden-part' },
      { mime_type: 'audio/flac', url: 'forbidden-url' },
      { text: '保留这一句', inputAudioData: 'forbidden-data', audioFile: 'forbidden-path' },
      { stale: Buffer.from('placeholder'), raw: new Uint8Array(8) },
      { text: '报告' + 'A'.repeat(2200) + '结束' },
    ],
  })
  const context = prompt.split('\n').at(-1)
  assert.doesNotMatch(context, /forbidden|stale|raw|A{50}|audio\/flac|output_audio/)
  assert.match(context, /保留这一句/)
  assert.match(context, /报告.*结束/)
})

test('only a JPEG frame can accompany the assistant text', () => {
  const frame = 'data:image/jpeg;base64,/9j/2Q=='
  const { jpeg, prompt, shotDesign } = assistantInput({ question: '检查画面', frame })
  assert.deepEqual([...jpeg], [255, 216, 255, 217])
  assert.equal(shotDesign, false)
  assert.doesNotMatch(prompt, /data:image/)
  assert.equal(assistantInput({ frame: 'data:image/jpeg;base64,UklGRg==' }).jpeg, undefined)
})

test('estimated to recorded to composited keeps authored changes, IDs and removals', () => {
  const before = plan([card('a'), card('removed'), card('b')])
  const edited = plan([{ ...card('a'), title: '保留片名', pick: 'old' }, card('b')])
  const seed = plan(
    [
      card('a', { link: 'voice:a', title: '新题', quote: '重写', useVoice: true, at: 0, duration: 2.3 }),
      card('new'),
      card('removed'),
      card('b', { link: 'scene:b', at: 3.5, visual: '外法线平移' }),
    ],
    'B',
  )
  const { merged, changes } = mergeSource(edited, seed, before)
  assert.deepEqual(
    merged.shots.map((s) => s.id),
    ['a', 'new', 'b'],
  )
  assert.deepEqual(
    merged.shots.map((s) => s.at),
    [0, null, 3.5],
  )
  assert.equal(merged.shots[0].pick, '')
  assert.equal(merged.shots[0].title, '保留片名')
  assert.equal(merged.shots[0].duration, 2.3)
  assert.equal(merged.shots[0].useVoice, true)
  assert.equal(merged.shots[2].visual, '外法线平移')
  assert.equal(changes.added, 1)
  assert.equal(changes.edited, 1)
  assert.equal(edited.shots[0].pick, 'old')
})

test('unmatched cards and custom order survive an unrelated change', () => {
  const first = card('a', { at: 1, duration: 6, goal: '手工清除' })
  const other = card('b', { pick: 'accept' })
  const previous = plan([first, other, card('old')])
  const ordered = plan([other, { ...first, goal: '', duration: 4 }, card('old'), custom(7)])
  const next = plan([{ ...first, at: 2, duration: 9, goal: '新目标' }, other], 'next')
  const { merged, changes } = mergeSource(ordered, next, previous)
  assert.deepEqual(
    merged.shots.map((s) => s.id),
    ordered.shots.map((s) => s.id),
  )
  assert.equal(merged.shots[0].pick, 'accept')
  assert.equal(merged.shots[1].duration, 4)
  assert.equal(merged.shots[1].goal, '')
  assert.equal(merged.shots[1].at, 2)
  assert.deepEqual(changes.orphaned, ['old'])
})

test('isolate a source interval, preserving duration and per-frame marks around a 3 s intro', () => {
  const shot = card('a', { at: 0, duration: 12, media: 'film', keepAudio: true, pick: 'prior' })
  const marks = [3, 6, 12, 14].map((at) => ({ stamp: 'original', shot: 'a', at }))
  const initial = plan([shot], 'A', marks)
  const cues = [{ id: 'line', text: '回看', start: 3, end: 5 }]
  const split = isolateSelection(initial, 'original', 3, 6, 12, cues)
  assert.deepEqual(
    split.plan.shots.map((s) => s.duration),
    [3, 6, 3],
  )
  assert.deepEqual(
    split.plan.shots.map((s) => s.at),
    [0, 3, 9],
  )
  assert.equal(split.shot.quote, '回看')
  assert.equal(split.shot.id, 'a')
  assert.equal(split.shot.pick, '')
  assert.deepEqual(
    split.plan.marks.map((m) => m.shot),
    [split.plan.shots[0].id, 'a', split.plan.shots[2].id, split.plan.shots[2].id],
  )
  assert.equal(initial.shots[0].pick, 'prior')
  assert.equal(matchShot([shot], -1), undefined)
  assert.equal(matchShot(split.plan.shots, 3), split.shot)
  assert.throws(() => isolateSelection(initial, 'original', 3, 2, 9, []), /片头/)
  assert.throws(() => isolateSelection(initial, 'original', 3, 3.04, 9, []), /两侧/)
  assert.throws(() => isolateSelection(split.plan, 'original', 3, 5, 9, []), /跨镜/)
  assert.equal(isolateSelection(initial, 'original', 3, 3, 15, []).plan, initial)
})

test('stale versions and missing audio cannot be shown as adopted', () => {
  const shot = card('a', { at: 0, pick: 'best', useVoice: true })
  const state = {
    plan: plan([shot]),
    assets: [],
    voice: [{ start: 0, end: 3 }],
    takes: [{ shot: 'a', id: 'best', current: true }],
  }
  assert.equal(phase(state, shot), '已采用')
  assert.equal(phase(state, { ...shot, quote: '改动' }), '需重做')
  assert.equal(phase({ ...state, voice: [] }, shot), '缺素材')
})

test('linked manuscripts and frame offsets', () => {
  const text = '# 稿件\n\n## 标题 {#chapter}\n\n第一步。\n\n## 下一步 {#second}\n\n第二步。'
  assert.equal(manuscriptPosition(text, text.indexOf('第一步')), 'chapter')
  assert.equal(manuscriptPosition(text, text.length), 'second')
  assert.equal(
    manuscriptPosition('<!-- shuyu-script/v1 -->\n<!-- shuyu-line {"id":"named"} -->\n文字', 70),
    'named',
  )
  const rect = bounds({ width: 960, height: 800 }, 1920, 1080)
  assert.deepEqual(rect, { left: 0, top: 130, width: 960, height: 540 })
})
