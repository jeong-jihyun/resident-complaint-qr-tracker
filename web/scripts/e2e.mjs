// 실제 주소를 눌러 저장까지 확인한다. 쓰는 법: node scripts/e2e.mjs https://stage-2....pages.dev  (화면만: MOCK=1)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { mock, signIn } from './mock.mjs'

const base = process.argv[2] ?? 'http://localhost:8788'
const MOCK = !!process.env.MOCK
const place = 'kok-autotest'
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ko-KR', permissions: ['clipboard-read', 'clipboard-write'] })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
if (MOCK) await mock(page)
const ok = (t) => console.log('확인', t)
const button = (name) => page.getByRole('button', { name, exact: true })

await page.goto(`${base}/r/no-such-qr`)
await page.getByText('등록되지 않은 QR이에요').waitFor()
ok('모르는 QR 안내')

await page.goto(`${base}/r/${place}`)
await page.getByRole('heading', { name: '자동 점검' }).waitFor()
await button('시설').click()
await page.fill('#text', '자동 점검\n<b>굵게</b> "따옴표" 😀')
const files = ['kids', 'walk', 'garden'].map((n) => `public/photos/${n}.jpg`)
await page.locator('input[type=file]').last().setInputFiles([...files, ...files, ...files, ...files])
await page.getByText('10/10장').waitFor({ timeout: 60000 })
await page.getByText('사진은 10장까지라 10장만 넣었어요').waitFor()
await page.reload()
assert.match(await page.inputValue('#text'), /^자동 점검\n<b>/)
ok('화면이 새로 열려도 적은 글이 남음')
await page.locator('input[type=file]').last().setInputFiles([...files, ...files, ...files, files[0]])
await page.getByText('10/10장').waitFor({ timeout: 60000 })
await button('다음').click()
await page.fill('#unit', '102동 1104호')
await page.fill('#email', 'autotest@example.com')
await button('접수하기').click()
await page.locator('#agreed-err').waitFor()
await page.check('.check input')

// 인터넷이 끊겼다가 돌아온 경우
await page.route('**/api/reports', (r) => r.abort(), { times: 1 })
await button('접수하기').click()
await page.getByText('접수하지 못했어요').waitFor()
await button('다시 보내기').click()
await page.getByRole('heading', { name: '접수했어요' }).waitFor({ timeout: 90000 })
const no = await page.locator('.kv dd').first().innerText()
assert.match(no, /^\d{6}-\d{3,}$/)
ok(`사진 10장 접수, 접수번호 ${no}`)
await page.reload()
assert.equal(await page.locator('.kv dd').first().innerText(), no)
await page.goto(`${base}/my`)
const card = page.locator('.item').first()
await card.waitFor()
assert.match(await card.innerText(), /접수됨[\s\S]*자동 점검[\s\S]*<b>굵게<\/b> "따옴표" 😀/)
assert.match(await card.innerText(), /10장/)
await page.waitForFunction(() => document.querySelector('.item img')?.naturalWidth > 0, null, { timeout: 30000 })
ok('내 민원에 글과 사진이 보임')
await page.goBack()
await page.goBack()
assert.ok(!page.url().includes('/new'), '뒤로 가도 보낸 양식이 다시 열리지 않음')

// 3단계: 조회 링크, 다시 요청, 취소
await page.goto(`${base}/my`)
await card.click()
await page.getByRole('heading', { name: '처리 과정' }).waitFor()
const link = page.url()
assert.match(link, /\/s\/[A-Za-z0-9_-]{32}$/)
assert.equal(await page.locator('.photos .view').count(), 10)
const see = async (list) => {
  await page.waitForFunction((n) => document.querySelectorAll('.timeline li').length === n, list.length)
  assert.deepEqual(await page.locator('.timeline b').allInnerTexts(), list)
}
await see(['접수됨'])
await button('조회 링크 복사').click()
await page.getByText('복사했어요').waitFor()
assert.equal(await page.evaluate(() => navigator.clipboard.readText()), link)

