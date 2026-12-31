// 실제 주소를 눌러 저장까지 확인한다. 쓰는 법: node scripts/e2e.mjs https://stage-2....pages.dev  (화면만: MOCK=1)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { mock } from './mock.mjs'

const base = process.argv[2] ?? 'http://localhost:8788'
const MOCK = !!process.env.MOCK
const place = 'kok-autotest'
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ko-KR' })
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
await page.getByRole('link', { name: '내 민원 보기' }).click()
const card = page.locator('.item').first()
await card.waitFor()
assert.match(await card.innerText(), /접수됨[\s\S]*자동 점검[\s\S]*<b>굵게<\/b> "따옴표" 😀/)
assert.match(await card.innerText(), /10장/)
await page.waitForFunction(() => document.querySelector('.item img')?.naturalWidth > 0, null, { timeout: 30000 })
ok('내 민원에 글과 사진이 보임')
await page.goBack()
await page.goBack()
assert.ok(!page.url().includes('/new'), '뒤로 가도 보낸 양식이 다시 열리지 않음')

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
  ok('조회 열쇠가 맞는 민원만, 동·호수와 이메일 없이 돌려줌')
}
assert.deepEqual(errors, [])
await browser.close()
console.log('모두 통과')
