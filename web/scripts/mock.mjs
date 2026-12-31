// Supabase에 닿지 않는 곳에서 화면만 점검할 때 쓰는 가짜 응답
import { readFileSync } from 'node:fs'
const places = { demo: '지하주차장 B2 · C구역', 'demo-lift': '103동 엘리베이터 2호기', 'demo-bins': '105동 분리수거장', 'kok-autotest': '자동 점검' }
export async function mock(page) {
  const saved = []
  const photo = 'data:image/jpeg;base64,' + readFileSync('public/photos/garden.jpg').toString('base64')
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    const send = (status, json) => route.fulfill({ status, json })
    if (url.pathname.endsWith('/health')) return send(200, { ok: true })
    if (url.pathname.endsWith('/location')) {
      const name = places[url.searchParams.get('token')]
      return name ? send(200, { name, complex: '리버뷰 아파트', demo: true }) : send(404, { error: { code: 'LOCATION_NOT_FOUND', message: '등록되지 않은 QR이에요' } })
    }
    if (url.pathname.endsWith('/my')) return send(200, { reports: saved })
    const raw = (route.request().postDataBuffer() ?? Buffer.from('')).toString('latin1')
    const field = (k) => Buffer.from(raw.match(new RegExp(`name="${k}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`))?.[1] ?? '', 'latin1').toString('utf8')
    const n = String(saved.length + 1).padStart(3, '0')
    const r = { no: `261231-${n}`, token: 'm'.repeat(29) + n, createdAt: new Date().toISOString() }
    const photoCount = raw.split('name="photos"').length - 1
    saved.unshift({ ...r, category: field('category'), text: field('text'), status: '접수됨', location: places[field('location')], photoCount, photo: photoCount ? photo : null })
    await new Promise((ok) => setTimeout(ok, 700))
    return send(201, r)
  })
}
