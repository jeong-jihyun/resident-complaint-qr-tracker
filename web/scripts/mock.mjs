// Supabase에 닿지 않는 곳에서 화면만 점검할 때 쓰는 가짜 응답
import { ITEMS, amounts, unit } from './fee-file.mjs'
import { readFileSync } from 'node:fs'
const places = { demo: '지하주차장 B2 · C구역', 'demo-lift': '103동 엘리베이터 2호기', 'demo-bins': '105동 분리수거장', 'kok-autotest': '자동 점검' }
const CHECK = Buffer.from('{}').toString('base64') + '.' + Buffer.from('{"iss":"mock"}').toString('base64') + '.x'
/** 직원으로 들어간 것처럼 만든다. token을 주지 않으면 가짜 응답용 */
export const signIn = (page, role = 'boss', token = CHECK) => page.addInitScript(([t, r]) => { sessionStorage.setItem('kok.check', t); sessionStorage.setItem('kok.check.role', r) }, [token, role])

export async function mock(page) {
  const staff = [['s0', '정지현', '관리소장', 'boss', [], ''], ['s1', '김도윤', '설비', 'worker', ['시설', '안전'], '평일 09:00~18:00'], ['s2', '이서연', '미화', 'worker', ['청소'], '평일 08:00~17:00'], ['s3', '박준호', '경비', 'worker', ['주차', '소음'], '매일 18:00~09:00']]
    .map(([id, name, job, role, categories, hours]) => ({ id, name, job, role, categories, hours, active: true, joined: role === 'boss', me: role === 'boss' }))
  const saved = []
  const photo = 'data:image/jpeg;base64,' + readFileSync('public/photos/garden.jpg').toString('base64')
  const complex = { name: '리버뷰 아파트', households: 640, hours: '평일 09:00~18:00', keep: 90, cleanedAt: new Date(Date.now() - 5 * 36e5).toISOString(), cleaned: 2, due: { 시설: 48, 청소: 24, 소음: 24, 주차: 24, 안전: 4, 기타: 48 } }
  const spots = [['demo', '공용', 2, 2], ['demo-lift', '103동', 1, 0], ['demo-bins', '105동', 1, 1]].map(([token, building, total, open], i) => ({ id: `p${i}`, building, name: places[token], token, active: true, total, open }))
  // 관리사무소 화면을 채울 예시 민원
  const H = 3600e3
  const sample = (no, place, category, text, status, hours, who, photoCount, repeat = 1) => ({ no, token: 'o' + no, location: places[place] ?? place, category, text, status, createdAt: new Date(Date.now() - hours * H).toISOString(), photoCount, photo: photoCount ? photo : null, who, repeat, memo: '', unit: '103동 702호', logs: [{ id: 1, status: '접수됨', by: '입주민', memo: null, at: new Date(Date.now() - hours * H).toISOString(), photos: [] }] })
  const others = process.env.EMPTY ? [] : [sample('261229-004', 'demo', '시설', '기둥 옆 조명이 꺼져 어두워요', '처리 중', 52, 's1', 2, 3), sample('261230-002', 'demo-bins', '청소', '수거함 옆에 봉투가 쌓여 있어요', '배정됨', 9, 's2', 1), sample('261230-001', 'demo', '주차', '소방 구역에 차가 서 있어요', '접수됨', 5, null, 0), sample('261228-003', 'demo-lift', '시설', '버튼 불이 들어오지 않아요', '완료', 70, 's1', 1)]
  const due = { 시설: 48, 청소: 24, 소음: 24, 주차: 24, 안전: 4, 기타: 48 }
  const open = (s) => !['완료', '반려'].includes(s)
  async function office(route, url, send) {
    const path = url.pathname.split('/office')[1]
    const role = route.request().headers()['x-kok-test-role']
    const me = role === 'worker' ? staff[1] : staff[0]
    const all = [...saved, ...others].filter((r) => role !== 'worker' || r.who === 's1')
    const log = (r, status, memo, photos = []) => (r.logs.push({ id: r.logs.length + 1, status, by: me.name, memo, at: new Date().toISOString(), photos }), (r.status = status))
    if (path === '/me') return send(200, { ...me, complex: complex.name, place: 'demo' })
    if (path === '/staff' && route.request().method() === 'GET') return send(200, { staff })
    if (path === '/reports') return send(200, { reports: all.map((r) => { const late = open(r.status) && r.status !== '보류' && Date.now() - new Date(r.createdAt) > due[r.category] * H; const a = staff.find((s) => s.id === r.who); return { id: r.token, no: r.no, location: r.location, category: r.category, text: r.text, status: r.status, createdAt: r.createdAt, open: open(r.status), late, due: due[r.category], repeat: r.repeat ?? 1, photoCount: r.photoCount, photo: r.photo, assignee: a ? { id: a.id, name: a.name } : null } }).sort((a, b) => b.late - a.late || b.open - a.open || !!a.assignee - !!b.assignee) })
    if (path === '/status') {
      const raw = (route.request().postDataBuffer() ?? Buffer.from('')).toString('latin1')
      const field = (k) => Buffer.from(raw.match(new RegExp(`name="${k}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`))?.[1] ?? '', 'latin1').toString('utf8')
      log(all.find((r) => r.token === field('id')), field('to'), field('memo') || null, Array(raw.split('name="photos"').length - 1).fill(0).map((_, i) => `${photo}#r${i}`))
      return send(200, { ok: true })
    }
    const d = route.request().postDataJSON()
    if (path === '/staff') { const s = staff.find((x) => x.id === d.id); s ? Object.assign(s, d) : staff.push({ ...d, id: `s${staff.length}`, role: 'worker', joined: false, me: false }); return send(200, { ok: true }) }
    if (path === '/invite') return send(200, { code: 'i'.repeat(32) })
    const r = all.find((x) => x.token === d.id)
    if (path === '/report') return send(200, { id: r.token, unit: role === 'worker' ? '103동' : r.unit ?? null, email: true, erased: false, mail: { kind: r.status === '완료' ? '완료' : '접수됨', state: 'sent' }, memo: r.memo ?? '', photos: Array(r.photoCount).fill(0).map((_, i) => `${photo}#${i}`), logs: r.logs })
    if (path === '/assign') { const s = staff.find((x) => x.id === d.staff); r.who = s.id; log(r, ['접수됨', '확인 중', '재검토 요청'].includes(r.status) ? '배정됨' : r.status, `담당자가 정해졌어요 (${s.job})`); return send(200, { ok: true }) }
    if (path === '/memo') { r.memo = d.memo; return send(200, { ok: true }) }
    return send(404, { error: { code: 'NOT_FOUND', message: '없는 주소예요' } })
  }
  // 소식과 마트 전단지
  const day = (n) => new Date(Date.now() + 9 * H + n * 864e5).toISOString().slice(0, 10)
  const flyer = (n) => 'data:image/jpeg;base64,' + readFileSync(`scripts/fixtures/flyer${n}.jpg`).toString('base64')
  const item = (id, kind, title, more = {}) => ({ id, kind, title, body: '', photos: [], at: null, place: null, shop: null, from: null, to: null, link: null, top: false, state: 'on', ended: false, posted: `${day(-1)}T10:00:00`, ...more })
  const news = process.env.EMPTY ? [] : [
    item('n1', '공지', '103동 엘리베이터 2호기 점검', { top: true, body: '1월 4일 오전 10시부터 12시까지 정기 점검을 합니다. 1호기를 이용해 주세요.' }),
    item('n2', '반상회', '1월 반상회', { at: `${day(7)}T19:00`, place: '관리동 2층 회의실', body: '이야기할 내용\n1. 지하주차장 조명 교체\n2. 분리수거장 이용 시간' }),
    item('n3', '행사', '새해 어린이 놀이 한마당', { at: `${day(9)}T14:00`, place: '중앙 놀이터', body: '제기차기와 윷놀이를 해요. 참가비는 없습니다.', photos: [{ id: 'p3', url: 'data:image/jpeg;base64,' + readFileSync('public/photos/kids.jpg').toString('base64') }] }),
    item('n4', '마트', '이번 주 전단지', { shop: '이마트', link: 'https://eapp.emart.com/leaflet/leafletView_EL.do' }),
    item('n5', '마트', '새해맞이 특가', { shop: '햇살마트', from: day(1), to: day(5), body: '단지 정문 건너편, 오전 9시부터 밤 10시까지', photos: [{ id: 'p5', url: flyer(1) }] }),
    item('n6', '마트', '주말 장보기', { shop: '새벽상회', from: day(1), to: day(3), photos: [{ id: 'p6', url: flyer(2) }] }),
  ]
  const newsApi = (route, url, send) => {
    const path = url.pathname.split('/news')[1]
    if (path === '/list') return send(200, { news: news.filter((n) => n.state === 'on' && !n.ended) })
    if (path === '/office') return send(200, { news: [...news].sort((a, b) => (b.state === 'wait') - (a.state === 'wait')) })
    if (path === '/act') { const { id, action } = route.request().postDataJSON(); const i = news.findIndex((n) => n.id === id); action === 'show' ? (news[i].state = 'on') : news.splice(i, 1); return send(200, { ok: true }) }
    const raw = (route.request().postDataBuffer() ?? Buffer.from('')).toString('latin1')
    const field = (k) => Buffer.from(raw.match(new RegExp(`name="${k}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`))?.[1] ?? '', 'latin1').toString('utf8')
    const resident = path === '/send'
    const kind = resident ? '마트' : field('kind')
    const meet = ['반상회', '행사'].includes(kind)
    const old = news.find((n) => n.id === field('id'))
    const row = item(old?.id ?? `n${news.length + 10}`, kind, field('title'), { body: field('body'), top: field('top') === 'yes', state: resident ? 'wait' : 'on', at: meet ? field('at') : null, place: meet ? field('place') : null, shop: kind === '마트' ? field('shop') : null, from: kind === '마트' ? field('from') : null, to: kind === '마트' ? field('to') : null, link: field('link') || null, photos: [...(old?.photos ?? []).filter((p) => raw.includes(`\r\n${p.id}\r\n`)), ...Array(raw.split('name="photos"').length - 1).fill(0).map((_, i) => ({ id: `new${i}`, url: flyer(2) }))] })
    old ? Object.assign(old, row) : news.unshift(row)
    return send(200, { ok: true })
  }
  // 관리비: 서버 함수 kok-fee와 같은 모양. FEES를 비우면(EMPTY) 첫 달을 올리기 전 화면
  const homes = new Map()
  const fees = []
  const links = new Map()
  const putFee = (month, due, items, rows) => {
    let fresh = 0
    for (const [dong, ho, area] of rows) { const k = `${dong}-${ho}`; if (!homes.has(k)) { homes.set(k, { dong, ho, area, code: homes.size ? `7K3M${[...String(homes.size).padStart(4, '0')].map((d) => 'ABCDEFGHJK'[d]).join('')}` : '7K3M92QF' }); fresh++ } }
    const old = fees.find((f) => f.month === month)
    const row = { id: old?.id ?? `f${fees.length}`, month, due, items, rows, homes: rows.length, on: true, saved: new Date(Date.now() - 2 * H).toISOString() }
    old ? Object.assign(old, row) : fees.push(row)
    fees.sort((a, b) => b.month.localeCompare(a.month))
    return { homes: rows.length, fresh }
  }
  if (!process.env.EMPTY) {
    for (const [month, due, factor] of [['2025-12', '2026-01-31', 1.05], ['2026-11', '2026-12-31', 0.8], ['2026-12', '2027-01-31', 1]])
      putFee(month, due, ITEMS, Array(640).fill(0).map((_, i) => { const v = amounts(i, factor); return [...unit(i), 84.95, v, v.reduce((a, b) => a + b, 0)] }))
    ;[...homes.values()].slice(1, 213).forEach((h, i) => links.set(`x${i}`, h))
    links.set('mockkey', [...homes.values()][0])
  }
  const feeApi = (route, url, send) => {
    const d = route.request().postDataJSON?.() ?? {}
    const no = (status, code, message) => send(status, { error: { code, message } })
    const path = url.pathname.split('/fee/')[1]
    if (path === 'link') {
      const h = [...homes.values()].find((x) => x.code === d.code)
      if (!h) return no(404, 'BAD_CODE', '맞는 코드가 아니에요. 안내문을 다시 확인해 주세요')
      const key = `key${links.size}`
      links.set(key, h)
      return send(200, { key })
    }
    if (path === 'view') {
      const h = links.get(d.key)
      if (!h) return no(404, 'NOT_LINKED', '연결이 끊어졌어요. 관리사무소에서 새 코드를 받아 다시 적어 주세요')
      return send(200, { home: { dong: h.dong, ho: h.ho, area: h.area }, bills: fees.filter((f) => f.on).flatMap((f) => {
        const mine = f.rows.find((r) => r[0] === h.dong && r[1] === h.ho)
        const same = f.rows.filter((r) => r[2] === h.area)
        const mean = (g) => Math.round(same.reduce((a, r) => a + g(r), 0) / same.length)
        return mine ? [{ month: f.month, due: f.due, items: f.items, amounts: mine[3], total: mine[4], avg: same.length >= 5 ? { total: mean((r) => r[4]), amounts: f.items.map((_, i) => mean((r) => r[3][i])) } : null }] : []
      }) })
    }
    if (path === 'unlink') return links.delete(d.key), send(200, { ok: true })
    if (path === 'office') return send(200, { fees: fees.map(({ rows, items, ...f }) => f), homes: homes.size, linked: new Set(links.values()).size })
    if (path === 'save') return send(200, putFee(d.month, d.due, d.items, d.rows))
    if (path === 'show') return (fees.find((f) => f.id === d.id).on = d.on), send(200, { ok: true })
    const used = new Set(links.values())
    if (path === 'codes') return send(200, { homes: [...homes.values()].filter((h) => d.all || !used.has(h)).map(({ dong, ho, code }) => ({ dong, ho, code })) })
    const h = homes.get(`${d.dong}-${d.ho}`)
    if (!h) return no(404, 'NO_HOME', '올린 관리비에 없는 세대예요. 동과 호를 확인해 주세요')
    for (const [k, v] of links) if (v === h) links.delete(k)
    h.code = 'NEW2CDE3'
    return send(200, { dong: h.dong, ho: h.ho, code: h.code })
  }
  await page.route('**/api/**', async (route) => {
    if (process.env.SLOW) await new Promise((r) => setTimeout(r, +process.env.SLOW)) // 느린 인터넷 흉내
    const url = new URL(route.request().url())
    const send = (status, json) => route.fulfill({ status, json })
    if (url.pathname.includes('/api/news/')) return newsApi(route, url, send)
    if (url.pathname.includes('/api/fee/')) return feeApi(route, url, send)
    if (url.pathname.includes('/api/office/')) return office(route, url, send)
    if (url.pathname.includes('/api/setup/')) {
      const d = route.request().method() === 'POST' ? route.request().postDataJSON() : null
      if (url.pathname.endsWith('/settings')) return d ? (Object.assign(complex, d), send(200, { ok: true })) : send(200, complex)
      if (!d) return send(200, { locations: spots })
      const name = d.building === '공용' ? d.name : `${d.building} ${d.name}`
      if (spots.some((x) => x.name === name && x.id !== d.id)) return send(409, { error: { code: 'DUPLICATE', message: '이미 있는 위치예요' } })
      const old = spots.find((x) => x.id === d.id)
      if (old) Object.assign(old, { ...d, name })
      else { spots.unshift({ id: `p${spots.length}`, building: d.building, name, token: `newplace${spots.length}`, active: true, total: 0, open: 0 }); places[`newplace${spots.length - 1}`] = name }
      return send(200, { ok: true })
    }
    if (url.pathname.endsWith('/health')) return send(200, { ok: true })
    if (url.pathname.endsWith('/location')) {
      const name = places[url.searchParams.get('token')]
      return name ? send(200, { name, complex: '리버뷰 아파트', demo: true, keep: 90 }) : send(404, { error: { code: 'LOCATION_NOT_FOUND', message: '등록되지 않은 QR이에요' } })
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
