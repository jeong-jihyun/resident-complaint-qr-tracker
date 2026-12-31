import { useRef, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Brand, Icon, type IconName } from '../components/Icon'
import { PhotoPicker, type Photo } from '../components/PhotoPicker'
import { Img } from '../components/Skeleton'
import { KINDS, dayText, ended, order, removeNews, saveNews, timeText, today, useNews, type Kind, type News } from '../proto/news'

const MENU: [string, IconName, string][] = [['/proto/home', 'home', '현황'], ['/proto/reports', 'list', '민원'], ['/proto', 'news', '소식'], ['/proto/qr', 'qr', '위치 QR'], ['/proto/staff', 'team', '담당자'], ['/proto/set', 'set', '설정']]
/** 시안용 관리사무소 틀. 로그인 없이 소식 메뉴만 눌러 볼 수 있다 */
export function ProtoOffice() {
  const links = MENU.map(([to, icon, label]) => <NavLink key={to} to={to} end><Icon name={icon} />{label}</NavLink>)
  return (
    <>
      <header className="top"><Link to="/r/demo" aria-label="콕접수 처음 화면"><Brand /></Link><span className="sub">리버뷰 아파트</span></header>
      <div className="office">
        <nav className="side" aria-label="메뉴">{links}<div className="who"><b>한지영</b><span className="sub sm">관리소장</span></div></nav>
        <main className="main stack"><Outlet /></main>
        <nav className="tabs six" aria-label="메뉴">{links}</nav>
      </div>
    </>
  )
}
export const ProtoOther = () => <div className="card stack"><p>시안에서는 ‘소식’만 눌러 볼 수 있어요. 나머지는 지금 화면과 같습니다.</p><Link className="btn full" to="/proto">소식 보기</Link></div>

export function OfficeNews() {
  const all = useNews()
  const [f, setF] = useState('전체')
  const [editing, setEditing] = useState<News | 'new' | null>(null)
  const [asking, setAsking] = useState<News>()
  const [notice, setNotice] = useState('')
  const ask = useRef<HTMLDialogElement>(null)
  if (editing) return <Editor first={editing === 'new' ? undefined : editing} onClose={(text) => { setEditing(null); setNotice(text ?? ''); scrollTo(0, 0) }} />
  const rows = all.filter((n) => f === '전체' || n.kind === f).sort((a, b) => +ended(a) - +ended(b) || order(a, b))
  return (
    <>
      <div className="row between wrap"><h1>소식</h1><button className="btn small" onClick={() => setEditing('new')}>소식 올리기</button></div>
      <p className="sub">관리소장과 담당자가 올릴 수 있어요. 올리면 입주민 화면에 바로 보입니다.</p>
      {notice && <div className="note" role="status"><Icon name="ok" />{notice}</div>}
      <div className="pills" role="group" aria-label="보기">{['전체', ...KINDS].map((k) => <button key={k} className="pill" aria-pressed={k === f} onClick={() => setF(k)}>{k}</button>)}</div>
      <div className="cards">
        {rows.map((n) => (
          <article className={`card news-row ${ended(n) ? 'off' : ''}`} key={n.id}>
            <div className={`news ${n.photos[0] ? 'pic' : ''}`}>
              <div>
                <div className="row wrap tags"><span className={`tag ${n.kind === '공지' ? 'work' : n.kind === '반상회' ? 'done' : n.kind === '행사' ? 'hold' : ''}`}>{n.kind}</span>{n.top && <span className="tag late">중요</span>}{ended(n) && <span className="tag">끝남</span>}</div>
                <h2>{n.shop ? `${n.shop} ${n.title}` : n.title}</h2>
                <p className="sub sm">{n.at ? timeText(n.at) : n.to ? `${dayText(n.from!)}부터 ${dayText(n.to)}까지` : `${dayText(n.posted)}에 올림`}{n.link && ' · 공식 페이지 연결'}</p>
              </div>
              {n.photos[0] && <div className="thumb"><Img src={n.photos[0]} alt="" /></div>}
            </div>
            <div className="row two-btn">
              <button className="btn line small" onClick={() => setEditing(n)}>고치기</button>
              <button className="btn line small" onClick={() => { setAsking(n); ask.current?.showModal() }}>지우기</button>
            </div>
          </article>
        ))}
      </div>
      {!rows.length && <div className="card empty">아직 올린 소식이 없어요.</div>}
      <dialog ref={ask} aria-labelledby="ask-news">
        <div className="stack">
          <h2 id="ask-news">이 소식을 지울까요?</h2>
          <p>{asking?.shop ? `${asking.shop} ${asking.title}` : asking?.title}</p>
          <button className="btn danger full" onClick={() => { removeNews(asking!.id); ask.current?.close(); setNotice('소식을 지웠어요.') }}>지우기</button>
          <button className="btn line full" onClick={() => ask.current?.close()}>그대로 두기</button>
        </div>
      </dialog>
    </>
  )
}

