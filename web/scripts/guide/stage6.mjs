import { mkdirSync } from 'node:fs';
import { signIn } from '../mock.mjs';
import { b, btn, go, p, sheet, shot } from './lib.mjs';
mkdirSync(process.argv[2] ?? 'guide', { recursive: true });
const PAPER = process.env.PAPER ?? 'scripts/fixtures/flyer2.jpg';
const link = (n) => p.getByRole('link', { name: n, exact: true });
const inside = async (path) => { await p.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')) }, path); };
await signIn(p);

await go('/mart'); await link('전단지 올리기').waitFor();
await shot('마트 화면 오른쪽 위 ‘전단지 올리기’ ①을 누르세요', [[1, link('전단지 올리기')]]);
await link('전단지 올리기').click(); await p.locator('.photos label').first().waitFor();
await shot('‘카메라’ ②로 종이 전단지를 찍으세요. 앨범에서 골라도 돼요', [[2, p.locator('.photos label').first()]]);
await p.locator('input[type=file]').last().setInputFiles(PAPER); const fix = p.locator('dialog.fix'); await fix.waitFor();
await shot('동그라미 4개를 종이 모서리에 끌어다 놓고 ‘반듯하게 펴기’ ③를 누르세요', [[3, fix.getByRole('button', { name: '반듯하게 펴기' })]]);
await fix.getByRole('button', { name: '반듯하게 펴기' }).click(); await fix.waitFor({ state: 'detached' });
await p.fill('#n-shop', '새벽상회'); await p.fill('#n-title', '과일 할인'); await p.fill('#n-to', new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10)); await p.locator('.check input').check();
await shot('가게 이름, 제목, 끝나는 날을 적고 허락 칸을 체크한 뒤 ‘보내기’ ④를 누르세요', [[4, btn('보내기')]]);
await btn('보내기').click(); await p.getByText('전단지를 보냈어요').waitFor();
await sheet('6단계_테스트1_전단지 찍어 보내기', '테스트 1. 입주민이 종이 전단지 찍어 보내기');

await inside('/office/news'); await p.getByText('확인을 기다려요').waitFor(); const row = p.locator('.cards article', { hasText: '새벽상회 과일 할인' });
await shot('‘확인 전’ 전단지에서 ‘보이기’ ①를 누르세요', [[1, row.getByRole('button', { name: '보이기' })]]);
await row.getByRole('button', { name: '보이기' }).click(); await p.getByText('입주민 화면에 보이게 했어요').waitFor();
await shot('이제 입주민의 마트 화면에 보여요', [['보기', p.getByRole('status').first()]]);
await sheet('6단계_테스트2_보이기', '테스트 2. 관리사무소가 확인하고 보이기');

await inside('/mart'); const card = p.locator('.flyer', { hasText: '과일 할인' }); await card.waitFor(); await card.scrollIntoViewIfNeeded();
await shot('올라온 전단지 ①을 누르세요', [[1, card]]);
await card.click(); await p.locator('.fv-map i').waitFor();
await shot('처음부터 크게 보이고, 작은 그림의 사각형이 지금 보는 곳이에요', [['보기', p.locator('.fv-map')]]);
await sheet('6단계_테스트3_확대', '테스트 3. 전단지 크게 보기');

await inside('/office/news'); await btn('소식 올리기').click(); await p.locator('.pick label', { hasText: '반상회' }).click();
await p.fill('#n-title', '1월 반상회'); await p.fill('#n-date', new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10)); await p.fill('#n-place', '관리동 2층 회의실'); await p.fill('#n-body', '지하주차장 조명 교체를 이야기해요.');
await shot('‘소식 올리기’를 누르고 종류에서 ‘반상회’ ①를 고른 뒤 아래를 채우세요', [[1, p.locator('.pick label', { hasText: '반상회' })]]);
await p.locator('.check input').check();
await shot('‘중요한 소식이에요’ ②를 체크하고 ‘올리기’ ③를 누르세요', [[2, p.locator('.check')], [3, btn('올리기')]]);
await btn('올리기').click(); await p.getByText('소식을 올렸어요').waitFor();
await inside('/r/demo'); await p.locator('.strip').waitFor();
await shot('QR을 찍은 첫 화면에 한 줄로 보여요', [['보기', p.locator('.strip')]]);
await sheet('6단계_테스트4_소식', '테스트 4. 반상회 소식 올리기');
await b.close();
