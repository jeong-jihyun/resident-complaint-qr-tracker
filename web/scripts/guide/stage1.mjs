import { mkdirSync } from 'node:fs';
import { b, btn, go, p, sheet, shot } from './lib.mjs';
mkdirSync(process.argv[2] ?? 'guide', { recursive: true });
const tab = (n) => p.getByRole('link', { name: n, exact: true });
const photos = ['kids', 'walk', 'garden'].map((n) => `public/photos/${n}.jpg`);

await go('/');
await shot('사진 오른쪽 아래 ①을 누르면 자동 넘김이 멈춰요', [[1, btn('자동 넘김 멈추기')]]);
await btn('자동 넘김 멈추기').click();
await p.locator('.slides').evaluate((e) => e.scrollTo({ left: e.clientWidth, behavior: 'instant' }));
await shot('사진을 왼쪽으로 밀면 다음 사진이 나오고 숫자가 바뀌어요', [['보기', p.locator('.dots')]]);
await sheet('테스트1_첫 화면 사진', '테스트 1. 첫 화면 사진');

await go('/'); await btn('자동 넘김 멈추기').click();
await shot('‘안전’ ①을 누르세요', [[1, btn('안전')]]);
await btn('안전').click(); await p.locator('#text').waitFor();
await shot('119와 112 안내가 보여요', [['보기', p.locator('.note.red')]]);
await shot('비워 둔 채 맨 아래 ‘다음’ ②를 누르세요', [[2, btn('다음')]]);
await btn('다음').click(); await p.locator('#text-err').waitFor();
await shot('내용을 적으라는 안내가 나와요. 칸 ③에 한 줄 적으세요', [[3, p.locator('#text')], ['보기', p.locator('#text-err')]]);
await p.fill('#text', '기둥 옆 조명이 꺼져 어두워요');
await sheet('테스트2_접수 내용 적기', '테스트 2. 접수 내용 적기');

await shot('이어서 위쪽 ‘사진 추가’ ①을 누르고 여러 장을 고르세요', [[1, p.locator('.photos label')]]);
await p.setInputFiles('input[type=file]', photos); await p.getByText('3/10장').waitFor();
await shot('고른 사진과 장 수가 보여요. 사진 ②를 누르세요', [[2, btn('사진 1 크게 보기')], ['보기', p.getByText('3/10장')]]);
await btn('사진 1 크게 보기').click(); await p.locator('dialog img').waitFor();
await shot('크게 보여요. ‘닫기’ ③을 누르세요', [[3, btn('닫기')], ['보기', p.locator('dialog img')]]);
await btn('닫기').click();
await shot('사진 오른쪽 위 × ④를 누르면 지워져요', [[4, btn('사진 1 지우기')]]);
await btn('사진 1 지우기').click(); await p.getByText('2/10장').waitFor();
await sheet('테스트3_사진 넣기', '테스트 3. 사진 넣기');

await shot('이어서 맨 아래 ‘다음’ ①을 누르세요', [[1, btn('다음')]]);
await btn('다음').click(); await p.locator('.kv').waitFor();
await shot('적은 내용과 사진 장 수가 그대로 보여요', [['보기', p.locator('.kv')]]);
await p.fill('#email', 'abc'); await p.locator('h3').first().click(); await p.locator('#email-err').waitFor();
await shot('이메일 칸 ②에 abc를 넣고 빈 곳을 누르면 안내가 나와요', [[2, p.locator('#email')], ['보기', p.locator('#email-err')]]);
await p.fill('#email', '');
await shot('맨 아래 ‘접수하기’는 회색이고 눌리지 않아요. 저장은 2단계예요', [['보기', p.locator('.note').last()]]);
await sheet('테스트4_확인 화면', '테스트 4. 확인 화면');

await go('/guide');
await shot('맨 아래로 내려 ‘관리사무소 직원 화면’ ①을 누르세요', [[1, p.getByRole('link', { name: '관리사무소 직원 화면' })]]);
await p.getByRole('link', { name: '관리사무소 직원 화면' }).click(); await p.locator('.tiles').waitFor();
await shot('현황이 0건으로 보여요. 맨 아래 ‘설정’ ②를 누르세요', [[2, tab('설정').last()], ['보기', p.locator('.tiles')]]);
await tab('설정').last().click(); await p.locator('dd', { hasText: '정상' }).nth(1).waitFor();
await shot('화면과 서버가 모두 ‘정상’이에요', [['보기', p.locator('.kv')]]);
await sheet('테스트5_관리사무소 화면', '테스트 5. 관리사무소 화면');
await b.close();
