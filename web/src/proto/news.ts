// 화면 시안용 예시 소식. 서버에 저장하지 않고, 화면을 새로 열면 처음으로 돌아간다
import { useSyncExternalStore } from 'react'

export const KINDS = ['공지', '반상회', '행사', '마트'] as const
export type Kind = (typeof KINDS)[number]
export interface News {
  id: number; kind: Kind; title: string; body: string; photos: string[]
  /** 모임과 행사: 여는 때와 곳 / 마트: 가게 이름과 할인 기간 */
  at?: string; place?: string; shop?: string; from?: string; to?: string
  /** 마트가 직접 운영하는 전단지 페이지. 있으면 사진 대신 이 주소를 연다 */
  link?: string
  top: boolean; by: string; posted: string
}
const day = (n: number) => new Date(Date.now() + 9 * 36e5 + n * 864e5).toISOString().slice(0, 10)
export const today = () => day(0)
let list: News[] = [
  { id: 1, kind: '공지', top: true, title: '103동 엘리베이터 2호기 점검', body: '1월 4일 오전 10시부터 12시까지 정기 점검을 합니다. 점검하는 동안 2호기는 쓸 수 없어요. 1호기를 이용해 주세요.', photos: [], by: '관리사무소', posted: day(0) },
  { id: 2, kind: '반상회', top: false, title: '1월 반상회', body: '이야기할 내용\n1. 지하주차장 조명 교체\n2. 분리수거장 이용 시간\n3. 놀이터 바닥 보수\n\n오시지 못하면 관리사무소에 의견을 남겨 주세요.', at: `${day(7)}T19:00`, place: '관리동 2층 회의실', photos: [], by: '관리사무소', posted: day(-1) },
  { id: 3, kind: '행사', top: false, title: '새해 어린이 놀이 한마당', body: '아이들과 함께 제기차기, 윷놀이를 해요. 따뜻한 옷을 입고 오세요. 참가비는 없습니다.', at: `${day(9)}T14:00`, place: '중앙 놀이터', photos: ['/photos/kids.jpg'], by: '관리사무소', posted: day(-1) },
  { id: 4, kind: '공지', top: false, title: '새해 첫날 분리수거 안내', body: '1월 1일은 수거 차가 오지 않아요. 2일부터 평소처럼 내놓아 주세요.', photos: [], by: '관리사무소', posted: day(-3) },
  { id: 7, kind: '마트', top: false, title: '이번 주 전단지', shop: '이마트', link: 'https://eapp.emart.com/leaflet/leafletView_EL.do', body: '', photos: [], by: '관리사무소', posted: day(0) },
  { id: 5, kind: '마트', top: false, title: '새해맞이 특가', shop: '햇살마트', from: day(1), to: day(5), body: '단지 정문 건너편, 오전 9시부터 밤 10시까지. 3만 원부터 배달', photos: ['/photos/flyer1.jpg'], by: '관리사무소', posted: day(0) },
  { id: 6, kind: '마트', top: false, title: '주말 장보기', shop: '새벽상회', from: day(2), to: day(3), body: '후문 상가 1층, 오전 8시부터 저녁 8시까지', photos: ['/photos/flyer2.jpg'], by: '관리사무소', posted: day(0) },
]
const heard = new Set<() => void>()
const change = (next: News[]) => { list = next; heard.forEach((f) => f()) }
export const useNews = () => useSyncExternalStore((f) => (heard.add(f), () => heard.delete(f)), () => list)
export const saveNews = (n: Omit<News, 'id' | 'posted' | 'by'> & { id?: number }) =>
  change(n.id ? list.map((x) => (x.id === n.id ? { ...x, ...n, id: x.id } : x)) : [{ ...n, id: Math.max(0, ...list.map((x) => x.id)) + 1, by: '관리사무소', posted: today() }, ...list])
export const removeNews = (id: number) => change(list.filter((x) => x.id !== id))

/** 끝난 모임, 행사, 할인은 입주민에게 보이지 않는다 */
export const ended = (n: News) => (n.to ?? n.at?.slice(0, 10) ?? today()) < today()
export const order = (a: News, b: News) => +b.top - +a.top || b.posted.localeCompare(a.posted) || b.id - a.id
const D = ['일', '월', '화', '수', '목', '금', '토']
export const dayText = (s: string) => { const d = new Date(`${s.slice(0, 10)}T00:00`); return `${d.getMonth() + 1}월 ${d.getDate()}일(${D[d.getDay()]})` }
export const timeText = (s: string) => { const [h, m] = s.slice(11, 16).split(':').map(Number); return `${dayText(s)} ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${m ? ` ${m}분` : ''}` }
export const saleText = (n: News) => (n.from! > today() ? `${dayText(n.from!)}부터` : n.to === today() ? '오늘까지' : `${dayText(n.to!)}까지`)
