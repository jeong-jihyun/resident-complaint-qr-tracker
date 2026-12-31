# PRJ-0447 임시 배포 안내 — Cloudflare Pages

## 배포 대상
- 프로젝트: 콕접수 (resident-complaint-qr-tracker)
- 배포 형태: 정적 HTML 데모
- 배포 플랫폼: Cloudflare Pages
- 권장 용도: 단기 시연·검토용
- 배포 진입 파일: `public/index.html`
- 빌드 명령: 없음
- 빌드 출력 디렉터리: `public`

## Cloudflare Pages 연결 배포
1. Cloudflare 대시보드에 로그인합니다.
2. Workers & Pages → Create application → Pages → Connect to Git을 선택합니다.
3. GitHub 저장소 `jeong-jihyun/resident-complaint-qr-tracker`를 연결합니다.
4. Production branch를 `main`으로 설정합니다.
5. Framework preset은 `None`을 선택합니다.
6. Build command는 비워 둡니다.
7. Build output directory에는 `public`을 입력합니다.
8. Save and Deploy를 실행합니다.
9. 생성된 `*.pages.dev` 주소에서 모바일 화면과 주요 조작을 확인합니다.

## 임시 배포 전 확인
- [ ] 프로젝트가 공개 저장소인 점을 확인하고 민감정보·실제 주민정보가 없는지 점검
- [ ] 실제 인증, DB 저장, QR 검증, 파일 업로드, 알림이 연결되지 않은 데모임을 사용자에게 안내
- [ ] 모바일 Safari/Chrome에서 화면과 버튼 동작 확인
- [ ] 외부 이미지 호스트 연결이 차단된 환경에서 대체 표시 확인

## 운영상 한계
이 배포는 정적 데모입니다. 브라우저 내 데모 데이터는 새로고침 시 초기화되고 기기 간 공유되지 않습니다. 실제 민원 접수 시스템으로 사용하거나 개인정보·민감정보를 입력하지 마세요. 실제 로그인과 영구 데이터 저장을 추가하는 경우 백엔드·DB·인증·권한 설계를 별도로 구현하고 재검토해야 합니다.

## 임시 서비스 종료
시연이 끝나면 Cloudflare Pages 프로젝트를 비활성화하거나 삭제합니다. DNS를 연결한 경우 DNS 레코드도 함께 확인합니다.
