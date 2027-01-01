// 관리비 엑셀 읽기. 첫 줄 이름을 보고 동, 호, 전용면적, 합계를 찾고 나머지는 모두 항목으로 본다
export type Cell = string | number | boolean | Date | null | undefined
/** [동, 호, 전용면적, 항목별 금액, 합계] */
export type FeeRow = [string, string, number | null, number[], number]
export interface Problem { where: string; why: string }
export interface Sheet { items: string[]; rows: FeeRow[]; problems: Problem[]; areas: number[] }

const text = (v: Cell) => (v === null || v === undefined ? '' : String(v)).trim()
const bare = (v: Cell) => text(v).replace(/[\s()㎡/]|m2|m²/gi, '')
const AREA = ['전용면적', '전용', '면적']
const TOTAL = ['합계', '총액', '총합계', '납부금액', '납부할금액', '당월부과액', '부과액', '계']
const SKIP = ['평형', '타입', '성명', '이름', '세대주', '입주자', '연락처', '전화번호', '휴대폰', '비고', '번호', '순번', 'No', 'NO']

/** 빈칸은 0원. 숫자로 읽을 수 없으면 null */
export function amount(v: Cell): number | null {
  const s = text(v).replace(/[,\s원]/g, '')
  if (!s || s === '-') return 0
  const minus = /^[-−△▲]|^\(.*\)$/.test(s)
  const n = Number(s.replace(/^[-−△▲+]|[()]/g, ''))
  return Number.isFinite(n) ? Math.round(minus ? -n : n) : null
}
export const unitName = (dong: string, ho: string) => `${dong}동 ${ho}호`
const part = (v: Cell, end: string) => bare(v).replace(new RegExp(`${end}$`), '')
export const byUnit = (a: { dong: string; ho: string }, b: { dong: string; ho: string }) => a.dong.localeCompare(b.dong, 'ko', { numeric: true }) || a.ho.localeCompare(b.ho, 'ko', { numeric: true })

export function readFees(cells: Cell[][]): Sheet {
  const top = cells.findIndex((r, i) => i < 20 && r.some((c) => bare(c) === '동') && r.some((c) => ['호', '호수'].includes(bare(c))))
  if (top < 0) throw new Error('‘동’과 ‘호’가 적힌 제목 줄을 찾지 못했어요. 양식 파일을 받아 그 모양에 맞춰 주세요')
  const names = cells[top].map(bare)
  const find = (list: string[]) => list.map((n) => names.indexOf(n)).find((i) => i >= 0) ?? -1
  const [dongAt, hoAt, areaAt, totalAt] = [names.indexOf('동'), find(['호', '호수']), find(AREA), find(TOTAL)]
  const at = names.flatMap((n, i) => (n && ![dongAt, hoAt, areaAt, totalAt].includes(i) && !SKIP.includes(n) ? [i] : []))
  const items = at.map((i) => text(cells[top][i]).replace(/\s+/g, ' '))
  if (!items.length) throw new Error('금액 항목을 찾지 못했어요. 제목 줄에 일반관리비 같은 항목 이름이 있어야 해요')
  if (items.length > 40) throw new Error('항목은 40개까지 올릴 수 있어요')
  const long = items.find((n) => n.length > 20)
  if (long) throw new Error(`항목 이름이 너무 길어요: ${long.slice(0, 20)}…`)
  const twice = items.find((n, i) => items.indexOf(n) !== i)
  if (twice) throw new Error(`같은 항목 이름이 두 번 있어요: ${twice}`)

  const problems: Problem[] = []
  const good = new Map<string, FeeRow>()
  const seen = new Set<string>()
  cells.slice(top + 1).forEach((r, i) => {
    const line = `${top + i + 2}번째 줄`
    const [dong, ho] = [part(r[dongAt], '동'), part(r[hoAt], '호')]
    if (r.every((c) => !text(c)) || /합계|소계|총계|^계$/.test(dong)) return
    if (!/^[0-9A-Za-z가-힣]{1,8}$/.test(dong) || !/^[0-9A-Za-z가-힣-]{1,8}$/.test(ho)) return void problems.push({ where: line, why: '동이나 호가 비었거나 읽을 수 없어요.' })
    const name = unitName(dong, ho)
    if (seen.has(name)) {
      if (good.delete(name) || !problems.some((p) => p.where === name)) problems.push({ where: name, why: '같은 세대가 두 번 있어요.' })
      return
    }
    seen.add(name)
    const values = at.map((c) => amount(r[c]))
    const wrong = values.findIndex((v) => v === null || Math.abs(v) > 1e8)
    if (wrong >= 0) return void problems.push({ where: name, why: `${items[wrong]} 금액을 읽을 수 없어요.` })
    const sum = (values as number[]).reduce((a, b) => a + b, 0)
    const total = totalAt < 0 || !text(r[totalAt]) ? sum : amount(r[totalAt])
    if (total === null) return void problems.push({ where: name, why: '합계를 읽을 수 없어요.' })
    if (total !== sum) return void problems.push({ where: name, why: `항목을 더한 금액과 합계가 ${Math.abs(total - sum).toLocaleString('ko-KR')}원 달라요.` })
    const area = areaAt < 0 ? 0 : parseFloat(bare(r[areaAt]))
    good.set(name, [dong, ho, area > 0 && area < 1000 ? Math.round(area * 100) / 100 : null, values as number[], total])
  })
  const rows = [...good.values()]
  if (!rows.length && !problems.length) throw new Error('제목 줄 아래에 세대가 없어요')
  return { items, rows, problems, areas: [...new Set(rows.flatMap((r) => r[2] ?? []))].sort((a, b) => a - b) }
}

export const ITEMS = ['일반관리비', '청소비', '경비비', '승강기유지비', '장기수선충당금', '세대 전기', '세대 수도', '세대 난방', '온수', '공동 전기', '음식물 처리']
export async function readFile(file: File): Promise<Sheet> {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('엑셀 파일(.xlsx)만 읽을 수 있어요. 예전 형식이면 엑셀에서 ‘다른 이름으로 저장’으로 .xlsx를 골라 주세요')
  if (file.size > 10 * 1024 * 1024) throw new Error('파일이 너무 커요. 10MB까지 올릴 수 있어요')
  const { readSheet } = await import('read-excel-file/browser')
  const cells = await readSheet(file).catch(() => { throw new Error('파일을 열지 못했어요. 암호가 걸려 있으면 풀고 다시 올려 주세요') })
  return readFees(cells as unknown as Cell[][])
}
export async function saveTemplate() {
  const { default: write } = await import('write-excel-file/browser')
  const head = ['동', '호', '전용면적', ...ITEMS, '합계'].map((value) => ({ value, fontWeight: 'bold' as const, backgroundColor: '#FFF0E7' }))
  const line = (dong: string, ho: string, area: number, v: number[]) => [{ value: dong }, { value: ho }, { value: area }, ...[...v, v.reduce((a, b) => a + b, 0)].map((value) => ({ value, format: '#,##0' }))]
  const rows = [head, line('101', '101', 59.98, [39200, 11600, 32300, 4200, 17400, 31500, 14200, 42800, 15900, 7000, 1800]), line('101', '102', 84.95, [48200, 14300, 39800, 5200, 21500, 46900, 18700, 71300, 22400, 8600, 2100])]
  await write(rows, { columns: head.map((h) => ({ width: Math.max(9, h.value.length * 2 + 2) })) }).toFile('콕접수_관리비_양식.xlsx')
}
