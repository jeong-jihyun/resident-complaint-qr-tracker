import { useRef, useState } from 'react'
import { FlyerViewer } from '../components/FlyerViewer'
import { Icon } from '../components/Icon'
import { NewsForm } from '../components/NewsForm'
import { Img, StaffSkeleton } from '../components/Skeleton'
import { Failed } from '../components/States'
import { useLoad, type ApiError } from '../lib/api'
import { KINDS, actNews, dayText, nameOf, officeNews, timeText, type News } from '../lib/news'

const KIND_CLASS: Record<string, string> = { 공지: 'work', 반상회: 'done', 행사: 'hold', 마트: '' }

export function NewsAdmin() {
  const [version, setVersion] = useState(0)
  const load = useLoad(`office:news:${version}`, officeNews)
  const [last, setLast] = useState<News[]>()
  if (load.state === 'ready' && load.data !== last) setLast(load.data)
  const all = load.state === 'ready' ? load.data : last
  const [f, setF] = useState('전체')
  const [editing, setEditing] = useState<News | 'new' | null>(null)
  const [asking, setAsking] = useState<News>()
  const [viewing, setViewing] = useState<News>()
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const ask = useRef<HTMLDialogElement>(null)
  const view = useRef<HTMLDialogElement>(null)

  const done = (text: string) => { setEditing(null); setNotice(text); setError(''); setVersion((v) => v + 1); scrollTo(0, 0) }
  async function act(n: News, action: 'show' | 'remove') {
    setBusy(n.id)
    setError('')
    ask.current?.close()
    await actNews(n.id, action).then(() => done(action === 'show' ? '입주민 화면에 보이게 했어요.' : '소식을 지웠어요.'), (e: ApiError) => { setNotice(''); setError(e.message) })
    setBusy('')
  }
  if (editing) return <NewsForm first={editing === 'new' ? undefined : editing} back="목록" onClose={() => { setEditing(null); scrollTo(0, 0) }} onSaved={() => done(editing === 'new' ? '소식을 올렸어요. 입주민 화면에 바로 보입니다.' : '소식을 고쳤어요.')} />
  const rows = (all ?? []).filter((n) => f === '전체' || n.kind === f)
  const waiting = (all ?? []).filter((n) => n.state === 'wait').length
  return (
    <>
      <div className="row between wrap"><h1>소식 관리</h1><button className="btn small" onClick={() => { setNotice(''); setEditing('new'); scrollTo(0, 0) }}>소식 올리기</button></div>
      <p className="sub">관리소장과 담당자가 올리면 바로 보입니다. 입주민이 보낸 전단지는 ‘보이기’를 누르면 나옵니다.</p>
      {notice && <div className="note" role="status"><Icon name="ok" />{notice}</div>}
      {error && <p className="err" role="alert">{error}</p>}
      {waiting > 0 && <div className="note orange"><Icon name="info" /><b>입주민이 보낸 전단지 {waiting}개가 확인을 기다려요.</b></div>}
      <div className="pills" role="group" aria-label="보기">{['전체', ...KINDS].map((k) => <button key={k} className="pill" aria-pressed={k === f} onClick={() => setF(k)}>{k}</button>)}</div>
      {!all && (load.state === 'error' ? <Failed {...load} /> : <StaffSkeleton />)}
      <div className="cards">
        {rows.map((n) => (
          <article className={`card news-row ${n.ended ? 'off' : ''}`} key={n.id}>
            <div className={`news ${n.photos[0] ? 'pic' : ''}`}>
              <div>
                <div className="row wrap tags"><span className={`tag ${KIND_CLASS[n.kind]}`}>{n.kind}</span>{n.state === 'wait' && <span className="tag late">확인 전</span>}{n.top && <span className="tag late">중요</span>}{n.ended && <span className="tag">끝남</span>}</div>
                <h2>{nameOf(n)}</h2>
                <p className="sub sm">{n.at ? timeText(n.at) : n.to ? `${dayText(n.from!)}부터 ${dayText(n.to)}까지` : `${dayText(n.posted)}에 올림`}{n.link && ' · 공식 페이지 연결'}</p>
              </div>
              {n.photos[0] && <button className="thumb" aria-label={`${nameOf(n)} 사진 크게 보기`} onClick={() => { setViewing(n); view.current?.showModal() }}><Img src={n.photos[0].url} alt="" /></button>}
            </div>
            <div className="stack">
              {n.state === 'wait' && <button className="btn small full" disabled={!!busy || n.ended} onClick={() => act(n, 'show')}>{n.ended ? '할인이 끝났어요' : '보이기'}</button>}
              <div className="row two-btn">
                <button className="btn line small" disabled={!!busy} onClick={() => { setNotice(''); setEditing(n); scrollTo(0, 0) }}>고치기</button>
                <button className="btn line small" disabled={!!busy} onClick={() => { setAsking(n); ask.current?.showModal() }}>지우기</button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {all && !rows.length && <div className="card empty">아직 올린 소식이 없어요.</div>}
      <dialog ref={ask} aria-labelledby="ask-news">
        {asking && (
          <div className="stack">
            <h2 id="ask-news">이 소식을 지울까요?</h2>
            <p>{nameOf(asking)}</p>
            <button className="btn danger full" onClick={() => act(asking, 'remove')}>지우기</button>
            <button className="btn line full" onClick={() => ask.current?.close()}>그대로 두기</button>
          </div>
        )}
      </dialog>
      <dialog ref={view} aria-label="사진 크게 보기" onClose={() => setViewing(undefined)}>
        {viewing && <div className="stack"><h2>{nameOf(viewing)}</h2><FlyerViewer photos={viewing.photos.map((p) => p.url)} alt={nameOf(viewing)} /><button className="btn full" onClick={() => view.current?.close()}>닫기</button></div>}
      </dialog>
    </>
  )
}
