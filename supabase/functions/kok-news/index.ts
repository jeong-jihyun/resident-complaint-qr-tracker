// 아파트 소식과 마트 소식. 보는 것과 전단지 보내기는 로그인 없이, 나머지는 직원만
import { Fail, UUID, db, json, serve, staff } from '../_shared/staff.ts'

const KINDS = ['공지', '반상회', '행사', '마트']
const DAY = /^\d{4}-\d{2}-\d{2}$/
const bucket = db.storage.from('kok-photos')
const bad = (message: string) => new Fail(400, 'VALIDATION_FAILED', message)
const CODES: Record<string, [number, string]> = {
  NOT_FOUND: [404, '찾을 수 없는 소식이에요. 목록을 새로 열어 주세요'],
  TOO_MANY: [400, '사진은 10장까지 올릴 수 있어요'],
  FULL: [409, '확인을 기다리는 전단지가 많아요. 며칠 뒤 다시 보내 주세요'],
}
const realDay = (v: string) => DAY.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v

async function complexOf(token: string | null) {
  if (!token || !/^[A-Za-z0-9_-]{4,40}$/.test(token)) throw new Fail(404, 'LOCATION_NOT_FOUND', '등록되지 않은 QR이에요')
  const { data, error } = await db.from('kok_locations').select('complex_id').eq('qr_token', token).eq('active', true).maybeSingle()
  if (error) throw error
  if (!data) throw new Fail(404, 'LOCATION_NOT_FOUND', '등록되지 않은 QR이에요')
  return data.complex_id as string
}

async function list(complex: string, all: boolean) {
  const { data, error } = await db.rpc('kok_news_list', { p_complex: complex, p_all: all })
  if (error) throw error
  const rows = data as { state: string; paths: { id: string; path: string }[] }[]
  const paths = rows.flatMap((r) => r.paths.map((p) => p.path))
  const signed = paths.length ? (await bucket.createSignedUrls(paths, 6 * 3600)).data ?? [] : []
  const urls = new Map(signed.map((s) => [s.path, s.signedUrl]))
  return json({ news: rows.map(({ paths, ...r }) => ({ ...r, photos: paths.flatMap((p) => (urls.has(p.path) ? [{ id: p.id, url: urls.get(p.path) }] : [])) })) })
}

async function drop(paths: string[] | null) {
  if (!paths?.length) return
  const { error } = await bucket.remove(paths)
  if (error) console.error('사진 지우기 실패', paths.length, error.message)
}
const stop = (code: string) => new Fail(CODES[code][0], code, CODES[code][1])

/** 새 소식을 넣는다. 사진까지 다 들어가지 않으면 처음부터 없던 것으로 한다 */
async function insert(row: Record<string, unknown>, paths: string[]) {
  const { error } = await db.from('kok_news').insert(row)
  if (error?.code === '23505') return false // 같은 것을 두 번 보냄
  if (error) throw error
  const { error: e } = paths.length ? await db.from('kok_news_photos').insert(paths.map((path, i) => ({ news_id: row.id, path, sort: i }))) : { error: null }
  if (e) {
    await db.from('kok_news').delete().eq('id', row.id as string)
    throw e
  }
  return true
}
/** 고친다. 새 사진을 먼저 넣고, 빠진 사진은 마지막에 지운다 */
async function update(id: string, complex: string, row: Record<string, unknown>, keep: string[], paths: string[]) {
  const { data, error } = await db.from('kok_news').select('id,kok_news_photos(id,path)').eq('id', id).eq('complex_id', complex).maybeSingle()
  if (error) throw error
  if (!data) throw stop('NOT_FOUND')
  const old = data.kok_news_photos as { id: string; path: string }[]
  const kept = keep.filter((k) => old.some((o) => o.id === k))
  if (kept.length + paths.length > 10) throw stop('TOO_MANY')
  if (paths.length) {
    const { error: e } = await db.from('kok_news_photos').insert(paths.map((path, i) => ({ news_id: id, path, sort: 100 + i })))
    if (e) throw e
  }
  const { error: e } = await db.from('kok_news').update(row).eq('id', id).eq('complex_id', complex)
  if (e) {
    if (paths.length) await db.from('kok_news_photos').delete().in('path', paths)
    throw e
  }
  await Promise.all(kept.map((k, i) => db.from('kok_news_photos').update({ sort: i }).eq('id', k)))
  const gone = old.filter((o) => !kept.includes(o.id))
  if (gone.length) {
    await db.from('kok_news_photos').delete().in('id', gone.map((g) => g.id))
    await drop(gone.map((g) => g.path))
  }
}

