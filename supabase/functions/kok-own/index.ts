// 접수한 휴대폰에서만 하는 일: 고칠 내용 불러오기, 수정, 완전 삭제
import { createClient } from 'npm:@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const bucket = db.storage.from('kok-photos')
const CATEGORIES = ['시설', '청소', '소음', '주차', '안전', '기타']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const LOOKUP = /^[A-Za-z0-9_-]{32}$/

class Fail extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } })
const invalid = (message: string) => new Fail(400, 'VALIDATION_FAILED', message)
const notOwner = () => new Fail(403, 'NOT_OWNER', '접수한 휴대폰에서만 고치거나 지울 수 있어요')

function check(code: string | undefined) {
  if (code === 'OK') return
  if (code === 'NOT_OWNER') throw notOwner()
  if (code === 'TOO_MANY_PHOTOS') throw invalid('사진은 10장까지 올릴 수 있어요')
  throw new Fail(409, 'BAD_STATE', '관리사무소가 확인을 시작해 고치거나 지울 수 없어요')
}
async function drop(paths: string[]) {
  if (!paths.length) return
  const { error } = await bucket.remove(paths)
  if (error) console.error('사진 지우기 실패', paths.length, error.message)
}
function owner(token: unknown, key: unknown) {
  if (typeof token !== 'string' || typeof key !== 'string' || !LOOKUP.test(token) || !UUID.test(key)) throw notOwner()
  return { token, key }
}

async function load(token: string, key: string) {
  const { data: r, error } = await db.from('kok_reports').select('category,body,unit,email,status,kok_photos(id,path,kind,sort)')
    .eq('lookup_token', token).eq('client_key', key).maybeSingle()
  if (error) throw error
  if (!r) throw notOwner()
  if (r.status !== '접수됨') check('BAD_STATE')
  const photos = (r.kok_photos as { id: string; path: string; kind: string; sort: number }[]).filter((p) => p.kind === 'report').sort((a, b) => a.sort - b.sort)
  const signed = photos.length ? (await bucket.createSignedUrls(photos.map((p) => p.path), 3600)).data ?? [] : []
  const urls = new Map(signed.map((s) => [s.path, s.signedUrl]))
  return json({ category: r.category, text: r.body, unit: r.unit ?? '', email: r.email ?? '', photos: photos.map((p) => ({ id: p.id, url: urls.get(p.path) ?? '' })) })
}

async function edit(req: Request) {
  const form = await req.formData().catch(() => {
    throw new Fail(400, 'BAD_REQUEST', '보낸 내용을 읽지 못했어요')
  })
  const text = (k: string) => String(form.get(k) ?? '').trim()
  const { token, key } = owner(text('token'), text('key'))
  const body = text('text')
  const email = text('email')
  const unit = text('unit')
  if (!CATEGORIES.includes(text('category'))) throw invalid('유형을 골라 주세요')
  if (!body || body.length > 200) throw invalid('내용은 1자에서 200자까지 적어 주세요')
  if (unit.length > 30) throw invalid('동·호수는 30자까지 적을 수 있어요')
  if (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw invalid('이메일 주소를 확인해 주세요')
  const keep = form.getAll('keep').map(String)
  const files = form.getAll('photos')
  if (keep.some((k) => !UUID.test(k)) || keep.length + files.length > 10) throw invalid('사진은 10장까지 올릴 수 있어요')

  const { data: r, error: e } = await db.from('kok_reports').select('id,status').eq('lookup_token', token).eq('client_key', key).maybeSingle()
  if (e) throw e
  if (!r) throw notOwner()
  if (r.status !== '접수됨') check('BAD_STATE')
  const { data: ok, error: limit } = await db.rpc('kok_allow', { p_who: 'edit:' + r.id, p_max: 20, p_minutes: 60 })
  if (limit) throw limit
  if (!ok) throw new Fail(429, 'TOO_MANY', '짧은 시간에 너무 많이 고쳤어요. 잠시 뒤 다시 시도해 주세요')

  const photos: Uint8Array[] = []
  for (const f of files) {
    if (!(f instanceof File) || f.size > 1.5 * 1024 * 1024) throw new Fail(413, 'PHOTO_TOO_BIG', '사진이 너무 커요. 다른 사진을 골라 주세요')
    const b = new Uint8Array(await f.arrayBuffer())
    if (b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) throw new Fail(400, 'PHOTO_TYPE', '사진 파일이 아니에요. 다른 사진을 골라 주세요')
    photos.push(b)
  }
  const paths = photos.map(() => `${r.id}/${crypto.randomUUID()}.jpg`)
  const sent = await Promise.all(photos.map((p, i) => bucket.upload(paths[i], p, { contentType: 'image/jpeg' })))
  if (sent.some((s) => s.error)) {
    await drop(paths)
    throw new Fail(502, 'PHOTO_SAVE', '사진을 저장하지 못했어요. 다시 시도해 주세요')
  }
  const { data, error } = await db.rpc('kok_edit_report', {
    p_lookup: token, p_client: key, p_category: text('category'), p_body: body, p_unit: unit || null, p_email: email || null, p_keep: keep, p_paths: paths,
  })
  if (error || data?.[0]?.code !== 'OK') await drop(paths)
  if (error) throw error
  check(data?.[0]?.code)
  await drop(data[0].removed)
  return json({ ok: true })
}

Deno.serve(async (req) => {
  const route = `${req.method} ${new URL(req.url).pathname.replace(/^\/kok-own/, '')}`
  try {
    if (route === 'POST /edit') return await edit(req)
    if (route === 'POST /load' || route === 'POST /delete') {
      const input = await req.json().catch(() => null)
      const { token, key } = owner(input?.token, input?.key)
      if (route === 'POST /load') return await load(token, key)
      const { data, error } = await db.rpc('kok_delete_report', { p_lookup: token, p_client: key })
      if (error) throw error
      check(data?.[0]?.code)
      await drop(data[0].removed)
      return json({ ok: true })
    }
    throw new Fail(404, 'NOT_FOUND', '없는 주소예요')
  } catch (e) {
    if (e instanceof Fail) return json({ error: { code: e.code, message: e.message } }, e.status)
    console.error(route, (e as { message?: string })?.message ?? e)
    return json({ error: { code: 'SERVER', message: '잠시 문제가 생겼어요. 조금 뒤 다시 시도해 주세요' } }, 500)
  }
})
