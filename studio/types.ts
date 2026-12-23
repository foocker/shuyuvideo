export type Kind = 'ideas' | 'brief' | 'script' | 'direction' | 'review'
export type View = 'ideas' | 'script' | 'board' | 'edit' | 'assets' | 'publish' | 'review'
export type Film = { id: string; title: string; cover?: string; ready: boolean; mode: string }
export type Doc = { name: string; text: string; hash: string; locked: boolean; versions: string[] }
export type Shot = {
  id: string
  start: number
  end: number
  subject?: string
  action?: string
  index: number
}
export type Media = { name: string; url: string; label: string }
export type AudioItem = {
  id: string
  title: string
  category: string
  url: string
  style: string
  use: string
  license: string
  author: string
}
import type { Area, Mark, ShotPrompt, VoiceCue } from './boardModel'
import type { Proposal } from './edits'
export type Message = {
  role: 'user' | 'assistant'
  text: string
  proposal?: string
  ref?: Mark
  design?: ShotPrompt
  changes?: Proposal
  shotId?: string
}
export type Turn = { kind: Kind; before: string; start: number; end: number }
export type Picture = {
  at: number
  body?: number
  start: number
  end: number
  shot?: Shot
  cue?: string
  rect?: Area | null
  selected?: boolean
}
export type Project = {
  id: string
  docs: Partial<Record<Kind, Doc>>
  video?: string
  cover?: string
  delivered: boolean
  composed: boolean
  clock?: {
    duration: number
    shots: Shot[]
    tracks: { voice: VoiceCue[] }
  }
  warning: string
  versions: Media[]
  chat: Message[]
  posts: { platform: 'bilibili' | 'tencent'; state: string; schedule: string; started: string }[]
  metrics: Record<string, { plays: string; likes: string; favorites: string; completion: string }>
}
declare global {
  interface Window {
    studio: { run: <T = any>(op: string, params?: object) => Promise<T>; dirty: (v: boolean) => void }
  }
}
export const api = window.studio.run
export const clock = (t: number) =>
  [Math.floor(t / 60), Math.floor(t % 60)].map((x) => String(x).padStart(2, '0')).join(':')
export const message = (e: unknown) =>
  String(e)
    .replace(/^.*?Error: /, '')
    .replace(/^Error invoking remote method 'studio': Error: /, '')
export const labels: Record<Kind, string> = {
  ideas: '选题本',
  brief: '创作简报',
  script: '口播稿',
  direction: '导演稿',
  review: '复盘笔记',
}
