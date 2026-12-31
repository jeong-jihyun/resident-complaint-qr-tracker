// 관리사무소 서버 함수: 직원 확인, 민원 목록과 처리, 담당자와 초대
import { createClient } from 'npm:@supabase/supabase-js@2'
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const bucket = db.storage.from('kok-photos')
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const CATEGORIES = ['시설', '청소', '소음', '주차', '안전', '기타']
const GITHUB = 'https://token.actions.githubusercontent.com'
const githubKeys = createRemoteJWKSet(new URL(`${GITHUB}/.well-known/jwks`))

class Fail extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } })
const MESSAGES: Record<string, [number, string]> = {
  FORBIDDEN: [403, '관리소장만 할 수 있어요'],
  NOT_FOUND: [404, '찾을 수 없어요. 목록을 새로 열어 주세요'],
  NO_STAFF: [409, '지금은 배정할 수 없는 담당자예요'],
  BAD_STATE: [409, '그사이 상태가 바뀌었어요. 새로 불러온 내용을 확인해 주세요'],
  SAME: [409, '이미 맡고 있는 담당자예요'],
  MEMO_REQUIRED: [400, '입주민이 이유를 알 수 있게 한 줄 적어 주세요'],
  SELF: [409, '내 계정은 사용 중지할 수 없어요'],
  TOO_MANY: [409, '담당자는 100명까지 등록할 수 있어요'],
  JOINED: [409, '이미 들어온 직원이에요'],
  BAD_INVITE: [410, '쓸 수 없는 초대예요. 관리소장에게 새 초대 링크를 받아 주세요'],
  ALREADY: [409, '이 계정은 이미 직원으로 등록되어 있어요'],
}
async function run(name: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(name, args)
  if (error) throw error
  if (data !== 'OK') {
    const [status, message] = MESSAGES[data as string] ?? [500, '처리하지 못했어요']
    throw new Fail(status, data as string, message)
  }
}

interface Staff { id: string; name: string; job: string; role: 'boss' | 'worker'; complex_id: string; kok_complexes: { name: string } }
const COLUMNS = 'id,name,job,role,complex_id,kok_complexes!inner(name,is_test)'

/** 로그인한 사람을 확인한다. GitHub Actions 자동 점검은 이 저장소가 보낸 것만, 점검 단지에만 들어간다 */
async function who(req: Request): Promise<{ user: string | null; test: boolean }> {
  const token = req.headers.get('x-kok-auth') ?? ''
  if (!token) throw new Fail(401, 'LOGIN', '로그인이 필요해요')
  let issuer = ''
  try {
    issuer = JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).iss
  } catch { /* 아래에서 거절 */ }
  if (issuer === GITHUB) {
    const { payload } = await jwtVerify(token, githubKeys, { issuer: GITHUB, audience: 'kokjeopsu-check' }).catch(() => {
      throw new Fail(401, 'LOGIN', '로그인이 필요해요')
    })
    if (payload.repository !== 'jeong-jihyun/resident-complaint-qr-tracker' || payload.repository_owner !== 'jeong-jihyun') throw new Fail(401, 'LOGIN', '로그인이 필요해요')
    return { user: null, test: true }
  }
  const { data, error } = await db.auth.getUser(token)
  if (error || !data.user) throw new Fail(401, 'LOGIN', '로그인이 끝났어요. 다시 로그인해 주세요')
  return { user: data.user.id, test: false }
}
async function staff(req: Request): Promise<Staff> {
  const w = await who(req)
  const q = db.from('kok_staff').select(COLUMNS).eq('active', true)
  const role = req.headers.get('x-kok-test-role') === 'worker' ? 'worker' : 'boss'
  const { data, error } = await (w.test ? q.eq('kok_complexes.is_test', true).eq('role', role) : q.eq('user_id', w.user!)).order('created_at').limit(1).maybeSingle()
  if (error) throw error
  if (!data) throw new Fail(403, 'NOT_STAFF', '초대받은 직원만 들어올 수 있어요')
  return data as unknown as Staff
}
const boss = (me: Staff) => {
  if (me.role !== 'boss') throw new Fail(403, 'FORBIDDEN', MESSAGES.FORBIDDEN[1])
}
async function sign(paths: string[]) {
  if (!paths.length) return new Map<string, string>()
  const { data } = await bucket.createSignedUrls(paths, 3600)
  return new Map((data ?? []).map((s) => [s.path!, s.signedUrl]))
}

