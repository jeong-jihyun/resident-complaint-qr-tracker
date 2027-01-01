// 시험용 관리비 엑셀. months: 'YYYY-MM', homes: 세대 수. 난방비로 달마다 금액을 다르게 만든다
import write from 'write-excel-file/node'
export const ITEMS = ['일반관리비', '청소비', '경비비', '승강기유지비', '장기수선충당금', '세대 전기', '세대 수도', '세대 난방', '온수', '공동 전기', '음식물 처리']
const BASE = [48200, 14300, 39800, 5200, 21500, 46900, 18700, 71300, 22400, 8600, 2100]
/** 첫 세대는 102동 1104호이고 늘 BASE 금액이다 */
export const amounts = (i, factor = 1) => BASE.map((v, k) => (k < 5 ? v : Math.round((v * factor * (i ? 0.9 + ((i * 7 + k * 3) % 9) / 20 : 1)) / 100) * 100))
export const unit = (i) => {
  const u = [`${101 + (i % 5)}`, `${(Math.floor(i / 20) + 1) * 100 + 1 + (Math.floor(i / 5) % 4)}`]
  return !i ? ['102', '1104'] : u.join() === '102,1104' ? ['101', '101'] : u
}
const sum = (v) => v.reduce((a, b) => a + b, 0)
export async function feeFile({ homes = 6, factor = 1, broken = false } = {}) {
  const line = ([d, h], area, v, total = sum(v)) => [{ value: `${d}동` }, { value: `${h}호` }, { value: area }, ...[...v, total].map((value) => ({ value, format: '#,##0' }))]
  const rows = [['동', '호', '전용면적(㎡)', ...ITEMS, '합계'].map((value) => ({ value, fontWeight: 'bold' }))]
  for (let i = 0; i < homes; i++) rows.push(line(unit(i), 84.95, amounts(i, factor)))
  if (broken) rows.push(line(['104', '305'], 59.98, amounts(3), sum(amounts(3)) + 1200), line(['105', '1201'], 59.98, amounts(4)), line(['105', '1201'], 59.98, amounts(4)))
  return write(rows).toBuffer()
}