// 4단계: 관리사무소가 배정하고 처리한다. 같은 휴대폰에서 직원 화면만 따로 연다
const CHECK = process.env.CHECK_TOKEN
if (!MOCK && !CHECK) throw new Error('CHECK_TOKEN이 없어 관리사무소를 점검할 수 없음')
const staffPage = async (role) => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', permissions: ['clipboard-read', 'clipboard-write'] })
  const p = MOCK ? page : await c.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await signIn(p, role, MOCK ? undefined : CHECK)
  return p
}
const boss = await staffPage('boss')
await boss.goto(`${base}/office/reports?f=${encodeURIComponent('전체')}`)
await boss.getByLabel('민원 검색').fill(no)
await boss.locator('.list .item').first().click()
await boss.getByRole('heading', { name: '변경 기록' }).waitFor()
if (!MOCK) assert.match(await boss.locator('.detail').innerText(), /102동 1104호[\s\S]*신청함/)
const staffSee = (p, list) => p.waitForFunction((want) => JSON.stringify([...document.querySelectorAll('.timeline b')].map((e) => e.textContent)) === JSON.stringify(want), list, { timeout: 30000 })
await boss.getByText('추천:').waitFor()
await boss.getByRole('button', { name: '배정', exact: true }).click()
await staffSee(boss, ['배정됨', '접수됨'])
ok('관리소장: 추천 담당자 배정')

const worker = MOCK ? boss : await staffPage('worker')
if (!MOCK) {
  await worker.goto(`${base}/office/staff`)
  await worker.waitForURL(`${base}/office`)
  assert.equal(await worker.locator('.side a').count(), 3)
  await worker.goto(boss.url())
  await worker.getByRole('heading', { name: '변경 기록' }).waitFor()
  const text = await worker.locator('.detail').innerText()
  assert.ok(text.includes('102동') && !text.includes('1104호'), '담당자에게는 동까지만')
  assert.equal(await worker.locator('#assignee').count(), 0)
  ok('담당자: 맡은 민원만, 동까지만 보이고 배정은 못 함')
}
await worker.locator('.act').getByRole('button', { name: '처리 중', exact: true }).click()
await worker.getByRole('button', { name: '처리 중으로 저장' }).click()
await staffSee(worker, ['처리 중', '배정됨', '접수됨'])
if (!MOCK) {
  // 관리소장이 예전 화면을 열어 둔 채 다른 상태로 바꾸려는 경우
  await boss.locator('.act').getByRole('button', { name: '보류', exact: true }).click()
  await boss.fill('#notice', '늦게 누름')
  await boss.getByRole('button', { name: '보류로 저장' }).click()
  await boss.getByText('그사이 상태가 바뀌었어요').waitFor()
  ok('두 사람이 동시에 바꾸면 나중 사람에게 알려 줌')
}
await worker.locator('.act').getByRole('button', { name: '완료', exact: true }).click()
await worker.getByRole('button', { name: '완료로 저장' }).click()
await worker.getByText('한 줄 적어 주세요').waitFor()
await worker.fill('#notice', '버튼 부품을 교체했어요')
await worker.locator('.act input[type=file]').last().setInputFiles(files[0])
await worker.getByText('1/10장').waitFor({ timeout: 30000 })
await worker.getByRole('button', { name: '완료로 저장' }).click()
await staffSee(worker, ['완료', '처리 중', '배정됨', '접수됨'])
await worker.fill('#memo', '직원끼리 보는 메모')
await worker.getByRole('button', { name: '메모 저장' }).click()
await worker.getByRole('button', { name: '저장됨' }).waitFor()
ok('처리 중, 완료(안내와 사진), 내부 메모')
await page.goto(link)
await see(['완료', '처리 중', '배정됨', '접수됨'])
assert.ok(!(await page.locator('.pane').innerText()).includes('직원끼리 보는 메모'), '내부 메모는 입주민에게 안 보임')
assert.ok(!(await page.locator('.pane').innerText()).includes('점검 담당'), '직원 이름은 입주민에게 안 보임')
await page.getByText('버튼 부품을 교체했어요').waitFor()
assert.equal(await page.locator('.timeline .photos .view').count(), 1)
assert.equal(await button('삭제하기').count(), 0, '확인을 시작한 뒤에는 지울 수 없음')
await page.fill('#memo', '다시 꺼졌어요')
await button('다시 요청하기').click()
await see(['재검토 요청', '완료', '처리 중', '배정됨', '접수됨'])
await page.getByText('다시 꺼졌어요').waitFor()
assert.equal(await button('다시 요청하기').count(), 0)
ok('입주민: 조회 링크 복사, 진행 과정, 처리 결과 사진, 다시 요청')

