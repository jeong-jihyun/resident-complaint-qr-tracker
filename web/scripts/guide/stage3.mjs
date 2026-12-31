import { mkdirSync } from 'node:fs';
import { b, btn, go, p, sheet, shot } from './lib.mjs';
mkdirSync(process.argv[2] ?? 'guide', { recursive: true });
const link = (n) => p.getByRole('link', { name: n, exact: true });
const file = async (text) => {
  await go('/r/demo-lift'); await btn('시설').click(); await p.locator('#text').waitFor();
  await p.locator('input[type=file]').last().setInputFiles(['kids', 'garden'].map((n) => `public/photos/${n}.jpg`)); await p.getByText('2/10장').waitFor();
  await p.fill('#text', text); await btn('다음').click(); await p.locator('#unit').waitFor(); await p.check('.check input');
  await btn('접수하기').click(); await p.getByRole('heading', { name: '접수했어요' }).waitFor();
};
await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);

await file('7층 버튼이 잘 눌리지 않아요');
await shot('접수를 마친 화면에서 ‘조회 링크 복사’ ①을 누르세요', [[1, btn('조회 링크 복사')]]);
await btn('조회 링크 복사').click(); await p.getByText('복사했어요').waitFor();
await shot('‘복사했어요’로 바뀌면 ‘진행 상황 보기’ ②를 누르세요', [[2, link('진행 상황 보기')], ['보기', p.getByText('복사했어요')]]);
await link('진행 상황 보기').click(); await p.locator('.prog').waitFor();
await shot('지금 단계가 막대로, 접수 내용과 사진이 아래에 보여요', [['보기', p.locator('.prog')]]);
await sheet('3단계_테스트1_조회 링크', '테스트 1. 조회 링크로 진행 상황 보기');

await shot('이어서 맨 아래 ‘예시로 완료 처리해 보기’ ①을 누르세요', [[1, btn('예시로 완료 처리해 보기')]]);
await btn('예시로 완료 처리해 보기').click(); await p.locator('.timeline li').nth(3).waitFor();
await shot('막대가 끝까지 차고 처리 과정에 결과 사진이 붙어요', [['보기', p.locator('.timeline li').first()]]);
await p.fill('#memo', '다시 안 눌려요');
await shot('아래로 내려 칸 ②에 남은 문제를 적고 ‘다시 요청하기’ ③을 누르세요', [[3, btn('다시 요청하기')], [2, p.locator('#memo')]]);
await btn('다시 요청하기').click(); await p.locator('.timeline li').nth(4).waitFor();
await shot('‘재검토 요청’으로 바뀌고 앞의 기록도 그대로 남아요', [['보기', p.locator('.timeline li').first()]]);
await sheet('3단계_테스트2_다시 요청', '테스트 2. 완료 뒤 다시 요청하기');

await file('버튼이 안 눌려요'); await go('/my'); await p.locator('a.item').first().waitFor();
await shot('맨 아래 ‘내 민원’에서 방금 접수한 민원 ①을 누르세요', [[1, p.locator('a.item').first()]]);
await p.locator('a.item').first().click(); await link('수정하기').waitFor();
await shot('사진 아래 ‘수정하기’ ②를 누르세요. 바로 옆에 ‘삭제하기’도 있어요', [[2, link('수정하기')]]);
await link('수정하기').click(); await p.locator('#text').waitFor(); await p.fill('#text', '7층과 8층 버튼이 안 눌려요');
await shot('내용 ③을 고치고 맨 아래 ‘고친 내용 저장’ ④를 누르세요. 유형과 사진도 바꿀 수 있어요', [[4, btn('고친 내용 저장')], [3, p.locator('#text')]]);
await btn('고친 내용 저장').click(); await p.locator('.timeline li').nth(1).waitFor();
await shot('바뀐 내용이 보이고 처리 과정에 ‘내용 수정’이 남아요', [['보기', p.locator('.timeline li').first()]]);
await shot('이번에는 ‘삭제하기’ ⑤를 누르세요', [[5, btn('삭제하기')]]);
await btn('삭제하기').click();
await shot('한 번 더 물어요. 빨간 ‘삭제하기’ ⑥을 누르세요', [[6, p.locator('dialog[open] .danger')]]);
await p.locator('dialog[open] .danger').click(); await p.getByText('민원을 지웠어요').waitFor();
await shot('목록에서 사라지고 지웠다는 안내가 나와요', [['보기', p.getByText('민원을 지웠어요')]]);
await sheet('3단계_테스트3_수정과 삭제', '테스트 3. 내 민원 수정하고 삭제하기');
await b.close();