async function list(me: Staff) {
  const { data, error } = await db.rpc('kok_office_list', { p_me: me.id })
  if (error) throw error
  const urls = await sign(data.flatMap((r: { path: string | null }) => r.path ?? []))
  return json({ reports: data.map(({ path, ...r }: { path: string | null }) => ({ ...r, photo: path ? urls.get(path) ?? null : null })) })
}

async function detail(me: Staff, id: string) {
  let q = db.from('kok_reports').select('id,unit,email,memo,kok_photos(path,kind,sort,log_id),kok_status_logs(id,from_status,to_status,memo,actor,created_at,kok_staff(name))').eq('id', id).eq('complex_id', me.complex_id)
  if (me.role !== 'boss') q = q.eq('assignee_id', me.id)
  const { data: r, error } = await q.maybeSingle()
  if (error) throw error
  if (!r) throw new Fail(404, 'NOT_FOUND', MESSAGES.NOT_FOUND[1])
  const photos = (r.kok_photos as { path: string; kind: string; sort: number; log_id: number | null }[]).sort((a, b) => a.sort - b.sort)
  const urls = await sign(photos.map((p) => p.path))
  const logs = (r.kok_status_logs as unknown as { id: number; from_status: string | null; to_status: string; memo: string | null; actor: string; created_at: string; kok_staff: { name: string } | null }[]).sort((a, b) => a.id - b.id)
  // 담당자에게는 동까지만 보인다
  const unit = r.unit as string | null
  const shown = !unit ? null : me.role === 'boss' ? unit : unit.match(/^\s*(\d{1,4}\s*동)/)?.[1] ?? '적음 (관리소장만 볼 수 있어요)'
  return json({
    id: r.id, unit: shown, email: !!r.email, memo: r.memo,
    photos: photos.filter((p) => p.kind === 'report').flatMap((p) => urls.get(p.path) ?? []),
    logs: logs.map((l) => ({
      id: l.id, status: l.from_status === '접수됨' && l.to_status === '접수됨' ? '내용 수정' : l.to_status, memo: l.memo, by: l.kok_staff?.name ?? l.actor, at: l.created_at,
      photos: photos.filter((p) => p.log_id === l.id).flatMap((p) => urls.get(p.path) ?? []),
    })),
  })
}

async function changeStatus(me: Staff, req: Request) {
  const form = await req.formData()
  const text = (k: string) => String(form.get(k) ?? '').trim()
  const id = text('id')
  const memo = text('memo')
  if (!UUID.test(id)) throw new Fail(404, 'NOT_FOUND', MESSAGES.NOT_FOUND[1])
  if (memo.length > 200) throw new Fail(400, 'VALIDATION_FAILED', '안내는 200자까지 적을 수 있어요')
  let q = db.from('kok_reports').select('id,status').eq('id', id).eq('complex_id', me.complex_id)
  if (me.role !== 'boss') q = q.eq('assignee_id', me.id)
  const { data: r, error } = await q.maybeSingle()
  if (error) throw error
  if (!r) throw new Fail(404, 'NOT_FOUND', MESSAGES.NOT_FOUND[1])
  if (r.status !== text('from')) throw new Fail(409, 'BAD_STATE', MESSAGES.BAD_STATE[1])
  const files = form.getAll('photos')
  if (files.length > 10) throw new Fail(400, 'VALIDATION_FAILED', '사진은 10장까지 올릴 수 있어요')
  const photos: Uint8Array[] = []
  for (const f of files) {
    if (!(f instanceof File) || f.size > 1.5 * 1024 * 1024) throw new Fail(413, 'PHOTO_TOO_BIG', '사진이 너무 커요. 다른 사진을 골라 주세요')
    const b = new Uint8Array(await f.arrayBuffer())
    if (b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) throw new Fail(400, 'PHOTO_TYPE', '사진 파일이 아니에요. 다른 사진을 골라 주세요')
    photos.push(b)
  }
  const paths = photos.map(() => `${id}/${crypto.randomUUID()}.jpg`)
  const sent = await Promise.all(photos.map((p, i) => bucket.upload(paths[i], p, { contentType: 'image/jpeg' })))
  try {
    if (sent.some((s) => s.error)) throw new Fail(502, 'PHOTO_SAVE', '사진을 저장하지 못했어요. 다시 시도해 주세요')
    await run('kok_office_status', { p_me: me.id, p_report: id, p_from: text('from'), p_to: text('to'), p_memo: memo, p_paths: paths })
  } catch (e) {
    if (paths.length) await bucket.remove(paths)
    throw e
  }
  return json({ ok: true })
}