const friend = await (await browser.newContext()).newPage()
if (!MOCK) {
  await friend.goto(link)
  await friend.getByText('다시 꺼졌어요').waitFor()
  assert.ok(!/102동 1104호|autotest@/.test(await friend.content()))
  ok('다른 기기에서도 링크로 열리고 동·호수와 이메일은 보이지 않음')
}
await page.goto(`${base}/s/${'A'.repeat(32)}`)
await page.getByText('찾을 수 없는 링크예요').waitFor()
await page.goto(`${base}/r/${place}/new?type=${encodeURIComponent('기타')}`)
await page.fill('#text', '자동 점검 수정 전')
await page.locator('input[type=file]').last().setInputFiles(files.slice(0, 2))
await page.getByText('2/10장').waitFor({ timeout: 30000 })
await button('다음').click()
await page.fill('#unit', '101동 101호')
await page.check('.check input')
await button('접수하기').click()
await page.getByRole('link', { name: '진행 상황 보기' }).click()
await page.getByRole('link', { name: '수정하기' }).waitFor()
const second = page.url()
if (!MOCK) {
  await friend.goto(second)
  await friend.getByText('자동 점검 수정 전').waitFor()
  assert.equal(await friend.getByText('수정하기').count(), 0)
  await friend.goto(`${second}/edit`)
  await friend.getByText('접수한 휴대폰에서만').waitFor()
  ok('링크만 받은 다른 기기에서는 수정과 삭제가 안 됨')
}
await page.getByRole('link', { name: '수정하기' }).click()
await page.locator('#text').waitFor()
if (!MOCK) assert.equal(await page.inputValue('#unit'), '101동 101호')
await page.fill('#text', '')
await button('고친 내용 저장').click()
await page.locator('#text-err').waitFor()
await page.fill('#text', '자동 점검 수정 후')
await page.getByText('청소', { exact: true }).click()
await button('사진 1 지우기').click()
await page.locator('input[type=file]').last().setInputFiles(files)
await page.getByText('4/10장').waitFor({ timeout: 30000 })
await button('고친 내용 저장').click()
await see(['내용 수정', '접수됨'])
await page.locator('.body', { hasText: '자동 점검 수정 후' }).waitFor()
assert.match(await page.locator('.pane').innerText(), /청소/)
assert.equal(await page.locator('.photos .view').count(), 4)
await page.waitForFunction(() => [...document.querySelectorAll('.photos img')].every((i) => i.naturalWidth > 0), null, { timeout: 30000 })
ok('유형, 내용, 사진 수정')
await button('삭제하기').click()
await button('그대로 두기').click()
await button('삭제하기').click()
await page.locator('dialog[open]').getByRole('button', { name: '삭제하기' }).click()
await page.getByText('민원을 지웠어요').waitFor()
await page.waitForFunction(() => document.querySelectorAll('.item').length === 1)
await page.goto(second)
await page.getByText('찾을 수 없는 링크예요').waitFor()
ok('한 번 더 묻고 완전 삭제, 링크도 열리지 않음')

