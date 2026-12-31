// 콕접수 서버 함수. 관리자 열쇠는 Supabase가 자동으로 넣어 주며 저장소나 Cloudflare에는 두지 않는다.
// 브라우저 → Cloudflare Pages Functions(/api/*) → 이 함수 → DB·사진 저장소
import { createClient } from 'npm:@supabase/supabase-js@2'

const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const db = createClient(Deno.env.get('SUPABASE_URL')!, KEY, { auth: { persistSession: false } })
const CATEGORIES = ['시설', '청소', '소음', '주차', '안전', '기타']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const TOKEN = /^[A-Za-z0-9_-]{4,40}$/
const LOOKUP = /^[A-Za-z0-9_-]{32}$/
const MAX_PHOTOS = 10
const MAX_PHOTO_BYTES = 1.5 * 1024 * 1024

class Fail extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } })

async function hash(text: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text))
  return [...new Uint8Array(sig)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')
}
async function allow(who: string, max: number, minutes: number) {
  const { data, error } = await db.rpc('kok_allow', { p_who: who, p_max: max, p_minutes: minutes })
  if (error) throw error
  if (!data) throw new Fail(429, 'TOO_MANY', '짧은 시간에 너무 많이 보냈어요. 잠시 뒤 다시 시도해 주세요')
}
function newToken() {
  const b = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_')
}

async function findLocation(token: string | null) {
  if (!token || !TOKEN.test(token)) throw new Fail(404, 'LOCATION_NOT_FOUND', '등록되지 않은 QR이에요')
  const { data, error } = await db.from('kok_locations').select('id,name,is_demo,kok_complexes(name)').eq('qr_token', token).eq('active', true).maybeSingle()
  if (error) throw error
  if (!data) throw new Fail(404, 'LOCATION_NOT_FOUND', '등록되지 않은 QR이에요')
  return { id: data.id as string, name: data.name as string, demo: data.is_demo as boolean, complex: (data.kok_complexes as unknown as { name: string }).name }
}

