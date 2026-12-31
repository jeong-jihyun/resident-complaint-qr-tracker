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
    if (url.pathname.endsWith('/own/load')) {
      const r = saved.find((x) => x.token === route.request().postDataJSON().token)
      return send(200, { category: r.category, text: r.text, unit: '', email: '', photos: Array(r.photoCount).fill(0).map((_, i) => ({ id: `p${i}`, url: `${photo}#${i}` })) })
    }
    if (url.pathname.endsWith('/own/delete')) return saved.splice(saved.findIndex((x) => x.token === route.request().postDataJSON().token), 1), send(200, { ok: true })
    if (url.pathname.endsWith('/own/edit')) {
      const raw = (route.request().postDataBuffer() ?? Buffer.from('')).toString('latin1')
      const field = (k) => Buffer.from(raw.match(new RegExp(`name="${k}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`))?.[1] ?? '', 'latin1').toString('utf8')
      const r = saved.find((x) => x.token === field('token'))
      Object.assign(r, { text: field('text'), category: field('category'), photoCount: raw.split('name="keep"').length + raw.split('name="photos"').length - 2 })
      r.logs.push({ id: r.logs.length + 1, status: '접수됨', by: '입주민', memo: '내용을 고쳤어요', at: new Date().toISOString(), photos: [] })
      return send(200, { ok: true })
    }
    if (url.pathname.includes('/report') && !url.pathname.endsWith('/reports')) {
      const { token, action, memo } = route.request().postDataJSON()
      const r = saved.find((x) => x.token === token)
      if (!r) return send(404, { error: { code: 'REPORT_NOT_FOUND', message: '찾을 수 없는 링크예요' } })
      const log = (status, by, m = null, photos = []) => (r.logs.push({ id: r.logs.length + 1, status, by, memo: m, at: new Date().toISOString(), photos }), (r.status = status))
      if (action === 'demo-complete') {
        log('배정됨', '관리사무소', '담당자가 정해졌어요 (예시)')
        log('처리 중', '관리사무소', '현장을 확인하고 있어요 (예시)')
        log('완료', '관리사무소', '고장 난 부분을 고쳤어요 (예시)', r.photo ? [photo] : [])
      }
      if (action === 'reopen') log('재검토 요청', '입주민', memo || null)
      return send(200, { ...r, demo: true, photos: Array(r.photoCount).fill(0).map((_, i) => `${photo}#${i}`), canCancel: r.status === '접수됨', reopenUntil: r.status === '완료' ? new Date(Date.now() + 7 * 864e5).toISOString() : null })
    }
    if (url.pathname.endsWith('/my')) return send(200, { reports: saved })
    const raw = (route.request().postDataBuffer() ?? Buffer.from('')).toString('latin1')
    const field = (k) => Buffer.from(raw.match(new RegExp(`name="${k}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`))?.[1] ?? '', 'latin1').toString('utf8')
    const n = String(saved.length + 1).padStart(3, '0')
    const r = { no: `261231-${n}`, token: 'm'.repeat(29) + n, createdAt: new Date().toISOString() }
    const photoCount = raw.split('name="photos"').length - 1
    saved.unshift({ ...r, category: field('category'), text: field('text'), status: '접수됨', location: places[field('location')], photoCount, photo: photoCount ? photo : null, logs: [{ id: 1, status: '접수됨', by: '입주민', memo: null, at: r.createdAt, photos: [] }] })
    await new Promise((ok) => setTimeout(ok, 700))
    return send(201, r)
  })
}
