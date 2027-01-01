// 세대별 관리비. 보는 것은 세대 코드로 받은 열쇠가 있어야 하고, 올리기와 코드는 관리소장만
import { Fail, UUID, db, json, onlyBoss, serve, staff } from '../_shared/staff.ts'

const CODE = /^[2-9A-HJKMNP-Z]{8}$/
const KEY = /^[A-Za-z0-9_-]{32}$/
const DAY = /^\d{4}-\d{2}-\d{2}$/
const MAX = 100_000_000
const bad = (message: string) => new Fail(400, 'VALIDATION_FAILED', message)
const realDay = (v: unknown): v is string => typeof v === 'string' && DAY.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v
const int = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) <= MAX
const hash = async (t: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('')
const must = <T>({ data, error }: { data: T; error: unknown }) => {
  if (error) throw error
  return data
}
async function allow(who: string, max: number, minutes: number) {
  if (!must(await db.rpc('kok_allow', { p_who: who, p_max: max, p_minutes: minutes }))) throw new Fail(429, 'TOO_MANY', '여러 번 시도했어요. 10분쯤 뒤에 다시 해 주세요')
}
type Input = Record<string, unknown>
type Home = { id: string; dong: string; ho: string; area: number | null }

async function link(req: Request, input: Input) {
  const ip = req.headers.get('x-kok-ip') || 'unknown'
  await allow('fee:' + (await hash(ip)), 10, 10)
  const code = typeof input.code === 'string' ? input.code.toUpperCase().replace(/[^0-9A-Z]/g, '') : ''
  const home = CODE.test(code) ? (must(await db.from('kok_homes').select('id').eq('code', code).maybeSingle()) as { id: string } | null) : null
  if (!home) throw new Fail(404, 'BAD_CODE', '맞는 코드가 아니에요. 안내문을 다시 확인해 주세요')
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replaceAll('+', '-').replaceAll('/', '_')
  must(await db.from('kok_home_links').insert({ key_hash: await hash(key), home_id: home.id }))
  return json({ key })
}

async function view(input: Input) {
  const lost = new Fail(404, 'NOT_LINKED', '연결이 끊어졌어요. 관리사무소에서 새 코드를 받아 다시 적어 주세요')
  if (typeof input.key !== 'string' || !KEY.test(input.key)) throw lost
  const row = must(await db.from('kok_home_links').select('kok_homes(id,dong,ho,area)').eq('key_hash', await hash(input.key)).maybeSingle()) as unknown as { kok_homes: Home } | null
  if (!row) throw lost
  const { id, ...home } = row.kok_homes
  return json({ home, bills: must(await db.rpc('kok_fee_view', { p_home: id })) })
}

/** 화면에서 이미 확인했더라도 서버가 한 번 더 본다 */
function check(input: Input) {
  const { month, due, items, rows } = input
  if (typeof month !== 'string' || !/^\d{4}-\d{2}$/.test(month) || !realDay(`${month}-01`)) throw bad('몇 월분인지 골라 주세요')
  const gap = (new Date(`${month}-01`).getTime() - Date.now()) / 864e5
  if (gap > 62 || gap < -760) throw bad('지난 2년 안의 달만 올릴 수 있어요')
  if (!realDay(due)) throw bad('납부 마감일을 골라 주세요')
  if (!Array.isArray(items) || !items.length || items.length > 40 || items.some((n) => typeof n !== 'string' || !n.trim() || n.length > 20) || new Set(items).size !== items.length) throw bad('항목 이름을 확인해 주세요')
  if (!Array.isArray(rows) || !rows.length || rows.length > 5000) throw bad('세대는 1세대부터 5,000세대까지 올릴 수 있어요')
  const seen = new Set<string>()
  for (const r of rows) {
    const [dong, ho, area, amounts, total] = Array.isArray(r) ? r : []
    const name = `${dong}동 ${ho}호`
    if (typeof dong !== 'string' || !/^[0-9A-Za-z가-힣]{1,8}$/.test(dong) || typeof ho !== 'string' || !/^[0-9A-Za-z가-힣-]{1,8}$/.test(ho)) throw bad('동과 호를 확인해 주세요')
    if (seen.has(name)) throw bad(`${name}가 두 번 있어요`)
    seen.add(name)
    if (area !== null && !(typeof area === 'number' && area > 0 && area < 1000)) throw bad(`${name}의 전용면적을 확인해 주세요`)
    if (!Array.isArray(amounts) || amounts.length !== items.length || !amounts.every(int) || !int(total)) throw bad(`${name}의 금액을 확인해 주세요`)
    if (amounts.reduce((a, b) => a + b, 0) !== total) throw bad(`${name}의 항목을 더한 금액과 합계가 달라요`)
  }
  return { p_month: `${month}-01`, p_due: due, p_items: items, p_rows: rows }
}

serve('kok-fee', async (route, req) => {
  const input = (req.method === 'POST' ? ((await req.json().catch(() => null)) as Input | null) : null) ?? {}
  if (route === 'POST /link') return link(req, input)
  if (route === 'POST /view') return view(input)
  if (route === 'POST /unlink') {
    if (typeof input.key === 'string' && KEY.test(input.key)) must(await db.from('kok_home_links').delete().eq('key_hash', await hash(input.key)))
    return json({ ok: true })
  }
  const me = await staff(req)
  onlyBoss(me)
  const homes = () => db.from('kok_homes').select('dong,ho,code,kok_home_links(key_hash)').eq('complex_id', me.complex_id).order('dong').order('ho')
  if (route === 'GET /office') return json(must(await db.rpc('kok_fee_office', { p_complex: me.complex_id })))
  if (route === 'POST /save') {
    const d = must(await db.rpc('kok_fee_save', { p_me: me.id, ...check(input) })) as { error?: string; fee: string; rev: number; homes: number; fresh: number }
    if (d.error) throw new Fail(403, d.error, '관리소장만 할 수 있어요')
    // 다시 올리면서 빠진 세대의 예전 금액
    must(await db.from('kok_fee_rows').delete().eq('fee_id', d.fee).lt('rev', d.rev))
    return json({ homes: d.homes, fresh: d.fresh })
  }
  if (route === 'POST /show') {
    if (typeof input.id !== 'string' || !UUID.test(input.id)) throw bad('보낸 내용을 읽지 못했어요')
    const rows = must(await db.from('kok_fees').update({ is_open: input.on === true }).eq('id', input.id).eq('complex_id', me.complex_id).select('id')) as unknown[]
    if (!rows.length) throw new Fail(404, 'NOT_FOUND', '찾을 수 없어요. 화면을 새로 열어 주세요')
    return json({ ok: true })
  }
  if (route === 'POST /codes') {
    // 한 번에 1,000줄까지만 주므로 나누어 읽는다
    const out: { dong: string; ho: string; code: string }[] = []
    for (let i = 0; ; i += 1000) {
      const part = must(await homes().range(i, i + 999)) as { dong: string; ho: string; code: string; kok_home_links: unknown[] }[]
      for (const { kok_home_links: links, ...h } of part) if (input.all === true || !links.length) out.push(h)
      if (part.length < 1000) break
    }
    return json({ homes: out })
  }
  if (route === 'POST /recode') {
    const home = must(await db.from('kok_homes').select('id,dong,ho').eq('complex_id', me.complex_id).eq('dong', String(input.dong ?? '')).eq('ho', String(input.ho ?? '')).maybeSingle()) as Home | null
    if (!home) throw new Fail(404, 'NO_HOME', '올린 관리비에 없는 세대예요. 동과 호를 확인해 주세요')
    const code = must(await db.rpc('kok_home_code')) as string
    must(await db.from('kok_homes').update({ code }).eq('id', home.id))
    must(await db.from('kok_home_links').delete().eq('home_id', home.id))
    return json({ dong: home.dong, ho: home.ho, code })
  }
  throw new Fail(404, 'NOT_FOUND', '없는 주소예요')
})
