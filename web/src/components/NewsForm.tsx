import { useState } from 'react'
import { Icon } from './Icon'
import { PhotoPicker, type Photo } from './PhotoPicker'
import type { ApiError } from '../lib/api'
import { KINDS, sendNews, today, type Draft, type Kind, type News } from '../lib/news'

const HINT: Record<Kind, string> = { 공지: '예: 103동 엘리베이터 점검', 반상회: '예: 1월 반상회', 행사: '예: 어린이 놀이 한마당', 마트: '예: 주말 특가' }
/** 소식 올리기. 입주민은 같은 화면에서 전단지만 보낸다 */
export function NewsForm({ first, resident = false, back, onClose, onSaved }: { first?: News; resident?: boolean; back: string; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<Draft>({ id: first?.id, clientKey: crypto.randomUUID(), kind: first?.kind ?? (resident ? '마트' : '공지'), title: first?.title ?? '', body: first?.body ?? '', date: first?.at?.slice(0, 10) ?? '', time: first?.at?.slice(11, 16) ?? '19:00', place: first?.place ?? '', shop: first?.shop ?? '', from: first?.from ?? today(), to: first?.to ?? '', link: first?.link ?? '', by: first?.link ? '링크' : '사진', top: first?.top ?? false, allowed: !!first })
  const [photos, setPhotos] = useState<Photo[]>(first?.photos ?? [])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<Draft>) => { setD({ ...d, ...patch }); setError('') }
  const mart = d.kind === '마트'
  const linked = mart && d.by === '링크'
  const meet = d.kind === '반상회' || d.kind === '행사'
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (mart && !d.shop.trim()) return setError('가게 이름을 적어 주세요')
    if (!d.title.trim()) return setError('제목을 적어 주세요')
    if (meet && (!d.date || !d.place.trim())) return setError('날짜와 장소를 적어 주세요')
    if (linked && !/^https:\/\/[^\s]+\.[^\s]+/.test(d.link.trim())) return setError('https로 시작하는 전단지 주소를 적어 주세요')
    if (mart && !linked && (!d.from || !d.to || d.to < d.from)) return setError('할인 기간을 확인해 주세요')
    if (mart && !linked && !photos.length) return setError('전단지 사진을 올려 주세요')
    if (mart && !linked && !d.allowed) return setError('가게의 허락을 받았는지 확인해 주세요')
    if (!mart && !d.body.trim()) return setError('내용을 적어 주세요')
    setBusy(true)
    try {
      await sendNews(d, photos, resident)
      photos.forEach((p) => p.blob && URL.revokeObjectURL(p.url))
      onSaved()
    } catch (x) {
      setError((x as ApiError).message)
      setBusy(false)
    }
  }
  const text = (id: keyof Draft, label: string, more: React.ComponentProps<'input'> = {}) => (
    <div><label className="label" htmlFor={`n-${id}`}>{label}</label><input id={`n-${id}`} type="text" value={String(d[id])} autoComplete="off" onChange={(e) => set({ [id]: e.target.value })} {...more} /></div>
  )
  const photo = (
    <div className="card"><PhotoPicker plain flyer={mart} photos={photos} onChange={(p) => { setPhotos(p); setError('') }} title={mart ? '전단지 사진' : '사진'} note={mart ? '비스듬히 찍혀도 네 모서리를 맞추면 반듯하게 펴져요.' : '얼굴이나 차량 번호가 보이지 않게 해 주세요.'} /></div>
  )
  return (
    <form className="stack narrow" onSubmit={submit} noValidate>
      <button type="button" className="btn line small fit" disabled={busy} onClick={onClose}><Icon name="back" />{back}</button>
      <h1>{resident ? '전단지 올리기' : first ? '소식 고치기' : '소식 올리기'}</h1>
      {resident && <p className="sub">동네 가게에서 받은 종이 전단지를 찍어 이웃에게 알려 주세요. 관리사무소가 확인한 뒤 마트 소식에 보입니다.</p>}
      {!resident && <div className="card">
        <span className="label" id="kind">종류</span>
        <fieldset className="pick four" aria-labelledby="kind">{KINDS.map((k) => <label key={k}><input type="radio" name="kind" checked={d.kind === k} onChange={() => set({ kind: k })} />{k}</label>)}</fieldset>
      </div>}
      {mart && !resident && (
        <div className="card">
          <span className="label" id="how">보여 주는 방법</span>
          <fieldset className="pick two-way" aria-labelledby="how">{([['사진', '전단지 사진'], ['링크', '공식 페이지 연결']] as const).map(([k, t]) => <label key={k}><input type="radio" name="how" checked={d.by === k} onChange={() => set({ by: k })} />{t}</label>)}</fieldset>
          <p className="sub sm after">{linked ? '이마트처럼 자기 페이지에 전단지를 올리는 곳에 써요. 이미지를 복사하지 않고 그 페이지를 엽니다.' : '가게에서 받은 전단지를 찍거나 파일로 올려요.'}</p>
        </div>
      )}
      {mart && !linked && photo}
      <div className="card stack">
        {mart && text('shop', '가게 이름', { maxLength: 20, placeholder: '예: 햇살마트' })}
        {text('title', '제목', { maxLength: 40, placeholder: HINT[d.kind] })}
        {meet && <div className="pair">{text('date', '날짜', { type: 'date' })}{text('time', '시간', { type: 'time' })}</div>}
        {meet && text('place', '장소', { maxLength: 30, placeholder: '예: 관리동 2층 회의실' })}
        {linked && text('link', '전단지 주소', { type: 'url', maxLength: 300, placeholder: 'https://' })}
        {mart && !linked && <div className="pair">{text('from', '시작하는 날', { type: 'date' })}{text('to', '끝나는 날', { type: 'date' })}</div>}
        {!linked && <div>
          <label className="label" htmlFor="n-body">{mart ? '가게 안내' : '내용'} {mart && <small>선택</small>}</label>
          <textarea id="n-body" className={mart ? 'short' : ''} maxLength={1000} value={d.body} placeholder={mart ? '예: 정문 건너편, 오전 9시부터 밤 10시까지' : ''} onChange={(e) => set({ body: e.target.value })} />
        </div>}
      </div>
      {!linked && <>
      {!mart && photo}
      <div className="card">
        {mart ? <label className="check"><input type="checkbox" checked={d.allowed} onChange={(e) => set({ allowed: e.target.checked })} /><span><b>가게에서 올려도 된다고 했어요</b><br /><span className="sub sm">입주민 화면에는 ‘광고’라고 표시됩니다.</span></span></label>
          : <label className="check"><input type="checkbox" checked={d.top} onChange={(e) => set({ top: e.target.checked })} /><span><b>중요한 소식이에요</b><br /><span className="sub sm">QR을 찍은 첫 화면에도 한 줄로 보입니다.</span></span></label>}
      </div>
      </>}
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn full" disabled={busy} aria-live="polite">{busy ? '보내는 중…' : first ? '저장' : resident ? '보내기' : '올리기'}</button>
    </form>
  )
}