const HINT: Record<Kind, string> = { 공지: '예: 103동 엘리베이터 점검', 반상회: '예: 1월 반상회', 행사: '예: 어린이 놀이 한마당', 마트: '예: 주말 특가' }
function Editor({ first, onClose }: { first?: News; onClose: (notice?: string) => void }) {
  const [d, setD] = useState({ kind: first?.kind ?? ('공지' as Kind), title: first?.title ?? '', body: first?.body ?? '', date: first?.at?.slice(0, 10) ?? '', time: first?.at?.slice(11, 16) ?? '19:00', place: first?.place ?? '', shop: first?.shop ?? '', from: first?.from ?? today(), to: first?.to ?? '', link: first?.link ?? '', by: first?.link ? '링크' : '사진', top: first?.top ?? false, allowed: !!first })
  const [photos, setPhotos] = useState<Photo[]>((first?.photos ?? []).map((url) => ({ id: url, url })))
  const [error, setError] = useState('')
  const set = (patch: Partial<typeof d>) => { setD({ ...d, ...patch }); setError('') }
  const mart = d.kind === '마트'
  const linked = mart && d.by === '링크'
  const meet = d.kind === '반상회' || d.kind === '행사'
  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (mart && !d.shop.trim()) return setError('가게 이름을 적어 주세요')
    if (!d.title.trim()) return setError('제목을 적어 주세요')
    if (meet && (!d.date || !d.place.trim())) return setError('날짜와 장소를 적어 주세요')
    if (linked && !/^https:\/\/[^\s]+\.[^\s]+/.test(d.link.trim())) return setError('https로 시작하는 전단지 주소를 적어 주세요')
    if (mart && !linked && (!d.from || !d.to || d.to < d.from)) return setError('할인 기간을 확인해 주세요')
    if (mart && !linked && !photos.length) return setError('전단지 사진을 올려 주세요')
    if (mart && !linked && !d.allowed) return setError('가게의 허락을 받았는지 확인해 주세요')
    if (!mart && !d.body.trim()) return setError('내용을 적어 주세요')
    saveNews({ id: first?.id, kind: d.kind, title: d.title.trim(), body: d.body.trim(), photos: linked ? [] : photos.map((p) => p.url), link: linked ? d.link.trim() : undefined, top: !mart && d.top, at: meet ? `${d.date}T${d.time}` : undefined, place: meet ? d.place.trim() : undefined, shop: mart ? d.shop.trim() : undefined, from: mart && !linked ? d.from : undefined, to: mart && !linked ? d.to : undefined })
    onClose(first ? '소식을 고쳤어요.' : '소식을 올렸어요. 입주민 화면에 바로 보입니다.')
  }
  const text = (id: keyof typeof d, label: string, more: React.ComponentProps<'input'> = {}) => (
    <div><label className="label" htmlFor={`n-${id}`}>{label}</label><input id={`n-${id}`} type="text" value={String(d[id])} autoComplete="off" onChange={(e) => set({ [id]: e.target.value })} {...more} /></div>
  )
  return (
    <form className="stack narrow" onSubmit={submit} noValidate>
      <button type="button" className="btn line small fit" onClick={() => onClose()}><Icon name="back" />목록</button>
      <h1>{first ? '소식 고치기' : '소식 올리기'}</h1>
      <div className="card">
        <span className="label" id="kind">종류</span>
        <fieldset className="pick four" aria-labelledby="kind">{KINDS.map((k) => <label key={k}><input type="radio" name="kind" checked={d.kind === k} onChange={() => set({ kind: k })} />{k}</label>)}</fieldset>
      </div>
      {mart && (
        <div className="card">
          <span className="label" id="how">보여 주는 방법</span>
          <fieldset className="pick two-way" aria-labelledby="how">{[['사진', '전단지 사진'], ['링크', '공식 페이지 연결']].map(([k, t]) => <label key={k}><input type="radio" name="how" checked={d.by === k} onChange={() => set({ by: k })} />{t}</label>)}</fieldset>
          <p className="sub sm after">{linked ? '이마트처럼 자기 페이지에 전단지를 올리는 곳에 써요. 이미지를 복사하지 않고 그 페이지를 엽니다.' : '가게에서 받은 전단지를 찍거나 파일로 올려요.'}</p>
        </div>
      )}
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
      <div className="card"><PhotoPicker plain photos={photos} onChange={(p) => { setPhotos(p); setError('') }} title={mart ? '전단지 사진' : '사진'} note={mart ? '글자가 잘 보이게 똑바로 찍어 주세요.' : '얼굴이나 차량 번호가 보이지 않게 해 주세요.'} /></div>
      <div className="card">
        {mart ? <label className="check"><input type="checkbox" checked={d.allowed} onChange={(e) => set({ allowed: e.target.checked })} /><span><b>가게에서 올려도 된다고 했어요</b><br /><span className="sub sm">입주민 화면에는 ‘광고’라고 표시됩니다.</span></span></label>
          : <label className="check"><input type="checkbox" checked={d.top} onChange={(e) => set({ top: e.target.checked })} /><span><b>중요한 소식이에요</b><br /><span className="sub sm">QR을 찍은 첫 화면에도 한 줄로 보입니다.</span></span></label>}
      </div>
      </>}
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn full">{first ? '저장' : '올리기'}</button>
    </form>
  )
}
