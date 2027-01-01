/**
 * 화면이 부르는 서버 주소(/api/*). 허용한 것만 Supabase 서버 함수(kok, kok-own, kok-office, kok-setup, kok-news, kok-fee)로 넘긴다.
 * 아래 ANON 값은 공개해도 되는 열쇠다. 표에는 접근할 수 없고 서버 함수를 부를 때만 쓴다.
 */
const TARGET = 'https://vvnbwfkmjaxgwjfrrbvk.supabase.co/functions/v1'
const ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ2bmJ3ZmttamF4Z3dqZnJyYnZrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMDM3MzMsImV4cCI6MjExMTY3OTczM30.Hgb2e79aoDSBXoOGgcxa8aG8A7DvAjTVGf5LpH6sDWU'
const ROUTES = new Set(['GET /health', 'GET /location', 'POST /reports', 'POST /my', 'POST /report', 'POST /report/action', 'POST /own/load', 'POST /own/edit', 'POST /own/delete',
  'GET /office/me', 'GET /office/reports', 'POST /office/report', 'POST /office/assign', 'POST /office/status', 'POST /office/memo', 'GET /office/staff', 'POST /office/staff', 'POST /office/invite', 'POST /office/join',
  'GET /setup/locations', 'POST /setup/locations', 'GET /setup/settings', 'POST /setup/settings',
  'GET /news/list', 'POST /news/send', 'GET /news/office', 'POST /news/save', 'POST /news/act',
  'POST /fee/link', 'POST /fee/view', 'POST /fee/unlink', 'GET /fee/office', 'POST /fee/save', 'POST /fee/show', 'POST /fee/codes', 'POST /fee/recode'])
const MAX_BODY = 16 * 1024 * 1024

const fail = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status, headers: { 'Cache-Control': 'no-store' } })

export const onRequest: PagesFunction = async ({ request }) => {
  const url = new URL(request.url)
  const path = url.pathname.replace(/^\/api/, '')
  if (!ROUTES.has(`${request.method} ${path}`)) return fail(404, 'NOT_FOUND', '없는 주소예요')
  // 다른 사이트에서 몰래 보내는 접수를 막는다
  const origin = request.headers.get('Origin')
  if (request.method === 'POST' && origin && origin !== url.origin) return fail(403, 'FORBIDDEN', '이 화면에서만 보낼 수 있어요')
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY) return fail(413, 'TOO_BIG', '사진이 너무 커요. 장 수를 줄여 주세요')

  const headers = new Headers({ Authorization: `Bearer ${ANON}`, apikey: ANON, 'x-kok-ip': request.headers.get('CF-Connecting-IP') ?? '' })
  for (const k of ['x-kok-auth', 'x-kok-test-role']) {
    const v = request.headers.get(k)
    if (v) headers.set(k, v)
  }
  const type = request.headers.get('Content-Type')
  if (type) headers.set('Content-Type', type)
  try {
    const res = await fetch(TARGET + path.replace(/^\/(own|office|setup|news|fee)(?=\/)|^/, (_, area) => (area ? `/kok-${area}` : '/kok')) + url.search, { method: request.method, headers, body: request.method === 'POST' ? await request.arrayBuffer() : undefined })
    return new Response(res.body, { status: res.status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } })
  } catch {
    return fail(502, 'SERVER', '서버에 연결하지 못했어요. 조금 뒤 다시 시도해 주세요')
  }
}
