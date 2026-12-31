import { useEffect, useState } from 'react'
import type { ReportForm } from './reportForm'

export interface Place { name: string; complex: string; demo: boolean; keep: number }
export interface Receipt { no: string; token: string; createdAt: string }
export interface MyReport {
  no: string; category: string; text: string; status: string; createdAt: string; token: string
  location: string; photoCount: number; photo: string | null
}
export class ApiError extends Error {
  constructor(public code: string, message: string) {
    super(message)
  }
}

export async function call<T>(path: string, init?: RequestInit, seconds = 20): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, { ...init, signal: AbortSignal.timeout(seconds * 1000) })
  } catch {
    throw new ApiError('NETWORK', '인터넷 연결을 확인하고 다시 시도해 주세요')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw new ApiError(data?.error?.code ?? 'SERVER', data?.error?.message ?? '잠시 문제가 생겼어요. 조금 뒤 다시 시도해 주세요')
  return data as T
}

const post = <T>(path: string, data: unknown) =>
  call<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }, 30)

export function sendReport(p: { location: string; category: string; form: ReportForm; photos: Blob[]; clientKey: string }) {
  const body = new FormData()
  body.set('location', p.location)
  body.set('category', p.category)
  body.set('text', p.form.text.trim())
  body.set('unit', p.form.unit.trim())
  body.set('email', p.form.email.trim())
  body.set('agreed', p.form.agreed ? 'yes' : 'no')
  body.set('clientKey', p.clientKey)
  p.photos.forEach((b, i) => body.append('photos', b, `${i + 1}.jpg`))
  return call<Receipt>('/reports', { method: 'POST', body }, 120)
}

export const fetchMine = (tokens: string[]) =>
  post<{ reports: MyReport[] }>('/my', { tokens }).then((d) => d.reports)

export interface Tracked {
  no: string; category: string; text: string; status: string; createdAt: string; location: string; demo: boolean
  photos: string[]
  logs: { id: number; status: string; memo: string | null; by: string; at: string; photos: string[] }[]
  canCancel: boolean
  /** 보관 기간이 지나 동·호수, 이메일, 사진을 지운 민원 */
  erased: boolean
  reopenUntil: string | null
}
export const fetchReport = (token: string) => post<Tracked>('/report', { token })
export const actOnReport = (token: string, action: 'reopen', memo = '') => post<Tracked>('/report/action', { token, action, memo })

export interface Editable { category: string; text: string; unit: string; email: string; photos: { id: string; url: string }[] }
export const loadMine = (token: string, key: string) => post<Editable>('/own/load', { token, key })
export const deleteMine = (token: string, key: string) => post<{ ok: true }>('/own/delete', { token, key })
export function editMine(p: { token: string; key: string; category: string; form: ReportForm; keep: string[]; photos: Blob[] }) {
  const body = new FormData()
  body.set('token', p.token)
  body.set('key', p.key)
  body.set('category', p.category)
  body.set('text', p.form.text.trim())
  body.set('unit', p.form.unit.trim())
  body.set('email', p.form.email.trim())
  p.keep.forEach((id) => body.append('keep', id))
  p.photos.forEach((b, i) => body.append('photos', b, `${i + 1}.jpg`))
  return call<{ ok: true }>('/own/edit', { method: 'POST', body }, 120)
}

export type Loaded<T> = { state: 'loading' } | { state: 'error'; error: ApiError; retry: () => void } | { state: 'ready'; data: T }

/** 불러오는 중, 실패(다시 시도), 완료를 한 모양으로 다룬다. key가 바뀌면 다시 부른다 */
export function useLoad<T>(key: string, run: () => Promise<T>): Loaded<T> {
  const [turn, setTurn] = useState(0)
  const [result, setResult] = useState<{ key: string; value: Loaded<T> }>()
  const now = `${key}#${turn}`
  useEffect(() => {
    let alive = true
    run().then(
      (data) => alive && setResult({ key: now, value: { state: 'ready', data } }),
      (error: ApiError) => alive && setResult({ key: now, value: { state: 'error', error, retry: () => setTurn((t) => t + 1) } }),
    )
    return () => {
      alive = false
    }
    // run은 key로만 달라진다
  }, [now])
  return result?.key === now ? result.value : { state: 'loading' }
}

const places = new Map<string, Promise<Place>>()
export const usePlace = (token: string) =>
  useLoad(`place:${token}`, () => {
    let p = places.get(token)
    if (!p) {
      p = call<Place>(`/location?token=${encodeURIComponent(token)}`)
      places.set(token, p)
      p.catch(() => places.delete(token))
    }
    return p
  })

export function ago(iso: string) {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000))
  return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`
}

export const when = (iso: string) =>
  new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
