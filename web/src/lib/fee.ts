import { call } from './api'
import { load, save } from './storage'
import type { FeeRow } from './feeSheet'

/** 로그인 도구가 큰 편이라 직원이 쓸 때만 불러온다 */
const ask = async <T>(path: string, data?: unknown, seconds = 30): Promise<T> =>
  (await import('./office')).ask<T>(`/fee${path}`, data === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }, seconds)
const post = <T>(path: string, data: unknown) => call<T>(`/fee${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })

export interface Bill { month: string; due: string; items: string[]; amounts: number[]; total: number; avg: { total: number; amounts: number[] } | null }
export interface MyFee { home: { dong: string; ho: string; area: number | null }; bills: Bill[] }
export interface HomeCode { dong: string; ho: string; code: string }
export interface FeeOffice { fees: { id: string; month: string; due: string; homes: number; on: boolean; saved: string }[]; homes: number; linked: number }

export const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
export const monthName = (m: string) => `${+m.slice(5)}월`
export const dayName = (d: string) => new Date(`${d}T00:00:00+09:00`).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'Asia/Seoul' })
export const showCode = (c: string) => (c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c)
export const cleanCode = (v: string) => v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8)

/** 세대 코드를 넣고 받은 열쇠. 이 휴대폰에만 둔다 */
export const feeKey = () => load<string | null>('fee', null)
export const linkHome = (code: string) => post<{ key: string }>('/link', { code }).then((d) => { save('fee', d.key) })
export const myFee = () => post<MyFee>('/view', { key: feeKey() })
export const forget = () => save('fee', null)
export const unlinkHome = () => post('/unlink', { key: feeKey() }).then(forget)

export const feeOffice = {
  load: () => ask<FeeOffice>('/office'),
  save: (d: { month: string; due: string; items: string[]; rows: FeeRow[] }) => ask<{ homes: number; fresh: number }>('/save', d, 60),
  show: (id: string, on: boolean) => ask('/show', { id, on }),
  codes: (all: boolean) => ask<{ homes: HomeCode[] }>('/codes', { all }).then((d) => d.homes),
  recode: (dong: string, ho: string) => ask<HomeCode>('/recode', { dong, ho }),
}