if (!MOCK) {
  const api = context.request
  const jpg = { name: '1.jpg', mimeType: 'image/jpeg', buffer: readFileSync(files[0]) }
  const send = (over = {}, headers) => api.post(`${base}/api/reports`, { headers, multipart: { location: place, category: '기타', text: '자동 점검 중복', unit: '', email: '', agreed: 'yes', clientKey: crypto.randomUUID(), ...over } })
  const key = crypto.randomUUID()
  const [a, b] = await Promise.all([send({ clientKey: key, photos: jpg }), send({ clientKey: key, photos: jpg })])
  const [x, y] = [await a.json(), await b.json()]
  assert.equal(x.no, y.no)
  ok(`같은 접수를 동시에 두 번 보내도 한 건 (${x.no})`)
  for (const [name, over, status] of [
    ['빈 내용', { text: '  ' }, 400], ['201자', { text: '가'.repeat(201) }, 400], ['없는 유형', { category: '해킹' }, 400],
    ['동의 없음', { agreed: '' }, 400], ['잘못된 이메일', { email: 'abc' }, 400], ['모르는 위치', { location: 'nope-nope' }, 404],
    ['사진이 아닌 파일', { photos: { ...jpg, buffer: Buffer.from('<script>') } }, 400],
    ['큰 사진', { photos: { ...jpg, buffer: Buffer.concat([jpg.buffer, Buffer.alloc(1.6 * 1024 * 1024)]) } }, 413],
  ]) assert.equal((await send(over)).status(), status, name)
  ok('잘못된 입력 8가지 거절')
  assert.equal((await send({}, { Origin: 'https://evil.example' })).status(), 403)
  assert.equal((await api.get(`${base}/api/reports`)).status(), 404)
  ok('다른 사이트에서 보낸 접수와 허용하지 않은 주소 거절')
  const mine = await (await api.post(`${base}/api/my`, { data: { tokens: [x.token, 'A'.repeat(32), x.no] } })).text()
  assert.equal(JSON.parse(mine).reports.length, 1)
  assert.ok(!/unit|email|autotest@/.test(mine))
  const act = (token, action, memo) => api.post(`${base}/api/report/action`, { data: { token, action, memo } })
  const own = (path, data) => api.post(`${base}/api/own/${path}`, { data })
  for (const [name, res, status] of [
    ['완료 전 다시 요청', await act(x.token, 'reopen'), 409], ['모르는 일', await act(x.token, 'delete'), 400], ['없는 열쇠', await act('A'.repeat(32), 'reopen'), 404],
    ['접수번호로 조회', await api.post(`${base}/api/report`, { data: { token: x.no } }), 404], ['긴 이유', await act(x.token, 'reopen', '가'.repeat(201)), 400],
    ['남의 열쇠로 삭제', await own('delete', { token: x.token, key: crypto.randomUUID() }), 403], ['남의 열쇠로 불러오기', await own('load', { token: x.token, key: crypto.randomUUID() }), 403],
  ]) assert.equal(res.status(), status, name)
  const staffApi = (role, token = CHECK) => (path, data) => api.fetch(`${base}/api/office/${path}`, { method: data ? 'POST' : 'GET', data, headers: { 'x-kok-auth': token, 'x-kok-test-role': role } })
  const [asBoss, asWorker] = [staffApi('boss'), staffApi('worker')]
  const rows = (await (await asBoss('reports')).json()).reports
  const id = rows.find((r) => r.no === x.no).id
  assert.equal((await api.get(`${base}/api/office/reports`)).status(), 401, '로그인 없이 목록')
  assert.equal((await staffApi('boss', CHECK.slice(0, -6) + 'AAAAAA')('reports')).status(), 401, '가짜 신분증')
  assert.equal((await asWorker('report', { id })).status(), 404, '맡지 않은 민원')
  assert.equal((await asWorker('staff')).status(), 403, '담당자가 직원 목록')
  const people = (await (await asBoss('staff')).json()).staff
  const worker1 = people.find((p) => p.role === 'worker').id
  assert.equal((await asWorker('assign', { id, staff: worker1, from: '접수됨' })).status(), 403, '담당자가 배정')
  assert.ok(rows.every((r) => r.location === '자동 점검'), '다른 단지 민원은 보이지 않음')
  const change = (to, memo = '') => async (from) => (await api.post(`${base}/api/office/status`, { headers: { 'x-kok-auth': CHECK }, multipart: { id, from, to, memo } })).status()
  assert.equal(await change('완료', '건너뛰기')('접수됨'), 409, '순서를 건너뛴 완료')
  assert.equal(await change('반려')('접수됨'), 400, '이유 없는 반려')
  assert.equal((await asBoss('assign', { id, staff: worker1, from: '접수됨' })).status(), 200)
  assert.equal(await change('처리 중')('배정됨'), 200)
  assert.equal(await change('완료', '자동 점검 완료')('처리 중'), 200)
  const invite = await (await asBoss('invite', { id: worker1 })).json()
  assert.match(invite.code, /^[A-Za-z0-9_-]{32}$/)
  assert.equal((await asWorker('invite', { id: worker1 })).status(), 403, '담당자가 초대')
  ok('권한: 로그인, 단지, 역할, 처리 순서를 서버가 막음')
  assert.equal((await own('delete', { token: x.token, key })).status(), 409, '완료된 민원 삭제')
  assert.equal((await api.post(`${base}/api/own/edit`, { multipart: { token: x.token, key, category: '기타', text: '몰래 수정' } })).status(), 409, '완료된 민원 수정')
  const twice = await Promise.all([act(x.token, 'reopen'), act(x.token, 'reopen')])
  assert.deepEqual(twice.map((r) => r.status()).sort(), [200, 409])
  ok('순서에 맞지 않거나 남의 민원을 건드리는 요청 거절, 동시에 두 번 눌러도 한 번만 처리')
  ok('조회 열쇠가 맞는 민원만, 동·호수와 이메일 없이 돌려줌')
}
assert.deepEqual(errors, [])
await browser.close()
console.log('모두 통과')
