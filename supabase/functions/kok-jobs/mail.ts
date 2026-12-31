// 메일 문구. 민원 글, 동·호수, 직원 이름은 넣지 않는다. 자세한 내용은 조회 링크에서만 보인다
export interface Mail { id: number; kind: string; tries: number; email: string; no: string; token: string; place: string; complex: string }
export const SITE = 'https://resident-complaint-qr-tracker.pages.dev'
const TEXT: Record<string, [string, string, string]> = {
  접수됨: ['민원을 접수했어요', '관리사무소에서 내용을 확인할 예정입니다. 아래 버튼으로 언제든 진행 상황을 볼 수 있어요.', '진행 상황 보기'],
  보류: ['처리가 잠시 미뤄졌어요', '관리사무소가 이유를 남겼어요. 아래 버튼을 눌러 확인해 주세요.', '이유 보기'],
  완료: ['민원 처리를 마쳤어요', '처리 결과를 확인해 주세요. 해결되지 않았다면 7일 안에 다시 요청할 수 있어요.', '처리 결과 보기'],
  반려: ['접수한 민원을 처리하지 못했어요', '관리사무소가 이유를 남겼어요. 아래 버튼을 눌러 확인해 주세요.', '이유 보기'],
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export function compose(m: Mail) {
  const [title, body, button] = TEXT[m.kind]
  const link = `${SITE}/s/${m.token}`
  const why = '민원을 접수할 때 이 주소를 적으셔서 보낸 메일입니다. 적은 적이 없다면 지우셔도 됩니다. 이 메일에는 답장할 수 없어요.'
  const row = (k: string, v: string) => `<tr><td style="padding:6px 16px 6px 0;color:#5f5f5f;white-space:nowrap">${k}</td><td style="padding:6px 0;font-weight:600">${esc(v)}</td></tr>`
  return {
    subject: `[콕접수] ${title} (${m.no})`,
    text: `${title}\n\n단지: ${m.complex}\n위치: ${m.place}\n접수번호: ${m.no}\n\n${body}\n\n${button}: ${link}\n\n이 링크를 가진 사람은 진행 상황을 볼 수 있으니 다른 사람에게 보내지 마세요.\n${why}`,
    html: `<!doctype html><html lang="ko"><body style="margin:0;background:#ffffff;color:#1f1f1f;font-family:Pretendard,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;font-size:16px;line-height:1.6;word-break:keep-all">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;text-align:left"><tr><td>
<p style="margin:0 0 20px;font-weight:800;font-size:18px;color:#C24E0E">콕접수</p>
<h1 style="margin:0 0 12px;font-size:24px;line-height:1.35">${title}</h1>
<p style="margin:0 0 20px">${body}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #D7D7D7;border-radius:14px"><tr><td style="padding:12px 18px"><table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px">${row('단지', m.complex)}${row('위치', m.place)}${row('접수번호', m.no)}</table></td></tr></table>
<p style="margin:24px 0"><a href="${link}" style="display:block;padding:15px 20px;border-radius:14px;background:#C24E0E;color:#ffffff;font-weight:700;text-align:center;text-decoration:none">${button}</a></p>
<p style="margin:0;font-size:13px;color:#5f5f5f">이 링크를 가진 사람은 진행 상황을 볼 수 있으니 다른 사람에게 보내지 마세요.<br>${why}</p>
</td></tr></table></td></tr></table></body></html>`,
  }
}
