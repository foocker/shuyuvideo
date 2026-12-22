import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('studio', {
  run: (op: string, params: object = {}) => ipcRenderer.invoke('studio', op, params),
  dirty: (value: boolean) => ipcRenderer.send('studio:dirty', value),
})
