// 폰·폴더블·PC 크기로 모든 화면을 열어 가로 넘침과 오류를 찾고 사진을 남긴다.
// 쓰는 법: npm run check:layout -- http://localhost:8788   (CHROME=크롬 경로)
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { mock, signIn } from './mock.mjs'

const base = process.argv[2] ?? 'http://localhost:8788'
const sizes = [[320, 640], [390, 844], [884, 1000], [1024, 768], [1440, 900]]
const paths = ['/', '/r/demo/new?type=시설', '/r/no-such-qr', '/my', '/s/none', '/guide', '/news', '/mart', '/mart/send', '/office', '/office/reports', ...(process.env.MOCK ? ['/office/reports/o261229-004', '/news/n2', '/mart/n5'] : []), '/office/news', '/office/locations', '/office/staff', '/office/settings', '/no-such-page']
mkdirSync('shots', { recursive: true })
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' })
let bad = 0
for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('pageerror', (e) => (bad++, console.log('오류', width, e.message)))
  if (process.env.MOCK) await mock(page)
  await page.goto(base + '/office')
  await page.getByRole('heading', { name: '관리사무소 로그인' }).waitFor()
  await page.screenshot({ path: `shots/${width}_login.png` })
  if (process.env.MOCK) await signIn(page)
  else if (process.env.CHECK_TOKEN) await signIn(page, 'boss', process.env.CHECK_TOKEN)
  for (const path of paths) {
    await page.goto(base + path, { waitUntil: 'networkidle' })
    const r = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      cut: [...document.querySelectorAll('#root *')].filter((e) => !e.closest('.slides,.fv-pane,svg') && e.getBoundingClientRect().right > innerWidth + 1).length,
      broken: [...document.images].filter((i) => i.complete && !i.naturalWidth).length,
      small: [...document.querySelectorAll('button,a')].filter((e) => { const b = e.getBoundingClientRect(); return b.height && b.height < 44 && !e.closest('.top') }).length,
    }))
    if (r.over > 0 || r.cut || r.broken || r.small) (bad++, console.log('확인 필요', width, path, r))
    await page.screenshot({ path: `shots/${width}${path.replace(/[^\w가-힣]+/g, '_')}.png` })
  }
  await page.close()
}
await browser.close()
console.log(bad ? `문제 ${bad}건` : `이상 없음 (${sizes.length}크기 × ${paths.length}화면)`)
process.exit(bad ? 1 : 0)
