// 사람이 기다리지 않는 일: 메일 보내기, 보관 기간이 지난 개인정보 지우기. 밀린 일만 하므로 여러 번 불러도 결과가 같다
import nodemailer from 'npm:nodemailer@7'
import { Fail, db, json, serve } from '../_shared/staff.ts'
import { compose, type Mail } from './mail.ts'

const bucket = db.storage.from('kok-photos')
const DAY = 24 * 3600 * 1000
const must = <T>({ data, error }: { data: T; error: unknown }) => {
  if (error) throw error
  return data
}
async function files(paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) must(await bucket.remove(paths.slice(i, i + 100)))
}

async function mail() {
  const user = Deno.env.get('GMAIL_USER')
  const pass = Deno.env.get('GMAIL_APP_PASSWORD')
  if (!user || !pass) throw new Error('GMAIL 설정 없음')
  const list = must(await db.rpc('kok_mail_take', { p_limit: 10 })) as Mail[]
  if (!list.length) return { sent: 0, failed: 0 }
  const post = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass }, connectionTimeout: 10000, socketTimeout: 15000 })
  let sent = 0
  for (const m of list) {
    try {
      await post.sendMail({ from: { name: '콕접수', address: user }, to: { name: '', address: m.email }, ...compose(m), headers: { 'Auto-Submitted': 'auto-generated' } })
      must(await db.from('kok_mails').update({ state: 'sent', sent_at: new Date().toISOString() }).eq('id', m.id))
      sent++
    } catch (e) {
      // 받는 주소가 기록에 남지 않게 오류 번호만 적는다
      const code = (e as { responseCode?: number }).responseCode
      console.error('메일 실패', m.id, code ?? (e as { code?: string }).code ?? '')
      const final = m.tries >= 3 || (code !== undefined && code >= 550 && code <= 553)
      await db.from('kok_mails').update(final ? { state: 'fail' } : { next_at: new Date(Date.now() + m.tries * 10 * 60000).toISOString() }).eq('id', m.id)
    }
  }
  post.close()
  return { sent, failed: list.length - sent }
}

async function clean() {
  // 1. 끝난 민원의 동·호수, 이메일, 사진. 글과 처리 기록은 남긴다. 파일을 먼저 지워야 중간에 멈춰도 다음 날 이어서 지운다
  const old = must(await db.rpc('kok_expired', { p_limit: 500 })) as { id: string; complex_id: string; paths: string[] }[]
  await files(old.flatMap((r) => r.paths))
  const count = new Map<string, number>()
  for (const r of old) {
    must(await db.from('kok_photos').delete().eq('report_id', r.id))
    must(await db.from('kok_reports').update({ unit: null, email: null, erased_at: new Date().toISOString() }).eq('id', r.id))
    count.set(r.complex_id, (count.get(r.complex_id) ?? 0) + 1)
  }
  // 2. 점검 단지가 만든 하루 지난 기록
  const cut = new Date(Date.now() - DAY).toISOString()
  const all = must(await db.from('kok_complexes').select('id,is_test')) as { id: string; is_test: boolean }[]
  for (const c of all.filter((x) => x.is_test)) {
    const gone = must(await db.from('kok_reports').select('id,kok_photos(path)').eq('complex_id', c.id).lt('created_at', cut).limit(500)) as { id: string; kok_photos: { path: string }[] }[]
    await files(gone.flatMap((r) => r.kok_photos.map((p) => p.path)))
    for (let i = 0; i < gone.length; i += 50) must(await db.from('kok_reports').delete().in('id', gone.slice(i, i + 50).map((r) => r.id)))
    must(await db.from('kok_news').delete().eq('complex_id', c.id).lt('created_at', cut))
    must(await db.from('kok_fees').delete().eq('complex_id', c.id).lt('saved_at', cut))
    must(await db.from('kok_homes').delete().eq('complex_id', c.id).lt('created_at', cut))
    const spots = must(await db.from('kok_locations').select('id,kok_reports(id)').eq('complex_id', c.id).neq('qr_token', 'kok-autotest').lt('created_at', cut)) as { id: string; kok_reports: unknown[] }[]
    const empty = spots.filter((s) => !s.kok_reports.length).map((s) => s.id)
    if (empty.length) must(await db.from('kok_locations').delete().in('id', empty.slice(0, 50)))
  }
  // 3. 주인 없는 사진 파일과 한 달 지난 메일 기록
  const orphans = must(await db.rpc('kok_orphans', { p_limit: 1000 })) as string[]
  await files(orphans)
  must(await db.from('kok_mails').delete().neq('state', 'wait').lt('created_at', new Date(Date.now() - 30 * DAY).toISOString()))
  // 4. 2년이 지난 관리비. 작년 같은 달과 비교하려고 그때까지 둔다
  const two = new Date()
  two.setUTCFullYear(two.getUTCFullYear() - 2)
  must(await db.from('kok_fees').delete().lt('month', two.toISOString().slice(0, 7) + '-01'))
  const now = new Date().toISOString()
  for (const c of all) must(await db.from('kok_complexes').update({ cleaned_at: now, cleaned_count: count.get(c.id) ?? 0 }).eq('id', c.id))
  return { erased: old.length, orphans: orphans.length }
}

serve('kok-jobs', async (route) => {
  if (route === 'POST /mail') return json(await mail())
  if (route === 'POST /clean') {
    if (!must(await db.rpc('kok_allow', { p_who: 'job:clean', p_max: 12, p_minutes: 60 }))) throw new Fail(429, 'TOO_MANY', '조금 뒤 다시 시도해 주세요')
    return json(await clean())
  }
  throw new Fail(404, 'NOT_FOUND', '없는 주소예요')
})