async function save(req: Request, form: FormData, complex: string, me: string | null) {
  const text = (k: string) => String(form.get(k) ?? '').trim()
  const line = (k: string) => text(k).replace(/\s+/g, ' ')
  const kind = me ? text('kind') : '마트'
  if (!KINDS.includes(kind)) throw bad('종류를 골라 주세요')
  const client = text('clientKey')
  const old = me && UUID.test(text('id')) ? text('id') : null
  if (!UUID.test(client)) throw new Fail(400, 'BAD_REQUEST', '보낸 내용을 읽지 못했어요')
  const mart = kind === '마트'
  const meet = kind === '반상회' || kind === '행사'
  const title = line('title')
  const body = text('body')
  const place = line('place')
  const shop = line('shop')
  const link = me && mart ? text('link') : ''
  if (!title || title.length > 40) throw bad('제목은 1자에서 40자까지 적어 주세요')
  if (body.length > 1000) throw bad('내용은 1000자까지 적을 수 있어요')
  if (!mart && !body) throw bad('내용을 적어 주세요')
  if (meet && (!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(text('at')) || !realDay(text('at').slice(0, 10)))) throw bad('날짜와 시간을 확인해 주세요')
  if (meet && (!place || place.length > 30)) throw bad('장소는 1자에서 30자까지 적어 주세요')
  if (mart && (!shop || shop.length > 20)) throw bad('가게 이름은 1자에서 20자까지 적어 주세요')
  if (link) {
    if (link.length > 300 || !URL.canParse(link) || new URL(link).protocol !== 'https:' || new URL(link).username) throw bad('https로 시작하는 전단지 주소를 적어 주세요')
  } else if (mart) {
    const [from, to] = [text('from'), text('to')]
    if (!realDay(from) || !realDay(to) || to < from) throw bad('할인 기간을 확인해 주세요')
    if (Date.parse(to) - Date.parse(from) > 92 * 864e5) throw bad('할인 기간은 석 달까지 적을 수 있어요')
    if (text('allowed') !== 'yes') throw bad('가게의 허락을 받았는지 확인해 주세요')
  }
  const files = link ? [] : form.getAll('photos')
  const keep = link ? [] : form.getAll('keep').map(String)
  if (keep.some((k) => !UUID.test(k)) || keep.length + files.length > 10) throw bad('사진은 10장까지 올릴 수 있어요')
  if (mart && !link && !keep.length && !files.length) throw bad('전단지 사진을 올려 주세요')
  const photos: Uint8Array[] = []
  for (const f of files) {
    if (!(f instanceof File) || f.size > 1.5 * 1024 * 1024) throw new Fail(413, 'PHOTO_TOO_BIG', '사진이 너무 커요. 다른 사진을 골라 주세요')
    const b = new Uint8Array(await f.arrayBuffer())
    if (b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) throw new Fail(400, 'PHOTO_TYPE', '사진 파일이 아니에요. 다른 사진을 골라 주세요')
    photos.push(b)
  }
  if (!me) {
    const ip = req.headers.get('x-kok-ip') || 'unknown'
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') + ip))
    const who = [...new Uint8Array(digest)].slice(0, 16).map((n) => n.toString(16).padStart(2, '0')).join('')
    const { data: ok, error } = await db.rpc('kok_allow', { p_who: 'news:' + who, p_max: 5, p_minutes: 60 })
    if (error) throw error
    const { count, error: e } = await db.from('kok_news').select('id', { count: 'exact', head: true }).eq('complex_id', complex).eq('state', 'wait')
    if (e) throw e
    if ((count ?? 0) >= 50) throw stop('FULL')
    if (!ok) throw new Fail(429, 'TOO_MANY', '짧은 시간에 너무 많이 보냈어요. 잠시 뒤 다시 시도해 주세요')
  }
  const id = old ?? crypto.randomUUID()
  const paths = photos.map(() => `news/${id}/${crypto.randomUUID()}.jpg`)
  const sent = await Promise.all(photos.map((p, i) => bucket.upload(paths[i], p, { contentType: 'image/jpeg', cacheControl: '86400' })))
  try {
    if (sent.some((s) => s.error)) throw new Fail(502, 'PHOTO_SAVE', '사진을 저장하지 못했어요. 다시 시도해 주세요')
    const row = {
      kind, title, body, held_at: meet ? text('at') : null, place: meet ? place : null, shop: mart ? shop : null, starts: mart && !link ? text('from') : null, ends: mart && !link ? text('to') : null,
      link: link || null, is_top: !!me && !mart && text('top') === 'yes',
    }
    if (old) await update(old, complex, row, keep, paths)
    else if (!(await insert({ ...row, id, complex_id: complex, state: me ? 'on' : 'wait', staff_id: me, client_key: client }, paths))) await drop(paths)
  } catch (e) {
    await drop(paths)
    throw e
  }
  return json({ ok: true })
}
const read = (req: Request) =>
  req.formData().catch(() => {
    throw new Fail(400, 'BAD_REQUEST', '보낸 내용을 읽지 못했어요')
  })

serve('kok-news', async (route, req) => {
  if (route === 'GET /list') return list(await complexOf(new URL(req.url).searchParams.get('token')), false)
  if (route === 'POST /send') {
    const form = await read(req)
    return save(req, form, await complexOf(String(form.get('location') ?? '')), null)
  }
  const me = await staff(req)
  if (route === 'GET /office') return list(me.complex_id, true)
  if (route === 'POST /save') return save(req, await read(req), me.complex_id, me.id)
  if (route === 'POST /act') {
    const input = (await req.json().catch(() => null)) ?? {}
    if (typeof input.id !== 'string' || !UUID.test(input.id) || !['show', 'remove'].includes(input.action)) throw new Fail(400, 'BAD_REQUEST', '보낸 내용을 읽지 못했어요')
    const mine = db.from('kok_news')
    if (input.action === 'show') {
      const { data, error } = await mine.update({ state: 'on' }).eq('id', input.id).eq('complex_id', me.complex_id).select('id')
      if (error) throw error
      if (!data.length) throw stop('NOT_FOUND')
      return json({ ok: true })
    }
    const { data, error } = await mine.select('id,kok_news_photos(path)').eq('id', input.id).eq('complex_id', me.complex_id).maybeSingle()
    if (error) throw error
    if (!data) throw stop('NOT_FOUND')
    const { error: e } = await db.from('kok_news').delete().eq('id', data.id)
    if (e) throw e
    await drop((data.kok_news_photos as { path: string }[]).map((p) => p.path))
    return json({ ok: true })
  }
  throw new Fail(404, 'NOT_FOUND', '없는 주소예요')
})
