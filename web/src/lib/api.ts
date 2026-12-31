import { useEffect, useState } from 'react'
import type { ReportForm } from './reportForm'

export interface Place { name: string; complex: string; demo: boolean }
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

async function call<T>(path: string, init?: RequestInit, seconds = 20): Promise<T> {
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
  call<{ reports: MyReport[] }>('/my', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tokens }) }).then((d) => d.reports)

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

export const when = (iso: string) =>
  new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
