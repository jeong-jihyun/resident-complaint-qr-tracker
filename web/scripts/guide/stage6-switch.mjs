// 6단계 추가: 관리사무소와 입주민 화면 오가기
import { signIn } from '../mock.mjs';
import { b, go, p, sheet, shot } from './lib.mjs';
const link = (n) => p.getByRole('link', { name: n, exact: true });
await go('/r/demo');
await shot('QR을 찍은 입주민에게는 관리사무소 버튼이 보이지 않아요', [['보기', p.locator('.top')]]);
await signIn(p); await go('/office');
await shot('관리사무소 화면 위쪽에 이름표가 있어요. 오른쪽 위 ‘입주민 화면 보기’ ①을 누르세요', [[1, link('입주민 화면 보기')]]);
await link('입주민 화면 보기').click(); await p.getByText('어떤 불편을').waitFor(); await p.evaluate(() => scrollTo(0, 0));
await shot('입주민 화면이 열려요. ‘관리사무소로’ ②를 누르면 돌아가요', [[2, link('관리사무소로')]]);
await link('관리사무소로').click(); await p.getByText('오늘 먼저 볼 민원').waitFor(); await p.evaluate(() => scrollTo(0, 0));
await shot('다시 관리사무소예요. 메뉴 이름도 ‘소식 관리’로 바꿨어요', [['보기', p.locator('.office > .tabs a').nth(2)]]);
await sheet('6단계_테스트5_화면 오가기', '테스트 5. 관리사무소와 입주민 화면 오가기');
for (const u of ['/office', '/r/demo']) { await p.setViewportSize({ width: 1440, height: 800 }); await go(u); await p.screenshot({ path: `/tmp/wide${u.replaceAll('/', '_')}.png` }); }
await p.setViewportSize({ width: 360, height: 740 }); await go('/office'); await p.screenshot({ path: '/tmp/n360.png' });
await b.close();
