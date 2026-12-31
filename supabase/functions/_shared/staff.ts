// 직원 확인과 응답 모양. 관리사무소 서버 함수가 함께 쓴다
import { createClient } from 'npm:@supabase/supabase-js@2'
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5'

export const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export const CATEGORIES = ['시설', '청소', '소음', '주차', '안전', '기타']
const GITHUB = 'https://token.actions.githubusercontent.com'
const githubKeys = createRemoteJWKSet(new URL(`${GITHUB}/.well-known/jwks`))

export class Fail extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } })
export interface Staff { id: string; role: 'boss' | 'worker'; complex_id: string }

/** 로그인한 직원을 찾는다. GitHub Actions 자동 점검은 이 저장소가 보낸 것만, 점검 단지에만 들어간다 */
export async function staff(req: Request): Promise<Staff> {
  const token = req.headers.get('x-kok-auth') ?? ''
  const login = (m = '로그인이 필요해요') => new Fail(401, 'LOGIN', m)
  if (!token) throw login()
  let issuer = ''
  try {
    issuer = JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).iss
  } catch { /* 아래에서 거절 */ }
  let q = db.from('kok_staff').select('id,role,complex_id,kok_complexes!inner(is_test)').eq('active', true)
  if (issuer === GITHUB) {
    const { payload } = await jwtVerify(token, githubKeys, { issuer: GITHUB, audience: 'kokjeopsu-check' }).catch(() => {
      throw login()
    })
    if (payload.repository !== 'jeong-jihyun/resident-complaint-qr-tracker' || payload.repository_owner !== 'jeong-jihyun') throw login()
    q = q.eq('kok_complexes.is_test', true).eq('role', req.headers.get('x-kok-test-role') === 'worker' ? 'worker' : 'boss')
  } else {
    const { data, error } = await db.auth.getUser(token)
    if (error || !data.user) throw login('로그인이 끝났어요. 다시 로그인해 주세요')
    q = q.eq('user_id', data.user.id)
  }
  const { data, error } = await q.order('created_at').limit(1).maybeSingle()
  if (error) throw error
  if (!data) throw new Fail(403, 'NOT_STAFF', '초대받은 직원만 들어올 수 있어요')
  return data as unknown as Staff
}
export const onlyBoss = (me: Staff) => {
  if (me.role !== 'boss') throw new Fail(403, 'FORBIDDEN', '관리소장만 할 수 있어요')
}

export const serve = (name: string, handle: (route: string, req: Request) => Promise<Response>) =>
  Deno.serve(async (req) => {
    const route = `${req.method} ${new URL(req.url).pathname.replace(new RegExp(`^/${name}`), '')}`
    try {
      return await handle(route, req)
    } catch (e) {
      if (e instanceof Fail) return json({ error: { code: e.code, message: e.message } }, e.status)
      console.error(route, (e as { message?: string })?.message ?? e)
      return json({ error: { code: 'SERVER', message: '잠시 문제가 생겼어요. 조금 뒤 다시 시도해 주세요' } }, 500)
    }
  })
