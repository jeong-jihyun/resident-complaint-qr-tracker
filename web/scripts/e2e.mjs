// 실제 주소를 눌러 저장까지 확인한다. 쓰는 법: node scripts/e2e.mjs https://stage-2....pages.dev  (화면만: MOCK=1)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { amounts, feeFile } from './fee-file.mjs'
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
const card = page.locator('a.item').first()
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
assert.equal(await page.getByRole('link', { name: '관리사무소로' }).count(), 0, '입주민에게는 관리사무소 버튼이 없음')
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
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true })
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
if (!MOCK) assert.match(await boss.locator('.detail').innerText(), /102동 1104호[\s\S]*접수 안내 점검용이라 보내지 않음/)
const staffSee = (p, list) => p.waitForFunction((want) => JSON.stringify([...document.querySelectorAll('.timeline b')].map((e) => e.textContent)) === JSON.stringify(want), list, { timeout: 30000 })
await boss.getByText('추천:').waitFor()
await boss.getByRole('button', { name: '배정', exact: true }).click()
await staffSee(boss, ['배정됨', '접수됨'])
ok('관리소장: 추천 담당자 배정')

const worker = MOCK ? boss : await staffPage('worker')
if (!MOCK) {
  await worker.goto(`${base}/office/staff`)
  await worker.waitForURL(`${base}/office`)
  assert.equal(await worker.locator('.side a').count(), 4)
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
if (!MOCK) {
  await worker.reload()
  await worker.getByText('완료 안내 점검용이라 보내지 않음').waitFor()
  ok('접수와 완료 때 메일 안내가 준비됨 (점검 단지는 실제로 보내지 않음)')
}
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

// 5단계: 위치 QR과 설정
await boss.goto(`${base}/office/locations`)
const spot = `점검 ${Date.now().toString(36)}`
const dialog = boss.locator('dialog[open]')
const cardOf = (t) => boss.locator('.cards article', { hasText: t })
await boss.getByRole('button', { name: '위치 추가' }).click()
await dialog.getByRole('button', { name: 'QR 만들기' }).click()
await dialog.getByText('위치 이름을 적어 주세요').waitFor()
await dialog.locator('#p-building').fill('101동')
await dialog.locator('#p-name').fill(spot)
await dialog.getByRole('button', { name: 'QR 만들기' }).click()
await cardOf(spot).waitFor()
await boss.getByRole('button', { name: '위치 추가' }).click()
await dialog.locator('#p-building').fill('101동')
await dialog.locator('#p-name').fill(spot)
await dialog.getByRole('button', { name: 'QR 만들기' }).click()
await dialog.getByText('이미 있는 위치예요').waitFor()
await dialog.getByRole('button', { name: '닫기' }).click()
await cardOf(spot).getByRole('button', { name: '안내판 보기' }).click()
const target = await dialog.getByRole('link', { name: '입주민 화면 열어 보기' }).getAttribute('href')
const { default: jsQR } = await import('jsqr')
const { PNG } = await import('pngjs')
const read = (buffer) => { const p = PNG.sync.read(buffer); return jsQR(new Uint8ClampedArray(p.data), p.width, p.height)?.data }
const site = 'https://resident-complaint-qr-tracker.pages.dev'
assert.equal(read(await dialog.locator('.sticker').screenshot()), site + target, '화면의 QR')
const [file] = await Promise.all([boss.waitForEvent('download'), dialog.getByRole('button', { name: '그림으로 저장' }).click()])
assert.equal(read(readFileSync(await file.path())), site + target, '저장한 그림의 QR')
await dialog.getByRole('button', { name: '닫기' }).click()
await page.goto(base + target)
await page.getByRole('heading', { name: `101동 ${spot}` }).waitFor()
ok('위치 추가, 중복 거절, QR을 읽으면 그 위치의 접수 화면')
{
  // 소식: 입주민이 비스듬히 찍은 종이 전단지를 펴서 보내고, 관리사무소가 보이기를 누르면 나온다
  const name = `점검${Date.now().toString(36)}`
  const soon = new Date(Date.now() + 9 * 36e5 + 3 * 864e5).toISOString().slice(0, 10)
  await page.goto(`${base}/r/${place}`)
  await page.locator('.tabs').getByRole('link', { name: '마트' }).click()
  await page.getByRole('link', { name: '전단지 올리기' }).click()
  await button('보내기').click()
  await page.getByText('가게 이름을 적어 주세요').waitFor()
  await page.locator('input[type=file]').last().setInputFiles('scripts/fixtures/flyer1.jpg')
  const fix = page.locator('dialog.fix')
  await fix.waitFor()
  const area = await fix.locator('.fix-box').boundingBox()
  await page.mouse.move(area.x + area.width * 0.06, area.y + area.height * 0.06)
  await page.mouse.down()
  await page.mouse.move(area.x + area.width * 0.2, area.y + area.height * 0.15, { steps: 5 })
  await page.mouse.up()
  const before = await page.locator('.photos img').first().getAttribute('src')
  await fix.getByRole('button', { name: '반듯하게 펴기' }).click()
  await fix.waitFor({ state: 'detached' })
  assert.notEqual(await page.locator('.photos img').first().getAttribute('src'), before, '편 사진으로 바뀜')
  await page.fill('#n-shop', name)
  await page.fill('#n-title', '새해 할인')
  await page.fill('#n-to', soon)
  await button('보내기').click()
  await page.getByText('가게의 허락을 받았는지').waitFor()
  await page.locator('.check input').check()
  await button('보내기').click()
  await page.getByText('전단지를 보냈어요').waitFor({ timeout: 60000 })
  await page.reload()
  await page.getByRole('heading', { name: '동네 가게 전단지' }).waitFor()
  assert.equal(await page.getByText(name).count(), 0, '확인 전에는 보이지 않음')
  const desk = MOCK ? null : boss
  if (desk) {
    await desk.goto(`${base}/office/news`)
    await desk.getByRole('link', { name: '입주민 화면 보기' }).click()
    await desk.getByText('어떤 불편을').waitFor()
    await desk.getByRole('link', { name: '관리사무소로' }).click()
    await desk.getByText('오늘 먼저 볼 민원').waitFor()
    ok('관리사무소에서 입주민 화면으로 갔다가 돌아오기, 입주민에게는 그 버튼이 없음')
    await desk.goto(`${base}/office/news`)
    const row = desk.locator('.cards article', { hasText: name })
    await row.getByText('확인 전').waitFor()
    await row.getByRole('button', { name: '보이기' }).click()
    await desk.getByText('입주민 화면에 보이게 했어요').waitFor()
    await page.goto(`${base}/mart`)
    await page.locator('.flyer', { hasText: name }).click()
    await page.locator('.fv-map i').waitFor()
    ok('종이 전단지 펴서 보내기, 관리사무소가 보이기를 눌러야 나옴, 확대와 안내 사각형')
    await desk.getByRole('button', { name: '소식 올리기' }).click()
    await desk.locator('.pick label', { hasText: '반상회' }).click()
    await desk.fill('#n-title', `${name} 반상회`)
    await desk.fill('#n-date', soon)
    await desk.fill('#n-place', '관리동 회의실')
    await desk.fill('#n-body', '이야기할 내용\n<b>1. 조명</b>')
    await desk.locator('.check input').check()
    await desk.getByRole('button', { name: '올리기', exact: true }).click()
    await desk.getByText('소식을 올렸어요').waitFor()
    await page.goto(`${base}/r/${place}`)
    await page.locator('.strip', { hasText: `${name} 반상회` }).click()
    await page.getByText('<b>1. 조명</b>').waitFor()
    await page.getByText('오후 7시').waitFor()
    const meet = desk.locator('.cards article', { hasText: `${name} 반상회` })
    await meet.getByRole('button', { name: '고치기' }).click()
    await desk.fill('#n-time', '20:30')
    await desk.getByRole('button', { name: '저장', exact: true }).click()
    await desk.getByText('소식을 고쳤어요').waitFor()
    await page.reload()
    await page.getByText('오후 8시 30분').waitFor()
    ok('소식 올리기와 고치기, 중요한 소식은 첫 화면에 한 줄로')
    for (const who of [`${name} 반상회`, name]) {
      await desk.locator('.cards article', { hasText: who }).first().getByRole('button', { name: '지우기' }).click()
      await desk.locator('dialog[open]').getByRole('button', { name: '지우기' }).click()
      await desk.getByText('소식을 지웠어요').waitFor()
      await desk.locator('.cards article', { hasText: who }).waitFor({ state: 'detached' })
    }
    await page.goto(`${base}/news`)
    await page.getByRole('heading', { name: '아파트 소식' }).waitFor()
    await page.waitForLoadState('networkidle')
    assert.equal(await page.getByText(name).count(), 0)
    // 서버가 막아야 하는 것
    const api = page.request
    const base64 = readFileSync('scripts/fixtures/flyer2.jpg')
    const jpg = { name: 'a.jpg', mimeType: 'image/jpeg', buffer: base64 }
    const good = { location: place, clientKey: crypto.randomUUID(), shop: '점검', title: '점검', from: soon, to: soon, allowed: 'yes', photos: jpg }
    const send = (patch, path = 'send', headers) => api.post(`${base}/api/news/${path}`, { multipart: { ...good, clientKey: crypto.randomUUID(), ...patch }, headers })
    const staffHead = { 'x-kok-auth': process.env.CHECK_TOKEN }
    for (const [label, res, status] of [
      ['허락 없이', await send({ allowed: 'no' }), 400], ['거꾸로 된 기간', await send({ to: '2020-01-01' }), 400], ['없는 날짜', await send({ to: '2027-02-31' }), 400], ['없는 QR', await send({ location: 'no-such-qr' }), 404],
      ['사진 아님', await send({ photos: { ...jpg, buffer: Buffer.from('<script>') } }), 400], ['로그인 없이 저장', await send({ kind: '공지', body: 'x' }, 'save'), 401], ['로그인 없이 목록', await api.get(`${base}/api/news/office`), 401],
      ['위험한 주소', await send({ kind: '마트', link: 'javascript:alert(1)' }, 'save', staffHead), 400], ['로그인 없이 보이기', await api.post(`${base}/api/news/act`, { data: { id: crypto.randomUUID(), action: 'show' } }), 401],
      ['없는 소식 지우기', await api.post(`${base}/api/news/act`, { data: { id: crypto.randomUUID(), action: 'remove' }, headers: staffHead }), 404],
    ]) assert.equal(res.status(), status, label)
    const open = await (await api.get(`${base}/api/news/list?token=${place}`)).json()
    assert.ok(open.news.every((n) => n.state === 'on' && !n.ended))
    ok('소식: 잘못된 입력 6가지와 로그인 없는 요청 거절, 확인 전 전단지는 목록에 없음')
  } else ok('종이 전단지 펴서 보내기, 확인 전에는 보이지 않음')
}
await boss.goto(`${base}/office/locations`)
await cardOf(spot).getByRole('button', { name: '사용 중지' }).click()
await cardOf(spot).getByRole('button', { name: '다시 사용' }).waitFor()
if (!MOCK) {
  await page.goto(base + target)
  await page.getByText('등록되지 않은 QR이에요').waitFor()
  ok('사용 중지한 QR로는 접수할 수 없음')
}
await boss.goto(`${base}/office/settings`)
await boss.fill('#due-안전', '0')
await boss.getByRole('button', { name: '설정 저장' }).click()
await boss.getByText('안전 목표 시간은 1부터').waitFor()
const hours = String(4 + (Date.now() % 5))
await boss.fill('#due-안전', hours)
await boss.selectOption('#c-keep', '180')
await boss.getByRole('button', { name: '설정 저장' }).click()
await boss.getByText('저장했어요').waitFor()
await boss.goto(`${base}/office/settings`)
await boss.locator('#due-안전').waitFor()
assert.equal(await boss.inputValue('#due-안전'), hours)
assert.equal(await boss.inputValue('#c-keep'), '180')
ok('목표 시간과 보관 기간 저장')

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
  for (const path of ['locations', 'settings']) assert.equal((await api.get(`${base}/api/setup/${path}`, { headers: { 'x-kok-auth': CHECK, 'x-kok-test-role': 'worker' } })).status(), 403, `담당자가 ${path}`)
  ok('권한: 로그인, 단지, 역할, 처리 순서를 서버가 막음')
  assert.equal((await own('delete', { token: x.token, key })).status(), 409, '완료된 민원 삭제')
  assert.equal((await api.post(`${base}/api/own/edit`, { multipart: { token: x.token, key, category: '기타', text: '몰래 수정' } })).status(), 409, '완료된 민원 수정')
  const twice = await Promise.all([act(x.token, 'reopen'), act(x.token, 'reopen')])
  assert.deepEqual(twice.map((r) => r.status()).sort(), [200, 409])
  ok('순서에 맞지 않거나 남의 민원을 건드리는 요청 거절, 동시에 두 번 눌러도 한 번만 처리')
  ok('조회 열쇠가 맞는 민원만, 동·호수와 이메일 없이 돌려줌')
}
{
  // 응답이 늦으면 스켈레톤이 보이고, 내용이 오면 사라진다
  const slow = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  if (process.env.MOCK) await mock(slow)
  let go
  const wait = new Promise((r) => (go = r))
  await slow.route('**/api/location*', async (r) => { await wait; await r.fallback() })
  await slow.goto(`${base}/r/demo`)
  await slow.locator('.sks .loc').waitFor()
  assert.equal(await slow.getByRole('button', { name: '시설' }).count(), 0)
  go()
  await slow.getByRole('button', { name: '시설' }).waitFor()
  assert.equal(await slow.locator('.sks').count(), 0)
  ok('불러오는 동안 스켈레톤이 보이고 내용이 오면 바뀜')
}
{
  // 옆으로 밀어 메뉴 넘기기
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const phone = await ctx.newPage()
  phone.on('pageerror', (e) => errors.push(e.message))
  if (process.env.MOCK) await mock(phone)
  const cdp = await ctx.newCDPSession(phone)
  const swipe = async (x1, x2, y1 = 640, y2 = y1) => {
    const at = (x, y) => [{ x, y }]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(x1, y1) })
    for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x1 + ((x2 - x1) * i) / 5, y1 + ((y2 - y1) * i) / 5) })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await phone.waitForTimeout(700)
  }
  const at = () => new URL(phone.url()).pathname
  await phone.goto(`${base}/r/demo`)
  await phone.getByRole('button', { name: '시설' }).waitFor()
  await swipe(300, 80, 200)
  assert.equal(at(), '/r/demo', '사진 위에서는 사진만 넘어감')
  await swipe(200, 180, 600, 400)
  assert.equal(at(), '/r/demo', '위아래로 움직이면 그대로')
  await phone.evaluate(() => scrollTo(0, 0))
  await swipe(100, 320)
  assert.equal(at(), '/r/demo', '첫 메뉴에서 앞으로 밀면 그대로')
  await swipe(300, 80)
  assert.equal(at(), '/news')
  await swipe(300, 80)
  assert.equal(at(), '/mart')
  await swipe(300, 80)
  assert.equal(at(), '/fee')
  await swipe(100, 320)
  assert.equal(at(), '/mart')
  await phone.goto(`${base}/r/demo/new?type=시설`)
  await phone.locator('#text').waitFor()
  await swipe(300, 80, 780)
  assert.equal(at(), '/r/demo/new', '접수를 쓰는 중에는 넘어가지 않음')
  await ctx.close()
  ok('옆으로 밀어 메뉴 넘기기: 사진, 위아래 움직임, 접수 쓰기에서는 그대로')
}
{
  // 8단계: 엑셀 올리기 → 세대 코드 → 입주민 관리비
  const desk = MOCK ? await (await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })).newPage() : boss
  const home = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ko-KR' })).newPage()
  for (const p of [desk, home]) p.on('pageerror', (e) => errors.push(e.message))
  if (MOCK) {
    await mock(desk)
    await signIn(desk)
  }
  await desk.addInitScript(() => (window.print = () => {}))
  const won = (n) => `${n.toLocaleString('ko-KR')}원`
  const total = (f) => amounts(0, f).reduce((a, b) => a + b, 0)
  const upload = async (month, options, count) => {
    await desk.goto(`${base}/office/fees`)
    await desk.getByRole('heading', { name: '올린 관리비' }).waitFor()
    await desk.locator('input[type=file]').setInputFiles({ name: `${month.replace('-', '년 ')}월 관리비.xlsx`, mimeType: 'application/octet-stream', buffer: await feeFile(options) })
    await desk.getByRole('heading', { name: '올리기 전에 확인하세요' }).waitFor()
    assert.equal(await desk.inputValue('#fee-month'), month, '파일 이름에서 읽은 달')
    if (options.broken) {
      await desk.getByText('항목을 더한 금액과 합계가 1,200원 달라요').waitFor()
      await desk.getByText('같은 세대가 두 번 있어요').waitFor()
    }
    await desk.getByRole('button', { name: `${count}세대에 보이기` }).click()
    await desk.getByText(`관리비를 ${count}세대에 보이게 했어요`).waitFor({ timeout: 60000 })
  }
  const now = new Date(Date.now() + 9 * 36e5)
  const month = (n) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - n, 1)).toISOString().slice(0, 7)
  await desk.goto(`${base}/office/fees`)
  await desk.getByRole('heading', { name: '올린 관리비' }).waitFor()
  const wait = desk.waitForEvent('download')
  await desk.getByRole('button', { name: '양식 파일 받기' }).click()
  const form = await wait
  assert.match(form.suggestedFilename(), /관리비.*\.xlsx$/)
  await desk.locator('input[type=file]').setInputFiles({ name: '양식.xlsx', mimeType: 'application/octet-stream', buffer: readFileSync(await form.path()) })
  await desk.getByText('문제없이 읽었어요').waitFor()
  await desk.goto(`${base}/office/fees`)
  await desk.getByRole('heading', { name: '올린 관리비' }).waitFor()
  await desk.locator('input[type=file]').setInputFiles({ name: '관리비.xls', mimeType: 'application/octet-stream', buffer: Buffer.from('x') })
  await desk.getByText('엑셀 파일(.xlsx)만').waitFor()
  await upload(month(13), { factor: 1.1 }, 6)
  await upload(month(2), { factor: 0.8 }, 6)
  await upload(month(1), { broken: true }, 6)
  ok('관리비: 양식 받기, 엑셀 읽기, 잘못된 세대는 빼고 올리기')

  await desk.getByRole('textbox', { name: '동' }).fill('102동')
  await desk.getByRole('textbox', { name: '호' }).fill('1104')
  await desk.getByRole('button', { name: '만들기', exact: true }).click()
  await desk.getByRole('button', { name: '새 코드 만들기' }).click()
  const slip = desk.locator('.slip')
  await slip.waitFor()
  const code = (await slip.locator('.code-lg').innerText()).trim()
  assert.match(code, /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/)
  const bare = code.replace('-', '')
  assert.equal(read(await slip.locator('.slip-qr').screenshot()), `https://resident-complaint-qr-tracker.pages.dev/fee#${bare}`, '안내문 QR')
  await desk.getByRole('button', { name: '닫기' }).click()
  await desk.getByRole('button', { name: /안내문 인쇄$/ }).click()
  await desk.locator('.print.slips .slip').first().waitFor({ state: 'attached' })
  const printed = await desk.locator('.print.slips .slip').count()
  assert.equal(await desk.locator('.print.slips .sheet').count(), Math.ceil(printed / 8))
  if (!MOCK) assert.ok((await desk.locator('.print.slips .code-lg').allTextContents()).includes(code), '아직 연결 안 한 세대에 들어 있음')
  await desk.evaluate(() => dispatchEvent(new Event('afterprint')))
  ok('관리비: 새 코드와 안내문 QR, A4에 8세대씩 인쇄')

  const resident = MOCK ? desk : home
  await resident.goto(`${base}/fee`)
  await resident.getByLabel('세대 코드').fill('2222-2222')
  await resident.getByRole('button', { name: '관리비 보기' }).click()
  await resident.getByText('맞는 코드가 아니에요').waitFor()
  await resident.getByLabel('세대 코드').fill(bare.toLowerCase())
  assert.equal(await resident.inputValue('#fee-code'), code)
  await resident.getByRole('button', { name: '관리비 보기' }).click()
  await resident.getByText('102동 1104호').waitFor({ timeout: 30000 })
  assert.equal(await resident.locator('.money').innerText(), won(total(1)))
  const bars = (await resident.locator('.fbar').allInnerTexts()).join(' ')
  for (const n of [total(1), total(0.8), total(1.1)]) assert.ok(bars.includes(won(n)), `비교 금액 ${n}: ${bars}`)
  if (!MOCK) {
    const mean = Math.round([0, 1, 2, 3, 4, 5].reduce((a, i) => a + amounts(i).reduce((x, y) => x + y, 0), 0) / 6)
    assert.ok(bars.includes(won(mean)), `같은 평형 평균 ${mean}: ${bars}`)
  }
  await resident.getByText(`지난달보다 ${won(total(1) - total(0.8))} 많아요`).waitFor()
  await resident.getByRole('button', { name: '작년 같은 달' }).click()
  await resident.getByText(`작년 같은 달보다 ${won(total(1.1) - total(1))} 적어요`).waitFor()
  await resident.reload()
  await resident.locator('.money').waitFor()
  await resident.getByRole('button', { name: '이 휴대폰에서 연결 끊기' }).click()
  await resident.getByLabel('세대 코드').waitFor()
  await resident.goto(`${base}/guide`)
  await resident.goto(`${base}/fee#${bare}`)
  await resident.locator('.money').waitFor({ timeout: 30000 })
  assert.ok(!resident.url().includes('#'), '코드가 주소창에 남지 않음')
  ok('관리비: 틀린 코드 거절, 금액과 세 가지 비교, 연결 끊기, QR로 바로 열기')
  if (!MOCK) {
    await desk.locator('.line-row').first().getByRole('button', { name: '내리기' }).click()
    await desk.locator('.line-row').first().getByRole('button', { name: '보이기' }).waitFor()
    await resident.reload()
    await resident.locator('.money').waitFor()
    assert.equal(await resident.locator('.money').innerText(), won(total(0.8)), '내린 달은 보이지 않음')
    await desk.getByRole('textbox', { name: '동' }).fill('102')
    await desk.getByRole('textbox', { name: '호' }).fill('1104호')
    await desk.getByRole('button', { name: '만들기', exact: true }).click()
    await desk.getByRole('button', { name: '새 코드 만들기' }).click()
    await desk.locator('.slip').waitFor()
    await resident.reload()
    await resident.getByText('연결이 끊어졌어요').waitFor()
    ok('관리비: 내린 달은 보이지 않고, 새 코드를 만들면 전에 연결한 휴대폰은 끊어짐')
    const api = page.request
    const head = (role) => ({ 'x-kok-auth': process.env.CHECK_TOKEN, 'x-kok-test-role': role })
    const good = { month: month(1), due: `${month(0)}-28`, items: ['일반관리비'], rows: [['1', '1', null, [100], 100]] }
    for (const [label, path, data, headers, status] of [
      ['로그인 없이 올리기', 'save', good, {}, 401], ['담당자가 올리기', 'save', good, head('worker'), 403], ['담당자가 코드 보기', 'codes', { all: true }, head('worker'), 403],
      ['합계가 다름', 'save', { ...good, rows: [['1', '1', null, [100], 200]] }, head('boss'), 400], ['두 번 있는 세대', 'save', { ...good, rows: [good.rows[0], good.rows[0]] }, head('boss'), 400],
      ['없는 달', 'save', { ...good, month: '2027-13' }, head('boss'), 400], ['소수 금액', 'save', { ...good, rows: [['1', '1', null, [1.5], 1.5]] }, head('boss'), 400], ['빈 파일', 'save', { ...good, rows: [] }, head('boss'), 400],
      ['없는 세대의 새 코드', 'recode', { dong: '999', ho: '999' }, head('boss'), 404], ['지어낸 열쇠', 'view', { key: 'A'.repeat(32) }, {}, 404], ['끊어진 코드', 'link', { code: bare }, {}, 404],
    ]) assert.equal((await api.post(`${base}/api/fee/${path}`, { data, headers })).status(), status, label)
    ok('관리비: 권한, 잘못된 금액, 지어낸 열쇠와 예전 코드를 서버가 거절')
  }
}
if (MOCK) {
  // 진짜 로그인과 같은 모양의 정보로 들어가서, 화면을 옮겨도 로그인이 남아 있는지 본다 (2027-01-01에 지워진 적이 있음)
  const own = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  await mock(own)
  const part = (v) => Buffer.from(JSON.stringify(v)).toString('base64url')
  const until = Math.floor(Date.now() / 1000) + 3600
  const session = { access_token: `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: 'u', exp: until })}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: until, user: { id: 'u' } }
  await own.goto(`${base}/guide`)
  await own.evaluate((v) => localStorage.setItem('kok.staff', v), JSON.stringify(session))
  const saved = () => own.evaluate(() => JSON.parse(localStorage.getItem('kok.staff') ?? 'null')?.refresh_token)
  await own.goto(`${base}/office`)
  await own.getByText('오늘 먼저 볼 민원').waitFor()
  for (const menu of ['민원', '위치 QR', '설정']) {
    await own.locator('.office > .tabs').getByRole('link', { name: menu, exact: true }).click()
    await own.getByRole('heading', { level: 1 }).first().waitFor()
  }
  await own.locator('#c-keep').waitFor()
  await own.getByRole('link', { name: '입주민 화면 보기' }).click()
  await own.getByRole('link', { name: '관리사무소로' }).click()
  await own.getByText('처리할 순서').waitFor()
  assert.equal(await saved(), 'r')
  ok('로그인한 채로 메뉴와 입주민 화면을 오가도 로그인이 남음')
  await own.evaluate(() => localStorage.removeItem('kok.staff'))
  await own.locator('.office > .tabs').getByRole('link', { name: '민원', exact: true }).click()
  await own.getByRole('heading', { name: '관리사무소 로그인' }).waitFor()
  ok('쓰는 중에 로그인이 풀리면 로그인 화면으로')
}
assert.deepEqual(errors, [])
await browser.close()
console.log('모두 통과')