const sha = async (t: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('')

async function handle(route: string, req: Request) {
  if (route === 'POST /join') {
    const w = await who(req)
    const code = (await req.json().catch(() => null))?.code
    if (!w.user) throw new Fail(403, 'FORBIDDEN', '점검에서는 초대를 받을 수 없어요')
    if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(code)) throw new Fail(410, 'BAD_INVITE', MESSAGES.BAD_INVITE[1])
    await run('kok_staff_join', { p_hash: await sha(code), p_user: w.user })
    return json({ ok: true })
  }
  const me = await staff(req)
  if (route === 'GET /me') return json({ id: me.id, name: me.name, job: me.job, role: me.role, complex: me.kok_complexes.name })
  if (route === 'GET /reports') return list(me)
  if (route === 'POST /status') return changeStatus(me, req)
  if (route === 'GET /staff') {
    boss(me)
    const { data, error } = await db.from('kok_staff').select('id,name,job,role,categories,hours,active,user_id').eq('complex_id', me.complex_id).order('created_at')
    if (error) throw error
    return json({ staff: data.map(({ user_id, ...s }) => ({ ...s, joined: !!user_id, me: s.id === me.id })) })
  }
  const input = (await req.json().catch(() => null)) ?? {}
  const id = typeof input.id === 'string' && UUID.test(input.id) ? input.id : null
  if (route === 'POST /staff') {
    const name = String(input.name ?? '').trim()
    const job = String(input.job ?? '').trim()
    const hours = String(input.hours ?? '').trim()
    const cats = Array.isArray(input.categories) ? CATEGORIES.filter((c) => input.categories.includes(c)) : []
    if (!name || name.length > 20) throw new Fail(400, 'VALIDATION_FAILED', '이름은 1자에서 20자까지 적어 주세요')
    if (!job || job.length > 20) throw new Fail(400, 'VALIDATION_FAILED', '하는 일은 1자에서 20자까지 적어 주세요')
    if (hours.length > 40) throw new Fail(400, 'VALIDATION_FAILED', '근무 시간은 40자까지 적을 수 있어요')
    await run('kok_staff_save', { p_me: me.id, p_id: id, p_name: name, p_job: job, p_categories: cats, p_hours: hours, p_active: input.active !== false })
    return json({ ok: true })
  }
  if (!id) throw new Fail(404, 'NOT_FOUND', MESSAGES.NOT_FOUND[1])
  if (route === 'POST /report') return detail(me, id)
  if (route === 'POST /assign') {
    if (!UUID.test(String(input.staff))) throw new Fail(400, 'VALIDATION_FAILED', '담당자를 먼저 골라 주세요')
    await run('kok_office_assign', { p_me: me.id, p_report: id, p_staff: input.staff, p_from: String(input.from ?? '') })
    return json({ ok: true })
  }
  if (route === 'POST /memo') {
    const memo = String(input.memo ?? '').trim()
    if (memo.length > 1000) throw new Fail(400, 'VALIDATION_FAILED', '메모는 1000자까지 적을 수 있어요')
    let q = db.from('kok_reports').update({ memo }).eq('id', id).eq('complex_id', me.complex_id)
    if (me.role !== 'boss') q = q.eq('assignee_id', me.id)
    const { data, error } = await q.select('id')
    if (error) throw error
    if (!data.length) throw new Fail(404, 'NOT_FOUND', MESSAGES.NOT_FOUND[1])
    return json({ ok: true })
  }
  if (route === 'POST /invite') {
    boss(me)
    const code = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replaceAll('+', '-').replaceAll('/', '_')
    await run('kok_staff_invite', { p_me: me.id, p_id: id, p_hash: await sha(code) })
    return json({ code })
  }
  throw new Fail(404, 'NOT_FOUND', '없는 주소예요')
}

Deno.serve(async (req) => {
  const route = `${req.method} ${new URL(req.url).pathname.replace(/^\/kok-office/, '')}`
  try {
    return await handle(route, req)
  } catch (e) {
    if (e instanceof Fail) return json({ error: { code: e.code, message: e.message } }, e.status)
    console.error(route, (e as { message?: string })?.message ?? e)
    return json({ error: { code: 'SERVER', message: '잠시 문제가 생겼어요. 조금 뒤 다시 시도해 주세요' } }, 500)
  }
})
