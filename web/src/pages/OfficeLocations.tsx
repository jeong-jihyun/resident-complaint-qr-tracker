import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMe } from '../components/OfficeLayout'
import { Failed } from '../components/States'
import { PlacesSkeleton } from '../components/Skeleton'
import { useLoad, type ApiError } from '../lib/api'
import { office, type Place } from '../lib/office'
import { qrPath, stickerImage } from '../lib/sticker'

const short = (p: Place) => (p.building !== '공용' && p.name.startsWith(`${p.building} `) ? p.name.slice(p.building.length + 1) : p.name)

function Sticker({ place, complex }: { place: Place; complex: string }) {
  const { d, size } = qrPath(place.token)
  return (
    <div className="sticker">
      <b className="call">불편한 점이 있나요?<br />찍고 알려 주세요</b>
      <div className="q">
        <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label={`${place.name} QR`}><path d={d} /></svg>
      </div>
      <b className="place">{place.name}</b>
      <span>로그인 없이 1분 접수</span>
      <small>{complex} 관리사무소</small>
    </div>
  )
}

export function Locations() {
  const me = useMe()
  const [version, setVersion] = useState(0)
  const load = useLoad(`office:places:${version}`, office.locations)
  const [last, setLast] = useState<Place[]>()
  if (load.state === 'ready' && load.data !== last) setLast(load.data)
  const places = load.state === 'ready' ? load.data : last
  const [editing, setEditing] = useState<Place | null>(null)
  const [viewing, setViewing] = useState<Place>()
  const [turn, setTurn] = useState(0)
  const [per, setPer] = useState<1 | 4>(1)
  const [printing, setPrinting] = useState<Place[]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const editor = useRef<HTMLDialogElement>(null)
  const viewer = useRef<HTMLDialogElement>(null)
  const active = places?.filter((p) => p.active) ?? []

  // 인쇄할 종이를 그린 다음 인쇄 창을 연다
  useEffect(() => {
    if (!printing) return
    const end = () => setPrinting(undefined)
    addEventListener('afterprint', end)
    const timer = setTimeout(() => print(), 100)
    return () => {
      clearTimeout(timer)
      removeEventListener('afterprint', end)
    }
  }, [printing])

  const open = (p: Place | null) => {
    setEditing(p)
    setTurn(turn + 1)
    editor.current?.showModal()
  }
  async function toggle(p: Place) {
    setBusy(p.id)
    setError('')
    await office.saveLocation({ id: p.id, building: p.building, name: short(p), active: !p.active }).then(() => setVersion(version + 1), (e: ApiError) => setError(e.message))
    setBusy('')
  }
  async function saveImage(p: Place) {
    setBusy('image')
    setError('')
    try {
      const url = URL.createObjectURL(await stickerImage(p, me.complex))
      const a = Object.assign(document.createElement('a'), { href: url, download: `콕접수_QR_${p.name.replace(/[\\/:*?"<>|·\s]+/g, '_')}.png` })
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy('')
  }

  return (
    <>
      <div className="row between wrap">
        <h1>위치 QR</h1>
        <button className="btn small" onClick={() => open(null)}>위치 추가</button>
      </div>
      <p className="sub">위치마다 QR 안내판을 만들어 붙이세요. QR에는 임의의 코드만 들어가고 개인정보는 없습니다.</p>
      {error && <p className="err" role="alert">{error}</p>}
      {!places && (load.state === 'error' ? <Failed {...load} /> : <PlacesSkeleton />)}
      {places && !places.length && <div className="card empty">아직 위치가 없어요. 자주 민원이 나오는 곳부터 추가해 보세요.</div>}
      {active.length > 1 && (
        <div className="card row between wrap">
          <span><b>한꺼번에 인쇄</b> <span className="sub sm">사용 중인 {active.length}곳</span></span>
          <span className="row wrap">
            <button className="btn line small" onClick={() => { setPer(1); setPrinting(active) }}>A4에 1개씩</button>
            <button className="btn line small" onClick={() => { setPer(4); setPrinting(active) }}>A4에 4개씩</button>
          </span>
        </div>
      )}
      <div className="cards">
        {places?.map((p) => (
          <article className={`card ${p.active ? '' : 'off'}`} key={p.id}>
            <div className="row between"><span className="sub">{p.building}</span><span className={`tag ${p.active ? 'done' : ''}`}>{p.active ? '사용 중' : '사용 중지'}</span></div>
            <h2 className="after-sm">{short(p)}</h2>
            <p className="sub">접수 {p.total}건{p.open > 0 && ` · 진행 중 ${p.open}건`}</p>
            <button className="btn line small full after" onClick={() => { setViewing(p); viewer.current?.showModal() }}>안내판 보기</button>
            <div className="row two-btn after-sm">
              <button className="btn line small" onClick={() => open(p)}>이름 고치기</button>
              <button className="btn line small" disabled={busy === p.id} onClick={() => toggle(p)}>{p.active ? '사용 중지' : '다시 사용'}</button>
            </div>
          </article>
        ))}
      </div>

      <dialog ref={editor} aria-labelledby="place-title">
        <Editor key={turn} first={editing} buildings={[...new Set(places?.map((p) => p.building))]} onClose={() => editor.current?.close()} onSaved={() => { editor.current?.close(); setVersion(version + 1) }} />
      </dialog>
      <dialog ref={viewer} aria-label="QR 안내판">
        {viewing && (
          <div className="stack">
            <Sticker place={viewing} complex={me.complex} />
            <div className="row two-btn">
              <button className="btn line small" onClick={() => { setPer(1); setPrinting([viewing]) }}>A4 인쇄</button>
              <button className="btn line small" disabled={busy === 'image'} onClick={() => saveImage(viewing)}>{busy === 'image' ? '만드는 중…' : '그림으로 저장'}</button>
            </div>
            <a className="btn line small" href={`/r/${viewing.token}`} target="_blank" rel="noreferrer">입주민 화면 열어 보기</a>
            {!viewing.active && <p className="err">사용 중지한 위치라 QR을 찍어도 접수할 수 없어요.</p>}
            <button className="btn full" onClick={() => viewer.current?.close()}>닫기</button>
          </div>
        )}
      </dialog>
      {printing && createPortal(
        <div className={`print per${per}`}>
          {Array.from({ length: Math.ceil(printing.length / per) }, (_, i) => (
            <div className="sheet" key={i}>{printing.slice(i * per, (i + 1) * per).map((p) => <Sticker key={p.id} place={p} complex={me.complex} />)}</div>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}

function Editor({ first, buildings, onClose, onSaved }: { first: Place | null; buildings: string[]; onClose: () => void; onSaved: () => void }) {
  const [building, setBuilding] = useState(first?.building ?? '공용')
  const [name, setName] = useState(first ? short(first) : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('위치 이름을 적어 주세요')
    setBusy(true)
    try {
      await office.saveLocation({ id: first?.id, building, name, active: first?.active ?? true })
      onSaved()
    } catch (x) {
      setError((x as ApiError).message)
      setBusy(false)
    }
  }
  return (
    <form className="stack" onSubmit={save} noValidate>
      <h2 id="place-title">{first ? '위치 이름 고치기' : '위치 추가'}</h2>
      {first && <p className="sub">이름을 고쳐도 이미 붙인 QR은 그대로 쓸 수 있어요. 앞서 접수한 민원의 위치 이름도 함께 바뀝니다.</p>}
      <div>
        <label className="label" htmlFor="p-building">동 <small>여러 동이 함께 쓰면 공용</small></label>
        <input id="p-building" type="text" list="buildings" maxLength={8} value={building} autoComplete="off" onChange={(e) => { setBuilding(e.target.value); setError('') }} />
        <datalist id="buildings">{['공용', ...buildings.filter((b) => b !== '공용')].map((b) => <option key={b} value={b} />)}</datalist>
      </div>
      <div>
        <label className="label" htmlFor="p-name">위치 이름</label>
        <input id="p-name" type="text" maxLength={20} value={name} placeholder="예: 지하 1층 계단 앞" autoComplete="off" onChange={(e) => { setName(e.target.value); setError('') }} />
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn full" disabled={busy}>{busy ? '저장하는 중…' : first ? '저장' : 'QR 만들기'}</button>
      <button type="button" className="btn line full" onClick={onClose}>닫기</button>
    </form>
  )
}
