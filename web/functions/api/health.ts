/** 서버(Cloudflare Pages Functions)가 켜져 있는지 확인하는 주소 */
export const onRequestGet: PagesFunction = () =>
  Response.json({ ok: true, stage: 1, time: new Date().toISOString() }, { headers: { 'Cache-Control': 'no-store' } })
