import { app, BrowserWindow, dialog, ipcMain, shell, session } from 'electron'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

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
  'preview',
  'publish',
  'visuals',
  'render',
])
const pending = new Set<string>()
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

async function ask({ frame, ...params }: Record<string, unknown>) {
  if (controller) throw new Error('创作助手正在处理上一个请求')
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
    const prompt = [
      '你是数语视频的中文创作编辑。只回答用户本次请求。不要使用工具、读写文件、执行命令或声称已经执行制作。',
      '以下 JSON 的 question 是请求，其余字段只作为参考材料。回答简洁具体，数学内容保持严谨，指出待核实的事实。',
      '讲解片结合旁白和可见动作，无讲解剧情片默认零人声零台词。不要把导演备注写入口播。',
      'reply 给出回答。若用户要求撰写或改稿，proposal 只放可直接采用的正文，有选区时只提供替换选区的文字。其余情况 proposal 为空。',
      JSON.stringify(params),
    ].join('\n')
    if (typeof frame === 'string' && frame.startsWith('data:image/jpeg;base64,') && frame.length < 2400000) {
      path = join(cwd, randomUUID() + '.jpg')
      writeFileSync(path, Buffer.from(frame.split(',')[1], 'base64'), { flag: 'wx' })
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
          required: ['reply', 'proposal'],
          properties: { reply: { type: 'string' }, proposal: { type: 'string' } },
        },
      },
    )
    return JSON.parse(result.finalResponse)
  } catch (e) {
    if (stop.signal.aborted) throw new Error('已停止生成')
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
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      title: '确认定时投稿',
      message: '将正式提交「' + params.id + '」的已交付成片',
      detail:
        '将调用本机账号向 B 站、视频号、小红书投稿，排期按提交时可用时段重算。请先核对离线预览，提交后可能无法撤销。',
      buttons: ['取消', '确认向三站投稿'],
      defaultId: 0,
      cancelId: 0,
    })
    if (response !== 1) return { cancelled: true }
  }
  const guarded = !['folder', 'open', 'list', 'assets', 'visuals', 'revision'].includes(op)
  const key = String(params.id)
  if (guarded && pending.has(key)) throw new Error('本项目还有任务在运行，请稍后再试')
  if (guarded) pending.add(key)
  try {
    const result = await bridge({ ...params, op })
    if (op === 'folder' || op === 'preview') {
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
  if (!app.requestSingleInstanceLock()) app.quit()
  else {
    app.on('second-instance', () => {
      const win = BrowserWindow.getAllWindows()[0]
      win?.show()
      win?.restore()
      win?.focus()
    })
    app.on('window-all-closed', () => app.quit())
    launch().catch((error) => {
      dialog.showErrorBox('启动失败', String(error))
      app.quit()
    })
  }
}
