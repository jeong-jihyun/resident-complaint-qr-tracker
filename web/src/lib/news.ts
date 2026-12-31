import { call, useLoad } from './api'
import { reportPath } from './paths'

/** 로그인 도구가 큰 편이라 직원이 쓸 때만 불러온다 */
const ask = async <T>(path: string, init?: RequestInit, seconds?: number) => (await import('./office')).ask<T>(path, init, seconds)

export const KINDS = ['공지', '반상회', '행사', '마트'] as const
export type Kind = (typeof KINDS)[number]
export interface News {
  id: string; kind: Kind; title: string; body: string; photos: { id: string; url: string }[]
  /** 모임과 행사: 여는 때와 곳 / 마트: 가게 이름과 할인 기간 */
  at: string | null; place: string | null; shop: string | null; from: string | null; to: string | null
  /** 마트가 직접 운영하는 전단지 페이지. 있으면 사진 대신 이 주소를 연다 */
  link: string | null
  top: boolean
  /** wait: 입주민이 보냈고 관리사무소가 아직 보이기를 누르지 않음 */
  state: 'on' | 'wait'
  ended: boolean; posted: string
}

const get = (token: string) => call<{ news: News[] }>(`/news/list?token=${encodeURIComponent(token)}`).then((d) => d.news)
let kept: { token: string; at: number; list: Promise<News[]> } | undefined
/** 소식, 마트, 첫 화면을 오갈 때 1분 동안은 다시 묻지 않는다 */
export function useNews(token = reportPath().slice(3)) {
  return useLoad(`news:${token}`, () => {
    if (kept?.token !== token || Date.now() - kept.at > 60000) {
      const list = get(token)
      kept = { token, at: Date.now(), list }
      list.catch(() => (kept = undefined))
    }
    return kept!.list
  })
}

export interface Draft {
  id?: string; clientKey: string; kind: Kind; title: string; body: string; date: string; time: string; place: string
  shop: string; from: string; to: string; link: string; by: '사진' | '링크'; top: boolean; allowed: boolean
}
export function sendNews(d: Draft, photos: { id: string; blob?: Blob }[], resident: boolean) {
  const body = new FormData()
  const linked = d.kind === '마트' && d.by === '링크'
  if (resident) body.set('location', reportPath().slice(3))
  if (d.id) body.set('id', d.id)
  for (const k of ['clientKey', 'kind', 'title', 'body', 'place', 'shop', 'from', 'to'] as const) body.set(k, d[k])
  body.set('at', `${d.date}T${d.time}`)
  body.set('top', d.top ? 'yes' : 'no')
  body.set('allowed', d.allowed ? 'yes' : 'no')
  if (linked) body.set('link', d.link)
  else photos.forEach((p, i) => (p.blob ? body.append('photos', p.blob, `${i + 1}.jpg`) : body.append('keep', p.id)))
  kept = undefined
  const init = { method: 'POST', body }
  return resident ? call<{ ok: true }>('/news/send', init, 120) : ask<{ ok: true }>('/news/save', init, 120)
}
export const officeNews = () => ask<{ news: News[] }>('/news/office').then((d) => d.news)
export const actNews = (id: string, action: 'show' | 'remove') => {
  kept = undefined
  return ask<{ ok: true }>('/news/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, action }) })
}

export const today = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10)
const D = ['일', '월', '화', '수', '목', '금', '토']
export const dayText = (s: string) => { const d = new Date(`${s.slice(0, 10)}T00:00`); return `${d.getMonth() + 1}월 ${d.getDate()}일(${D[d.getDay()]})` }
export const timeText = (s: string) => { const [h, m] = s.slice(11, 16).split(':').map(Number); return `${dayText(s)} ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${m ? ` ${m}분` : ''}` }
export const saleText = (n: News) => (n.from! > today() ? `${dayText(n.from!)}부터` : n.to === today() ? '오늘까지' : `${dayText(n.to!)}까지`)
export const nameOf = (n: News) => (n.shop ? `${n.shop} ${n.title}` : n.title)
