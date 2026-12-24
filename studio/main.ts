import { app, BrowserWindow, dialog, ipcMain, shell, session } from 'electron'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { assistantInput } from './assistantInput'
import { fields } from './edits'

const root = resolve(__dirname, '../..')
const python = join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
const page = join(__dirname, 'index.html')
const ops = new Set([
  'list',
  'assets',
  'create',
  'open',
  'save',
  'import',
  'export',
  'folder',
  'revision',
  'clip',
  'draft',
  'chat',
  'metrics',
  'lessons',
  'record-trial',
  'preview',
  'publish',
  'posting-settings',
  'posting-collections',
  'posting-history',
  'posting-save',
  'posting-cover',
  'posting-account',
  'posting-login',
  'posting-deliver',
  'visuals',
  'render',
  'board',
  'board-voice-report',
  'voice-pauses',
  'voice-preview',
  'voice-version',
  'board-transcribe',
  'board-audition',
  'board-sheet',
  'board-queue',
  'board-save',
  'board-history',
  'board-import',
  'board-take',
  'board-assemble',
])
const pending = new Set<string>()
const reviews = new Map<string, { token: string; params: Record<string, unknown>; detail: string }>()
let dirty = false
let controller: AbortController | undefined

export function bridge(request: object): Promise<any> {
  return new Promise((ok, fail) => {
    const proc = spawn(existsSync(python) ? python : 'python', ['-X', 'utf8', 'studio/bridge.py'], {
      cwd: root,
      windowsHide: true,
      stdio: 'pipe',
    })
    let out = '',
      err = ''
    proc.stdout.setEncoding('utf8').on('data', (d) => (out += d))
    proc.stderr.setEncoding('utf8').on('data', (d) => (err += d))
    proc.on('error', fail)
    proc.stdin.on('error', fail)
    proc.on('close', (code) => {
      if (code !== 0) return fail(new Error(err.trim().slice(-1400) || '本地任务未完成'))
      try {
        ok(JSON.parse(out))
      } catch {
        fail(new Error('无法读取制作引擎返回的数据'))
      }
    })
    proc.stdin.end(JSON.stringify(request))
  })
}

async function ask(params: Record<string, unknown>) {
  if (controller) throw new Error('创作助手正在处理上一个请求')
  const { prompt, jpeg, shotDesign } = assistantInput(params)
  const stop = new AbortController()
  let path: string | undefined
  controller = stop
  try {
    const { Codex } = await import('@openai/codex-sdk')
    const cwd = join(root, '.cache/studio/assistant')
    mkdirSync(cwd, { recursive: true })
    const codex = new Codex({ config: { features: { hooks: false, shell_tool: false } } })
    const thread = codex.startThread({
      workingDirectory: cwd,
      skipGitRepoCheck: true,
      sandboxMode: 'read-only',
      approvalPolicy: 'never',
      networkAccessEnabled: false,
      webSearchMode: 'disabled',
    })
    if (jpeg) {
      path = join(cwd, randomUUID() + '.jpg')
      writeFileSync(path, jpeg, { flag: 'wx' })
    }
    const result = await thread.run(
      path
        ? [
            { type: 'text', text: prompt },
            { type: 'local_image', path },
          ]
        : prompt,
      {
        signal: AbortSignal.any([stop.signal, AbortSignal.timeout(240000)]),
        outputSchema: {
          type: 'object',
          additionalProperties: false,
          required: shotDesign ? ['reply', 'proposal', 'edits'] : ['reply', 'proposal'],
          properties: {
            reply: { type: 'string' },
            proposal: { type: 'string' },
            ...(shotDesign
              ? {
                  edits: {
                    type: 'array',
                    items: {
                      type: 'object',
                      additionalProperties: false,
                      required: ['id', 'field', 'value'],
                      properties: {
                        id: { type: 'string' },
                        field: { type: 'string', enum: Object.keys(fields) },
                        value: { type: 'string' },
                      },
                    },
                  },
                }
              : {}),
          },
        },
      },
    )
    return JSON.parse(result.finalResponse)
  } catch (e) {
    if (stop.signal.aborted) throw new Error('已停止生成')
    if (String(e).includes('codex_unsupported_capability')) {
      throw new Error('当前模型接口不支持这次请求的输入类型。请用纯文字重试，配音可在分镜台做本地检测。')
    }
    throw new Error('请检查本机 Codex 登录和网络。' + String(e).slice(-420))
  } finally {
    controller = undefined
    if (path) rmSync(path, { force: true })
  }
}

