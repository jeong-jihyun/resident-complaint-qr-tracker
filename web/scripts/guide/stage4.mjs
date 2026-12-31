import { mkdirSync } from 'node:fs';
import { signIn } from '../mock.mjs';
import { b, btn, go, p, sheet, shot } from './lib.mjs';
mkdirSync(process.argv[2] ?? 'guide', { recursive: true });
const link = (n) => p.getByRole('link', { name: n, exact: true });
const pill = (n) => p.locator('.act .pill', { hasText: n });
const tab = (n) => p.locator('.tabs').getByRole('link', { name: n, exact: true });

await go('/guide');
await shot('이용 안내 맨 아래 ‘관리사무소 직원 로그인’ ①을 누르세요', [[1, link('관리사무소 직원 로그인')]]);
await link('관리사무소 직원 로그인').click(); await btn('Google로 로그인').waitFor();
await shot('‘Google로 로그인’ ②를 누르고 mujuk73@gmail.com을 고르세요', [[2, btn('Google로 로그인')]]);
await signIn(p); await go('/office'); await p.locator('.tiles').waitFor();
await shot('관리소장 현황 화면이 열려요. 숫자는 접수한 만큼 다릅니다', [['보기', p.locator('.tiles')]]);
await sheet('4단계_테스트1_로그인', '테스트 1. 관리사무소 로그인');

await shot('맨 아래 ‘민원’ ①을 누르세요', [[1, tab('민원')]]);
await tab('민원').click(); await p.locator('.list .item').first().waitFor();
await shot('‘미배정’ ②를 누르고, 아래 민원 ③을 누르세요', [[2, btn('미배정')], [3, p.locator('.list .item', { hasText: '소방 구역' })]]);
await p.locator('.list .item', { hasText: '소방 구역' }).click(); await p.locator('#assignee').waitFor(); await p.getByText('추천:').waitFor();
await shot('유형에 맞는 담당자가 추천돼요. ‘배정’ ④를 누르세요', [[4, btn('배정')], ['보기', p.locator('#assignee')]]);
await btn('배정').click(); await p.locator('.note[role=status]').waitFor(); await p.evaluate(() => scrollTo(0, 0));
await shot('배정했다는 안내와 함께 ‘배정됨’으로 바뀌어요', [['보기', p.locator('.note[role=status]')]]);
await sheet('4단계_테스트2_배정', '테스트 2. 담당자 배정하기');

await shot('이어서 아래로 내려 ‘상태 바꾸기’의 ‘처리 중’ ①을 누르세요', [[1, pill('처리 중')]]);
await pill('처리 중').click();
await shot('아래 버튼이 ‘처리 중으로 저장’ ②로 바뀌면 누르세요', [[2, btn('처리 중으로 저장')]]);
await btn('처리 중으로 저장').click(); await pill('완료').waitFor(); await pill('완료').click();
await p.fill('#notice', '차를 옮기고 안내문을 붙였어요');
await shot('다시 내려와 ‘완료’ ③을 고르고, 안내 ④를 적으세요', [[3, pill('완료')], [4, p.locator('#notice')]]);
await p.locator('.act input[type=file]').last().setInputFiles('public/photos/garden.jpg'); await p.getByText('1/10장').waitFor();
await shot('처리 사진을 넣고 ‘완료로 저장’ ⑤를 누르세요', [[5, btn('완료로 저장')]]);
await btn('완료로 저장').click(); await p.locator('.timeline li').nth(3).waitFor();
await shot('변경 기록에 누가, 언제, 무엇을 했는지 남아요', [['보기', p.locator('.timeline li').first()]]);
await sheet('4단계_테스트3_처리하고 완료', '테스트 3. 처리하고 완료하기');

await go('/office/staff'); await p.locator('.cards article').nth(1).waitFor();
await shot('맨 아래 ‘담당자’에서 김도윤의 ‘초대 링크’ ①을 누르세요', [[1, p.locator('.cards article').nth(1).getByRole('button', { name: '초대 링크' })]]);
await p.locator('.cards article').nth(1).getByRole('button', { name: '초대 링크' }).click(); await btn('초대 링크 복사').waitFor();
await shot('한 번만 쓰는 링크가 만들어져요. 다른 계정으로 열면 담당자로 들어갑니다', [['보기', btn('초대 링크 복사')]]);
await sheet('4단계_테스트4_담당자 초대', '테스트 4. 담당자 초대하기');
await b.close();
