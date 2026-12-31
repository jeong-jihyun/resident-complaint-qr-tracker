import { mkdirSync } from 'node:fs';
import { b, btn, go, p, sheet, shot } from './lib.mjs';
mkdirSync(process.argv[2] ?? 'guide', { recursive: true });
const photos = ['kids', 'walk', 'garden'].map((n) => `public/photos/${n}.jpg`);

await go('/r/demo-lift');
await shot('엘리베이터 QR을 열면 위치가 저절로 나와요', [['보기', p.locator('.loc')]]);
await go('/r/no-such-qr');
await shot('없는 QR은 이렇게 안내해요', [['보기', p.getByRole('alert')]]);
await sheet('2단계_테스트1_QR 위치', '테스트 1. QR마다 다른 위치');

await go('/r/demo-lift');
await shot('‘시설’ ①을 누르세요', [[1, btn('시설')]]);
await btn('시설').click(); await p.locator('#text').waitFor();
await shot('‘카메라’ ②로 한 장 찍고, ‘앨범에서’ ③으로 여러 장 고르세요', [[2, p.locator('.photos label').nth(0)], [3, p.locator('.photos label').nth(1)]]);
await p.locator('input[type=file]').last().setInputFiles(photos); await p.getByText('3/10장').waitFor();
await p.fill('#text', '7층 버튼이 잘 눌리지 않아요'); await p.locator('h1').click();
await shot('내용 ④를 적고 맨 아래 ‘다음’ ⑤를 누르세요', [[4, p.locator('#text')], [5, btn('다음')]]);
await btn('다음').click(); await p.locator('#unit').waitFor(); await p.check('.check input');
await shot('아래로 내려 ‘안내를 확인했어요’ ⑥을 체크하고 ‘접수하기’ ⑦을 누르세요', [[6, p.locator('.check input')], [7, btn('접수하기')]]);
await btn('접수하기').click(); await p.getByRole('heading', { name: '접수했어요' }).waitFor();
await shot('접수번호가 나와요. ‘내 민원 보기’ ⑧을 누르세요', [['보기', p.locator('.kv')], [8, p.getByRole('link', { name: '내 민원 보기' })]]);
await p.getByRole('link', { name: '내 민원 보기' }).click(); await p.locator('.item img').waitFor();
await shot('방금 접수한 민원이 사진과 함께 보여요', [['보기', p.locator('a.item').first()]]);
await sheet('2단계_테스트2_접수하기', '테스트 2. 접수하고 내 민원 보기');
await b.close();
