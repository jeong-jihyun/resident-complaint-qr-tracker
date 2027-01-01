import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { ApiError, call } from './api'
import { save } from './storage'

/** 화면을 쓰는 중에 로그인이 풀렸음을 알리는 이름 */
export const LOGIN_LOST = 'kok-login-lost'
// 로그인에만 쓴다. 공개해도 되는 열쇠이고, 표는 직접 읽을 수 없다
const URL_ = 'https://vvnbwfkmjaxgwjfrrbvk.supabase.co'
const KEY = 'sb_publishable_euxWhCbSijGQmKVjqc5imQ_sxpbcxJ_'
// 로그인 정보는 'kok.staff'에 저장된다. storage.ts의 save('staff')와 같은 자리이므로 그 이름을 쓰면 안 된다
let client: SupabaseClient | undefined
const auth = () => (client ??= createClient(URL_, KEY, { auth: { flowType: 'pkce', detectSessionInUrl: false, storageKey: 'kok.staff' } })).auth

export const PROVIDERS = [['kakao', '카카오로 로그인'], ['custom:naver', '네이버로 로그인'], ['google', 'Google로 로그인']] as const
export async function login(provider: string) {
  const { error } = await auth().signInWithOAuth({ provider: provider as 'google', options: { redirectTo: `${location.origin}/office/auth` } })
  if (error) throw new ApiError('LOGIN', '로그인 화면을 열지 못했어요. 다시 시도해 주세요')
}
export const finishLogin = async (code: string) => !(await auth().exchangeCodeForSession(code)).error
export const logout = () => { save('staffDevice', null); return auth().signOut({ scope: 'local' }) }
export const hasSession = async () => !!(await testAuth()) || !!(await auth().getSession()).data.session

/** GitHub Actions 자동 점검이 넣어 주는 1회용 신분증. 서버가 진짜인지 확인하고 점검 단지만 열어 준다 */
const testAuth = async () => sessionStorage.getItem('kok.check')

export async function ask<T>(path: string, init: RequestInit = {}, seconds = 30): Promise<T> {
  try {
    return await send<T>(path, init, seconds)
  } catch (e) {
    if (e instanceof ApiError && e.code === 'LOGIN' && path !== '/me') dispatchEvent(new Event(LOGIN_LOST))
    throw e
  }
}
async function send<T>(path: string, init: RequestInit, seconds: number): Promise<T> {
  const test = await testAuth()
  const token = test ?? (await auth().getSession()).data.session?.access_token
  if (!token) throw new ApiError('LOGIN', '로그인이 필요해요')
  const headers = new Headers(init.headers)
  headers.set('x-kok-auth', token)
  if (test) headers.set('x-kok-test-role', sessionStorage.getItem('kok.check.role') ?? 'boss')
  return call<T>(/^\/(setup|news|fee)\//.test(path) ? path : `/office${path}`, { ...init, headers }, seconds)
}
const post = <T = { ok: true }>(path: string, data: unknown) => ask<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })

export interface Me { id: string; name: string; job: string; role: 'boss' | 'worker'; complex: string; /** 입주민 화면을 열어 볼 위치. 쓰는 QR이 없으면 null */ place: string | null }
export interface Row {
  id: string; no: string; location: string; category: string; text: string; status: string; createdAt: string
  open: boolean; late: boolean; due: number; repeat: number; photoCount: number; photo: string | null
  assignee: { id: string; name: string } | null
}
export interface Detail {
  id: string; unit: string | null; email: boolean; erased: boolean; mail: { kind: string; state: 'wait' | 'sent' | 'fail' | 'skip' | 'test' } | null; memo: string; photos: string[]
  logs: { id: number; status: string; memo: string | null; by: string; at: string; photos: string[] }[]
}
export interface Member { id: string; name: string; job: string; role: 'boss' | 'worker'; categories: string[]; hours: string; active: boolean; joined: boolean; me: boolean }

export interface Place { id: string; building: string; name: string; token: string; active: boolean; total: number; open: number }
export interface Setup { name: string; households: number | null; hours: string; due: Record<string, number>; keep: number; cleanedAt: string | null; cleaned: number }

export const office = {
  locations: () => ask<{ locations: Place[] }>('/setup/locations').then((d) => d.locations),
  saveLocation: (p: { id?: string; building: string; name: string; active: boolean }) => post('/setup/locations', p),
  settings: () => ask<Setup>('/setup/settings'),
  saveSettings: (s: Omit<Setup, 'cleanedAt' | 'cleaned'>) => post('/setup/settings', s),
  me: () => ask<Me>('/me'),
  reports: () => ask<{ reports: Row[] }>('/reports').then((d) => d.reports),
  report: (id: string) => post<Detail>('/report', { id }),
  assign: (id: string, staff: string, from: string) => post('/assign', { id, staff, from }),
  memo: (id: string, memo: string) => post('/memo', { id, memo }),
  staff: () => ask<{ staff: Member[] }>('/staff').then((d) => d.staff),
  saveStaff: (m: Partial<Member>) => post('/staff', m),
  invite: (id: string) => post<{ code: string }>('/invite', { id }),
  join: (code: string) => post('/join', { code }),
  status(p: { id: string; from: string; to: string; memo: string; photos: Blob[] }) {
    const body = new FormData()
    for (const k of ['id', 'from', 'to', 'memo'] as const) body.set(k, p[k])
    p.photos.forEach((b, i) => body.append('photos', b, `${i + 1}.jpg`))
    return ask<{ ok: true }>('/status', { method: 'POST', body }, 120)
  },
}