function authorized(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) {
  return event.senderFrame === event.sender.mainFrame && event.senderFrame?.url === pathToFileURL(page).href
}
ipcMain.on('studio:dirty', (event, value) => {
  if (authorized(event)) dirty = !!value
})
ipcMain.handle('studio', async (event, op: string, params: Record<string, unknown>) => {
  if (!authorized(event)) throw new Error('来源无效')
  if (op === 'ask') return ask(params)
  if (op === 'stop') {
    controller?.abort()
    return
  }
  if (!ops.has(op)) throw new Error('未知操作')
  const win = BrowserWindow.fromWebContents(event.sender)!
  const key = String(params.id)
  if (op === 'posting-cover') {
    const choice = await dialog.showOpenDialog(win, {
      title: '为本平台选择封面',
      properties: ['openFile'],
      filters: [{ name: '封面', extensions: ['jpg', 'jpeg', 'png', 'webp'] }],
    })
    if (choice.canceled) return null
    params = { id: key, platform: params.platform, kind: params.kind, file: choice.filePaths[0] }
  }
  if (op === 'posting-deliver') {
    const { response } = await dialog.showMessageBox(win, {
      type: 'question', title: '核验当前成片', message: '检查已有视频，重新生成封面和交付清单？',
      detail: '保留已有成片，不会投稿。', buttons: ['取消', '生成交付清单'], defaultId: 0, cancelId: 0,
    })
    if (response !== 1) return { cancelled: true }
  }
  if (op === 'board-import') {
    const choice = await dialog.showOpenDialog(win, {
      title: '添加到本片分镜素材库',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: '图片、视频或声音',
          extensions: ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'mov', 'm4v', 'webm', 'wav', 'flac', 'mp3', 'm4a', 'ogg'],
        },
      ],
    })
    if (choice.canceled) return []
    params = { id: params.id, paths: choice.filePaths }
  }
  if (op === 'render') {
    const { response } = await dialog.showMessageBox(win, {
      type: 'question',
      title: '渲染成片',
      message: '使用本地合成工程渲染「' + params.id + '」？',
      detail:
        '成片通过检查后会替换正式视频和封面，已有版本将保留在 renders/versions。渲染期间请保持客户端运行。不会自动投稿。',
      buttons: ['取消', '开始渲染'],
      defaultId: 0,
      cancelId: 0,
    })
    if (response !== 1) return { cancelled: true }
  }
  if (op === 'publish') {
    const review = reviews.get(key)
    if (!review || review.token !== params.review) throw new Error('请先在发布页核对本次投稿预览')
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      title: '确认定时投稿',
      message: '将正式提交「' + params.id + '」的已交付成片',
      detail: review.detail + '\n\n以上为北京时间。确认后会实际上传并预约发布，提交后可能无法撤销。',
      buttons: ['取消', '确认定时投稿'],
      defaultId: 0,
      cancelId: 0,
    })
    if (response !== 1) return { cancelled: true }
    if (reviews.get(key) !== review) throw new Error('发布预览已更新，请重新确认')
    // Only submit the exact inputs reviewed in this desktop session.
    params = { ...review.params, review: review.token }
  }
  const guarded = ![
    'lessons',
    'folder',
    'open',
    'list',
    'assets',
    'visuals',
    'revision',
    'board',
    'board-voice-report',
    'board-history',
    'posting-history',
    'posting-settings',
  ].includes(op)
  if (guarded && pending.has(key)) throw new Error('本项目还有任务在运行，请稍后再试')
  if (guarded) pending.add(key)
  if (['preview', 'publish', 'posting-login', 'render', 'posting-deliver', 'posting-save'].includes(op))
    reviews.delete(key)
  try {
    const result = await bridge({ ...params, op })
    if (op === 'preview' && result.enabled) {
      const names = { bilibili: 'B 站', tencent: '视频号' }
      const targets = Object.keys(result.jobs) as (keyof typeof names)[]
      const ready = targets.filter((n) => result.checks[n].state === 'ready')
      if (ready.length && targets.every((n) => ['ready', 'skipped'].includes(result.checks[n].state))) {
        const detail = ready.map((n) => {
          const job = result.jobs[n]
          const collection = n === 'tencent' ? '  ·  ' + (job.collection ? '合集「' + job.collection + '」' : '不加入合集') : ''
          return names[n] + '  ·  ' + job.account + '  ·  ' + job.schedule.slice(0,16).replace('T',' ') + collection + '\n' + job.title
        }).join('\n\n')
        reviews.set(key, { token: result.review, params, detail })
      }
    }
    if (op === 'board-sheet') {
      shell.showItemInFolder(result)
      return true
    }
    if (op === 'folder') {
      const error = await shell.openPath(result)
      if (error) throw new Error(error)
      return true
    }
    return result
  } finally {
    if (guarded) pending.delete(key)
  }
})

export async function launch(visible = true) {
  await app.whenReady()
  session.defaultSession.setPermissionRequestHandler((_web, _permission, cb) => cb(false))
  const win = new BrowserWindow({
    width: 1550,
    height: 956,
    minWidth: 1000,
    minHeight: 670,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f8f9f7',
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
    },
  })
  win.setMenu(null)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.on('before-input-event', (e, input) => {
    if (input.key === 'F5' || ((input.control || input.meta) && input.key.toLowerCase() === 'r'))
      e.preventDefault()
  })
  win.on('close', (e) => {
    if (pending.size) {
      e.preventDefault()
      dialog.showMessageBoxSync(win, { message: '本地任务还在运行，请等待完成后关闭。' })
    } else if (
      (dirty || controller) &&
      dialog.showMessageBoxSync(win, {
        message: '有未保存的内容或正在生成的回答，确定放弃并退出？',
        buttons: ['继续创作', '放弃并退出'],
        defaultId: 0,
        cancelId: 0,
      }) !== 1
    )
      e.preventDefault()
    else controller?.abort()
  })
  await win.loadFile(page)
  if (visible) win.show()
  return win
}

export function start() {
  app.setName('数语 Studio')
  mkdirSync(join(__dirname, 'profile'), { recursive: true })
  app.setPath('userData', join(__dirname, 'profile'))
  if (!app.requestSingleInstanceLock()) {
    console.log('数语 Studio 已在运行，正在切回已打开的窗口。如需加载新版，请保存并退出原窗口后再启动。')
    app.quit()
  } else {
    app.on('second-instance', () => {
      const win = BrowserWindow.getAllWindows()[0]
      win?.show()
      win?.restore()
      win?.focus()
    })
    app.on('window-all-closed', () => app.quit())
    launch().then(() => console.log('数语 Studio 已打开。可在「剪辑」中调整配音连读。')).catch((error) => {
      dialog.showErrorBox('启动失败', String(error))
      app.quit()
    })
  }
}
