// 관리소장이 쓰는 위치 QR과 단지 설정
import { CATEGORIES, Fail, UUID, db, json, onlyBoss, serve, staff } from '../_shared/staff.ts'

const MESSAGES: Record<string, [number, string]> = {
  FORBIDDEN: [403, '관리소장만 할 수 있어요'],
  DUPLICATE: [409, '이미 있는 위치예요'],
  TOO_MANY: [409, '위치는 500곳까지 만들 수 있어요'],
  NOT_FOUND: [404, '찾을 수 없는 위치예요. 목록을 새로 열어 주세요'],
}
const bad = (message: string) => new Fail(400, 'VALIDATION_FAILED', message)
const text = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim()

/** QR에 들어가는 임의의 글자. 헷갈리는 글자를 빼고 16자 */
function newToken() {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789'
  return [...crypto.getRandomValues(new Uint8Array(64))].filter((n) => n < 248).slice(0, 16).map((n) => letters[n % 31]).join('')
}

serve('kok-setup', async (route, req) => {
  const me = await staff(req)
  onlyBoss(me)
  if (route === 'GET /locations') {
    const { data, error } = await db.rpc('kok_locations_list', { p_complex: me.complex_id })
    if (error) throw error
    return json({ locations: data })
  }
  if (route === 'GET /settings') {
    const { data, error } = await db.from('kok_complexes').select('name,households,hours,due,keep_days,cleaned_at,cleaned_count').eq('id', me.complex_id).single()
    if (error) throw error
    return json({ name: data.name, households: data.households, hours: data.hours, due: data.due, keep: data.keep_days, cleanedAt: data.cleaned_at, cleaned: data.cleaned_count })
  }
  const input = (await req.json().catch(() => null)) ?? {}
  if (route === 'POST /locations') {
    const building = text(input.building) || '공용'
    const short = text(input.name)
    if (building.length > 8) throw bad('동은 8자까지 적을 수 있어요')
    if (!short || short.length > 20) throw bad('위치 이름은 1자에서 20자까지 적어 주세요')
    const { data, error } = await db.rpc('kok_location_save', {
      p_me: me.id, p_id: typeof input.id === 'string' && UUID.test(input.id) ? input.id : null, p_building: building,
      p_name: building === '공용' ? short : `${building} ${short}`, p_active: input.active !== false, p_token: newToken(),
    })
    if (error) throw error
    if (data !== 'OK') {
      const [status, message] = MESSAGES[data as string] ?? [500, '처리하지 못했어요']
      throw new Fail(status, data, message)
    }
    return json({ ok: true })
  }
  if (route === 'POST /settings') {
    const name = text(input.name)
    const hours = text(input.hours)
    const households = input.households === null || input.households === '' ? null : Number(input.households)
    const keep = Number(input.keep)
    if (!name || name.length > 40) throw bad('단지 이름은 1자에서 40자까지 적어 주세요')
    if (hours.length > 40) throw bad('근무 시간은 40자까지 적을 수 있어요')
    if (households !== null && !(Number.isInteger(households) && households >= 1 && households <= 99999)) throw bad('세대 수는 1부터 99999까지 적어 주세요')
    if (![30, 90, 180].includes(keep)) throw bad('보관 기간을 골라 주세요')
    const due = Object.fromEntries(CATEGORIES.map((c) => [c, Number(input.due?.[c])]))
    if (Object.values(due).some((h) => !Number.isInteger(h) || h < 1 || h > 720)) throw bad('목표 시간은 1시간부터 720시간까지 적어 주세요')
    const { error } = await db.from('kok_complexes').update({ name, hours, households, due, keep_days: keep }).eq('id', me.complex_id)
    if (error) throw error
    return json({ ok: true })
  }
  throw new Fail(404, 'NOT_FOUND', '없는 주소예요')
})
