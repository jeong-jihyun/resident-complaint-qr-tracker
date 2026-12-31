import { mkdirSync } from 'node:fs';
import { signIn } from '../mock.mjs';
import { b, btn, go, p, sheet, shot } from './lib.mjs';
mkdirSync(process.argv[2] ?? 'guide', { recursive: true });
const dlg = p.locator('dialog[open]');
const dbtn = (n) => dlg.getByRole('button', { name: n, exact: true });
await signIn(p);

await go('/office/locations'); await p.locator('.cards article').first().waitFor();
await shot('오른쪽 위 ‘위치 추가’ ①을 누르세요', [[1, btn('위치 추가')]]);
await btn('위치 추가').click(); await p.fill('#p-building', '101동'); await p.fill('#p-name', '1층 공동현관');
await shot('동 ②와 위치 이름 ③을 적고 ‘QR 만들기’ ④를 누르세요', [[2, p.locator('#p-building')], [3, p.locator('#p-name')], [4, dbtn('QR 만들기')]]);
await dbtn('QR 만들기').click(); const card = p.locator('.cards article', { hasText: '1층 공동현관' }); await card.waitFor();
await shot('목록에 생긴 위치에서 ‘안내판 보기’ ⑤를 누르세요', [[5, card.getByRole('button', { name: '안내판 보기' })]]);
await card.getByRole('button', { name: '안내판 보기' }).click(); await dlg.locator('.sticker').waitFor();
await shot('진짜 QR이 나와요. ‘그림으로 저장’ ⑥이나 ‘A4 인쇄’로 뽑을 수 있어요', [['보기', dlg.locator('.sticker')], [6, dbtn('그림으로 저장')]]);
await sheet('5단계_테스트1_QR 만들기', '테스트 1. 위치 QR 만들기');

await shot('이어서 ‘입주민 화면 열어 보기’ ①을 누르세요', [[1, dlg.getByRole('link', { name: '입주민 화면 열어 보기' })]]);
const href = await dlg.getByRole('link', { name: '입주민 화면 열어 보기' }).getAttribute('href');
await go(href); await p.locator('.loc').waitFor();
await shot('방금 만든 위치로 접수 화면이 열려요. 다른 휴대폰으로 QR을 찍어도 같아요', [['보기', p.locator('.loc')]]);
await sheet('5단계_테스트2_QR로 접수', '테스트 2. 만든 QR로 접수 화면 열기');

await go('/office/locations'); const first = p.locator('.cards article').first(); await first.waitFor();
await shot('위치 카드의 ‘사용 중지’ ①을 누르세요', [[1, first.getByRole('button', { name: '사용 중지' })]]);
await first.getByRole('button', { name: '사용 중지' }).click(); await first.getByRole('button', { name: '다시 사용' }).waitFor();
await shot('흐려지고 ‘사용 중지’로 바뀌어요. 이 QR을 찍으면 접수할 수 없어요', [['보기', first]]);
await sheet('5단계_테스트3_사용 중지', '테스트 3. QR 사용 중지하기');

await go('/office/settings'); await p.locator('#due-시설').waitFor(); await p.fill('#due-시설', '24');
await shot('‘시설’ 목표 시간 ①을 24로 바꾸세요', [[1, p.locator('#due-시설')]]);
await shot('아래로 내려 ‘설정 저장’ ②를 누르세요. 단지 이름과 보관 기간도 여기서 바꿔요', [[2, btn('설정 저장')]]);
await btn('설정 저장').click(); await btn('저장했어요').waitFor();
await shot('버튼이 ‘저장했어요’로 바뀌어요', [['보기', btn('저장했어요')]]);
await sheet('5단계_테스트4_설정', '테스트 4. 목표 시간과 단지 설정');
await b.close();