async function createReport(req: Request) {
  const form = await req.formData().catch(() => {
    throw new Fail(400, 'BAD_REQUEST', '보낸 내용을 읽지 못했어요')
  })
  const text = (k: string) => String(form.get(k) ?? '').trim()
  const loc = await findLocation(text('location'))
  const body = text('text')
  const email = text('email')
  const unit = text('unit')
  const client = text('clientKey')
  if (!CATEGORIES.includes(text('category'))) throw new Fail(400, 'VALIDATION_FAILED', '유형을 골라 주세요')
  if (!body || body.length > 200) throw new Fail(400, 'VALIDATION_FAILED', '내용은 1자에서 200자까지 적어 주세요')
  if (unit.length > 30) throw new Fail(400, 'VALIDATION_FAILED', '동·호수는 30자까지 적을 수 있어요')
  if (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Fail(400, 'VALIDATION_FAILED', '이메일 주소를 확인해 주세요')
  if (text('agreed') !== 'yes') throw new Fail(400, 'VALIDATION_FAILED', '개인정보 안내를 확인해 주세요')
  if (!UUID.test(client)) throw new Fail(400, 'BAD_REQUEST', '보낸 내용을 읽지 못했어요')

  // 응답을 못 받아 다시 보낸 경우: 새로 만들지 않고 처음 접수한 것을 돌려준다
  const { data: old, error: oldError } = await db.from('kok_reports').select('no,lookup_token,created_at').eq('client_key', client).maybeSingle()
  if (oldError) throw oldError
  if (old) return json({ no: old.no, token: old.lookup_token, createdAt: old.created_at }, 200)

  const files = form.getAll('photos')
  if (files.length > MAX_PHOTOS) throw new Fail(400, 'VALIDATION_FAILED', `사진은 ${MAX_PHOTOS}장까지 올릴 수 있어요`)
  const photos: Uint8Array[] = []
  for (const f of files) {
    if (!(f instanceof File) || f.size > MAX_PHOTO_BYTES) throw new Fail(413, 'PHOTO_TOO_BIG', '사진이 너무 커요. 다른 사진을 골라 주세요')
    const bytes = new Uint8Array(await f.arrayBuffer())
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw new Fail(400, 'PHOTO_TYPE', '사진 파일이 아니에요. 다른 사진을 골라 주세요')
    photos.push(bytes)
  }

  const ip = req.headers.get('x-kok-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'
  await allow('ip:' + (await hash(ip)), 10, 10)
  await allow('loc:' + loc.id, 60, 60)

  const id = crypto.randomUUID()
  const paths = photos.map((_, i) => `${id}/${i + 1}.jpg`)
  const bucket = db.storage.from('kok-photos')
  const clean = () => (paths.length ? bucket.remove(paths) : null)
  const sent = await Promise.all(photos.map((p, i) => bucket.upload(paths[i], p, { contentType: 'image/jpeg' })))
  if (sent.some((s) => s.error)) {
    await clean()
    throw new Fail(502, 'PHOTO_SAVE', '사진을 저장하지 못했어요. 다시 보내 주세요')
  }
  const { data, error } = await db.rpc('kok_create_report', {
    p_id: id, p_location: loc.id, p_category: text('category'), p_body: body, p_unit: unit || null, p_email: email || null,
    p_lookup: newToken(), p_client: client, p_paths: paths,
  })
  if (error || !data?.[0]?.created) await clean()
  if (error) throw error
  const r = data[0]
  return json({ no: r.no, token: r.lookup_token, createdAt: r.created_at }, r.created ? 201 : 200)
}

/** 이 휴대폰이 가진 조회 열쇠로만 자기 민원을 찾는다. 동·호수와 이메일은 돌려주지 않는다 */
async function myReports(req: Request) {
  const input = await req.json().catch(() => null)
  const tokens = (Array.isArray(input?.tokens) ? input.tokens : []).filter((t: unknown) => typeof t === 'string' && LOOKUP.test(t)).slice(0, 50)
  if (!tokens.length) return json({ reports: [] })
  const { data, error } = await db.from('kok_reports')
    .select('no,category,body,status,created_at,lookup_token,kok_locations(name),kok_photos(path,kind,sort)')
    .in('lookup_token', tokens).order('created_at', { ascending: false })
  if (error) throw error
  const first = data.map((r) => (r.kok_photos as { path: string; kind: string; sort: number }[]).filter((p) => p.kind === 'report').sort((a, b) => a.sort - b.sort))
  const paths = first.flatMap((p) => (p[0] ? [p[0].path] : []))
  const signed = paths.length ? (await db.storage.from('kok-photos').createSignedUrls(paths, 600)).data ?? [] : []
  const urls = new Map(signed.map((s) => [s.path, s.signedUrl]))
  return json({
    reports: data.map((r, i) => ({
      no: r.no, category: r.category, text: r.body, status: r.status, createdAt: r.created_at, token: r.lookup_token,
      location: (r.kok_locations as unknown as { name: string }).name, photoCount: first[i].length, photo: first[i][0] ? urls.get(first[i][0].path) ?? null : null,
    })),
  })
}

type Photo = { path: string; kind: string; sort: number; log_id: number | null }
type Log = { id: number; to_status: string; memo: string | null; actor: string; created_at: string }
const WEEK = 7 * 24 * 3600 * 1000

async function lookup(req: Request) {
  const input = await req.json().catch(() => null)
  if (typeof input?.token !== 'string' || !LOOKUP.test(input.token)) throw new Fail(404, 'REPORT_NOT_FOUND', '찾을 수 없는 링크예요')
  return input as { token: string; action?: unknown; memo?: unknown }
}

/** 조회 링크로 보는 진행 상황. 동·호수, 이메일, 직원 이름은 돌려주지 않는다 */
async function viewReport(token: string) {
  const { data: r, error } = await db.from('kok_reports')
    .select('no,category,body,status,created_at,kok_locations(name,is_demo),kok_photos(path,kind,sort,log_id),kok_status_logs(id,to_status,memo,actor,created_at)')
    .eq('lookup_token', token).maybeSingle()
  if (error) throw error
  if (!r) throw new Fail(404, 'REPORT_NOT_FOUND', '찾을 수 없는 링크예요')
  const place = r.kok_locations as unknown as { name: string; is_demo: boolean }
  const photos = (r.kok_photos as Photo[]).sort((a, b) => a.sort - b.sort)
  const logs = (r.kok_status_logs as Log[]).sort((a, b) => a.id - b.id)
  const signed = photos.length ? (await db.storage.from('kok-photos').createSignedUrls(photos.map((p) => p.path), 3600)).data ?? [] : []
  const urls = new Map(signed.map((s) => [s.path, s.signedUrl]))
  const pick = (f: (p: Photo) => boolean) => photos.filter(f).flatMap((p) => urls.get(p.path) ?? [])
  const done = logs.findLast((l) => l.to_status === '완료')
  const until = r.status === '완료' && done ? new Date(done.created_at).getTime() + WEEK : 0
  return json({
    no: r.no, category: r.category, text: r.body, status: r.status, createdAt: r.created_at, location: place.name, demo: place.is_demo,
    photos: pick((p) => p.kind === 'report'),
    logs: logs.map((l) => ({ id: l.id, status: l.to_status, memo: l.memo, by: l.actor === '입주민' ? '입주민' : '관리사무소', at: l.created_at, photos: pick((p) => p.log_id === l.id) })),
    canCancel: r.status === '접수됨', reopenUntil: until > Date.now() ? new Date(until).toISOString() : null,
  })
}

async function act(req: Request) {
  const { token, action, memo } = await lookup(req)
  const text = typeof memo === 'string' ? memo.trim() : ''
  if (text.length > 200) throw new Fail(400, 'VALIDATION_FAILED', '200자까지 적을 수 있어요')
  await allow('act:' + (await hash(token)), 20, 60)
  if (action === 'demo-complete') {
    const { data: log, error } = await db.rpc('kok_demo_complete', { p_lookup: token })
    if (error) throw error
    if (!log) throw new Fail(409, 'BAD_STATE', '지금은 할 수 없어요. 화면을 새로 열어 주세요')
    // 처리 결과 사진 자리를 보여 주려고 접수 사진 한 장을 그대로 복사해 둔다
    const { data: r } = await db.from('kok_reports').select('id,kok_photos(path,sort,kind,log_id)').eq('lookup_token', token).single()
    const from = (r?.kok_photos as Photo[] | undefined)?.filter((p) => p.kind === 'report').sort((a, b) => a.sort - b.sort)[0]
    if (r && from) {
      const path = `${r.id}/result-${log}.jpg`
      const { error: e } = await db.storage.from('kok-photos').copy(from.path, path)
      if (!e) await db.from('kok_photos').insert({ report_id: r.id, kind: 'result', path, sort: 1, log_id: log })
    }
    return viewReport(token)
  }
  if (action !== 'reopen' && action !== 'cancel') throw new Fail(400, 'BAD_REQUEST', '보낸 내용을 읽지 못했어요')
  const { data, error } = await db.rpc('kok_resident_action', { p_lookup: token, p_action: action, p_memo: text })
  if (error) throw error
  if (data === 'NOT_FOUND') throw new Fail(404, 'REPORT_NOT_FOUND', '찾을 수 없는 링크예요')
  if (data === 'REOPEN_EXPIRED') throw new Fail(409, 'REOPEN_EXPIRED', '완료된 지 7일이 지나 다시 요청할 수 없어요. 새로 접수해 주세요')
  if (data !== 'OK') throw new Fail(409, 'BAD_STATE', '그사이 상태가 바뀌었어요. 화면을 새로 열어 주세요')
  return viewReport(token)
}

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const route = `${req.method} ${url.pathname.replace(/^\/kok/, '') || '/'}`
  try {
    if (route === 'GET /health') {
      const { error } = await db.from('kok_complexes').select('id').limit(1)
      if (error) throw error
      return json({ ok: true })
    }
    if (route === 'GET /location') {
      const { name, complex, demo } = await findLocation(url.searchParams.get('token'))
      return json({ name, complex, demo })
    }
    if (route === 'POST /reports') return await createReport(req)
    if (route === 'POST /report') return await viewReport((await lookup(req)).token)
    if (route === 'POST /report/action') return await act(req)
    if (route === 'POST /my') return await myReports(req)
    throw new Fail(404, 'NOT_FOUND', '없는 주소예요')
  } catch (e) {
    if (e instanceof Fail) return json({ error: { code: e.code, message: e.message } }, e.status)
    console.error(route, (e as { message?: string })?.message ?? e)
    return json({ error: { code: 'SERVER', message: '잠시 문제가 생겼어요. 조금 뒤 다시 시도해 주세요' } }, 500)
  }
})
