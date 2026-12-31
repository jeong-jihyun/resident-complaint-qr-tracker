// 시안용 예시 값. 저장하지 않고 화면을 새로 열면 처음으로 돌아간다
export const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
/** [항목, 이번 달, 지난달, 작년 같은 달, 같은 평형 평균] */
export type Line = [string, number, number, number, number]
export interface Bill { month: string; label: string; due: string; lines: Line[] }
const DEC: Line[] = [
  ['일반관리비', 48200, 48200, 46100, 48200], ['청소비', 14300, 14300, 13600, 14300], ['경비비', 39800, 39800, 38200, 39800], ['승강기유지비', 5200, 5200, 5000, 5200],
  ['장기수선충당금', 21500, 21500, 19800, 21500], ['세대 전기', 46900, 43100, 48800, 51200], ['세대 수도', 18700, 19900, 17600, 21400], ['세대 난방', 71300, 38600, 79200, 82500], ['온수', 22400, 20300, 23900, 25100], ['공동 전기', 8600, 8100, 8900, 8600], ['음식물 처리', 2100, 2300, 1900, 2500],
]
const NOV: Line[] = DEC.map(([n, , prev, year, avg]) => [n, prev, Math.round((prev * (n.includes('난방') ? 0.46 : 0.98)) / 100) * 100, Math.round((year * (n.includes('난방') ? 0.52 : 0.97)) / 100) * 100, Math.round((avg * (n.includes('난방') ? 0.55 : 0.98)) / 100) * 100])
export const BILLS: Bill[] = [{ month: '2026-12', label: '12월', due: '1월 31일(일)', lines: DEC }, { month: '2026-11', label: '11월', due: '12월 31일(목)', lines: NOV }]
export const sum = (b: Bill, i: 1 | 2 | 3 | 4) => b.lines.reduce((a, l) => a + l[i], 0)
export const CODE = '7K3M-92QF'
export const state = { linked: false, open: true, codes: 212 }
