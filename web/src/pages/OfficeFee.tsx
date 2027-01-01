import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../components/Icon'
import { useMe } from '../components/OfficeLayout'
import { FeeAdminSkeleton } from '../components/Skeleton'
import { Failed } from '../components/States'
import { ago, useLoad, type ApiError } from '../lib/api'
import { dayName, feeOffice, monthName, showCode, won, type FeeOffice, type HomeCode } from '../lib/fee'
import { byUnit, readFile, saveTemplate, unitName, type Sheet } from '../lib/feeSheet'
import { SITE } from '../lib/paths'
import { qrOf } from '../lib/sticker'

const PER = 8
function Slip({ home, complex }: { home: HomeCode; complex: string }) {
  const { d, size } = qrOf(`${SITE}/fee#${home.code}`)
  return (
    <div className="slip">
      <div>
        <b className="big">{unitName(home.dong, home.ho)}</b>
        <p>우리 집 관리비를<br />휴대폰으로 보세요</p>
        <p className="code-lg">{showCode(home.code)}</p>
        <p className="sub sm">QR을 찍거나 코드를 적으세요.<br />다른 사람에게 알려 주지 마세요.</p>
        <p className="sub sm">{complex} 관리사무소</p>
      </div>
      <svg className="slip-qr" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label="관리비 화면 QR"><path d={d} /></svg>
    </div>
  )
}

export function FeeAdmin() {
  const me = useMe()
  const [version, setVersion] = useState(0)
  const load = useLoad(`office:fees:${version}`, feeOffice.load)
  const [last, setLast] = useState<FeeOffice>()
  if (load.state === 'ready' && load.data !== last) setLast(load.data)
  const data = load.state === 'ready' ? load.data : last
  const [sheet, setSheet] = useState<{ name: string; data: Sheet }>()
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [unit, setUnit] = useState({ dong: '', ho: '' })
  const [fresh, setFresh] = useState<HomeCode>()
  const [printing, setPrinting] = useState<HomeCode[]>()
  const ask = useRef<HTMLDialogElement>(null)

  // 인쇄할 종이를 그린 다음 인쇄 창을 연다
  useEffect(() => {
    if (!printing) return
    const end = () => setPrinting(undefined)
    addEventListener('afterprint', end)
    const timer = setTimeout(() => print(), 200)
    return () => {
      clearTimeout(timer)
      removeEventListener('afterprint', end)
    }
  }, [printing])

  const clear = () => { setNotice(''); setError('') }
  async function run(name: string, job: () => Promise<unknown>) {
    clear()
    setBusy(name)
    await job().catch((e: Error) => { setError(e.message); scrollTo(0, 0) })
    setBusy('')
  }
  const choose = (file?: File) => file && run('read', async () => {
    setSheet({ name: file.name, data: await readFile(file) })
    scrollTo(0, 0)
  })
  const printCodes = (all: boolean) => run('print', async () => setPrinting((await feeOffice.codes(all)).sort(byUnit)))
  const recode = () => run('recode', async () => {
    ask.current?.close()
    const home = await feeOffice.recode(unit.dong.trim().replace(/동$/, ''), unit.ho.trim().replace(/호$/, ''))
    setFresh(home)
    setUnit({ dong: '', ho: '' })
    setVersion(version + 1)
  })

  if (sheet)
    return (
      <Check name={sheet.name} sheet={sheet.data} saved={data?.fees.map((f) => f.month) ?? []} onBack={() => setSheet(undefined)}
        onDone={(text) => { setSheet(undefined); setNotice(text); setVersion(version + 1); scrollTo(0, 0) }} />
    )
  const rest = data ? data.homes - data.linked : 0
  return (
    <>
      <div className="row between wrap">
        <h1>관리비</h1>
        <label className={`btn small ${busy === 'read' ? 'wait' : ''}`}>{busy === 'read' ? '읽는 중…' : '엑셀 올리기'}<input className="sr" type="file" accept=".xlsx" disabled={!!busy} onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = '' }} /></label>
      </div>
      {notice && <div className="note" role="status"><Icon name="ok" />{notice}</div>}
      {error && <div className="note red" role="alert"><Icon name="warn" />{error}</div>}
      {!data && (load.state === 'error' ? <Failed {...load} /> : <FeeAdminSkeleton />)}
      {data && (
        <div className="two even">
          <section className="card stack">
            <h2>올린 관리비</h2>
            {!data.fees.length && <p className="empty">아직 올린 관리비가 없어요. 양식 파일을 받아 세대별 금액을 채운 뒤 올려 주세요.</p>}
            {data.fees.map((f) => (
              <div className="row between line-row" key={f.id}>
                <span>
                  <b>{f.month.slice(0, 4)}년 {monthName(f.month)}분</b> <span className={`tag ${f.on ? 'done' : ''}`}>{f.on ? '보이는 중' : '내림'}</span><br />
                  <span className="sub sm">{f.homes.toLocaleString()}세대 · 마감 {dayName(f.due)} · {ago(f.saved)}에 올림</span>
                </span>
                <button className="btn line small" disabled={!!busy} onClick={() => run(f.id, async () => { await feeOffice.show(f.id, !f.on); setVersion(version + 1) })}>{f.on ? '내리기' : '보이기'}</button>
              </div>
            ))}
            <button className="btn line full" disabled={!!busy} onClick={() => run('form', saveTemplate)}>양식 파일 받기</button>
            <p className="sub sm">같은 달을 다시 올리면 새 파일로 바뀝니다. 2년이 지난 관리비는 저절로 지워요.</p>
          </section>
          <section className="card stack">
            <h2>세대 코드</h2>
            {data.homes ? (
              <>
                <p><b>{data.homes.toLocaleString()}세대 가운데 {data.linked.toLocaleString()}세대</b>가 연결했어요.</p>
                <div className="meter"><i style={{ width: `${(data.linked / data.homes) * 100}%` }} /></div>
                {rest > 0 && <button className="btn line full" disabled={!!busy} onClick={() => printCodes(false)}>아직 연결 안 한 {rest.toLocaleString()}세대 안내문 인쇄</button>}
                <p className="sub sm">A4 한 장에 {PER}세대씩 나옵니다. 잘라서 우편함에 넣어 주세요.</p>
                <form onSubmit={(e) => { e.preventDefault(); ask.current?.showModal() }}>
                  <b className="label">한 세대만 새 코드 만들기</b>
                  <div className="row">
                    <input type="text" aria-label="동" value={unit.dong} maxLength={9} placeholder="102동" onChange={(e) => setUnit({ ...unit, dong: e.target.value })} />
                    <input type="text" aria-label="호" value={unit.ho} maxLength={9} placeholder="1104호" onChange={(e) => setUnit({ ...unit, ho: e.target.value })} />
                    <button className="btn small mt" disabled={!!busy || !unit.dong.trim() || !unit.ho.trim()}>만들기</button>
                  </div>
                  <p className="sub sm after">이사했거나 코드를 잃어버린 집에 쓰세요.</p>
                </form>
              </>
            ) : <p className="empty">첫 관리비를 올리면 세대마다 코드가 생깁니다.</p>}
          </section>
        </div>
      )}
      {fresh && (
        <section className="card stack" role="status">
          <h2>{unitName(fresh.dong, fresh.ho)}의 새 코드를 만들었어요</h2>
          <Slip home={fresh} complex={me.complex} />
          <p className="sub">전에 쓰던 코드와 연결된 휴대폰은 더 이상 볼 수 없습니다.</p>
          <div className="row two-btn"><button className="btn line small" onClick={() => setPrinting([fresh])}>안내문 인쇄</button><button className="btn line small" onClick={() => setFresh(undefined)}>닫기</button></div>
        </section>
      )}
      <dialog ref={ask} aria-labelledby="recode-title">
        <div className="stack">
          <h2 id="recode-title">{unit.dong.trim().replace(/동$/, '')}동 {unit.ho.trim().replace(/호$/, '')}호의 새 코드를 만들까요?</h2>
          <p>지금 연결된 휴대폰은 모두 끊어지고, 새 안내문을 다시 드려야 해요.</p>
          <div className="row two-btn"><button className="btn line" onClick={() => ask.current?.close()}>취소</button><button className="btn" onClick={recode}>새 코드 만들기</button></div>
        </div>
      </dialog>
      {printing && createPortal(
        <div className="print slips">
          {Array.from({ length: Math.ceil(printing.length / PER) }, (_, i) => (
            <div className="sheet" key={i}>{printing.slice(i * PER, (i + 1) * PER).map((h) => <Slip key={h.code} home={h} complex={me.complex} />)}</div>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')
/** 파일 이름에 적힌 달을 먼저 쓰고, 없으면 지난달 */
function guessMonth(name: string) {
  const m = name.match(/(20\d{2})\s*[년.\-_]?\s*(1[0-2]|0?[1-9])(?!\d)/)
  if (m) return `${m[1]}-${pad(+m[2])}`
  const d = new Date()
  d.setDate(0)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}
const lastDayAfter = (month: string) => {
  const d = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) + 1, 0))
  return d.toISOString().slice(0, 10)
}

function Check({ name, sheet, saved, onBack, onDone }: { name: string; sheet: Sheet; saved: string[]; onBack: () => void; onDone: (notice: string) => void }) {
  const [month, setMonth] = useState(() => guessMonth(name))
  const [due, setDue] = useState(() => lastDayAfter(month))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const months = Array.from({ length: 25 }, (_, i) => {
    const now = new Date()
    const d = new Date(now.getFullYear(), now.getMonth() + 1 - i, 1)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
  })
  if (!months.includes(month)) months.push(month)
  const { rows, problems, items, areas } = sheet
  async function save() {
    if (!due) return setError('납부 마감일을 골라 주세요')
    setBusy(true)
    setError('')
    try {
      const r = await feeOffice.save({ month, due, items, rows })
      onDone(`${monthName(month)}분 관리비를 ${r.homes.toLocaleString()}세대에 보이게 했어요.${r.fresh ? ` 새 세대 ${r.fresh.toLocaleString()}곳의 코드를 만들었으니 안내문을 인쇄해 주세요.` : ''}`)
    } catch (e) {
      setError((e as ApiError).message)
      setBusy(false)
    }
  }
  return (
    <>
      <button className="btn line small fit" disabled={busy} onClick={onBack}><Icon name="back" />관리비</button>
      <h1>올리기 전에 확인하세요</h1>
      <p className="sub">{name}</p>
      <div className="two even">
        <section className="card stack">
          <h2>언제 관리비인가요?</h2>
          <div className="pair">
            <div><label className="label" htmlFor="fee-month">몇 월분</label><select id="fee-month" value={month} onChange={(e) => { setMonth(e.target.value); setDue(lastDayAfter(e.target.value)) }}>{months.map((m) => <option key={m} value={m}>{m.slice(0, 4)}년 {monthName(m)}</option>)}</select></div>
            <div><label className="label" htmlFor="fee-due">납부 마감</label><input id="fee-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></div>
          </div>
          {saved.includes(month) && <div className="note orange"><Icon name="info" /><div><b>{monthName(month)}분은 이미 올렸어요.</b><br />계속하면 이 파일의 내용으로 바뀝니다.</div></div>}
          <h2>읽은 내용</h2>
          <dl className="kv"><dt>세대</dt><dd>{rows.length.toLocaleString()}세대</dd><dt>전용면적</dt><dd>{areas.length ? areas.map((a) => `${a}㎡`).join(', ') : '없음 (같은 평형 평균을 보여 드리지 못해요)'}</dd><dt>항목</dt><dd>{items.join(', ')}</dd></dl>
        </section>
        {problems.length ? (
          <section className="card stack">
            <h2>고쳐야 할 곳 {problems.length.toLocaleString()}개</h2>
            {problems.slice(0, 5).map((p) => <div className="note red" key={p.where + p.why}><Icon name="warn" /><div><b>{p.where}</b><br />{p.why}</div></div>)}
            {problems.length > 5 && <details><summary className="text">나머지 {problems.length - 5}개 보기</summary><ul className="sub">{problems.slice(5).map((p) => <li key={p.where + p.why}><b>{p.where}</b> {p.why}</li>)}</ul></details>}
            <p className="sub">이 세대는 빼고 올립니다. 엑셀에서 고친 뒤 다시 올리면 채워져요.</p>
          </section>
        ) : <section className="card"><h2>문제없이 읽었어요</h2><p className="sub after">모든 세대의 항목 합계가 맞습니다.</p></section>}
      </div>
      {rows.length > 0 && (
        <section className="card">
          <h2>미리 보기</h2>
          <table className="fees after"><thead><tr><th scope="col">세대</th><th scope="col">전용(㎡)</th><th scope="col">합계</th></tr></thead>
            <tbody>{rows.slice(0, 5).map(([d, h, a, , t]) => <tr key={unitName(d, h)}><th scope="row">{unitName(d, h)}</th><td>{a ?? ''}</td><td>{won(t)}</td></tr>)}</tbody></table>
          {rows.length > 5 && <p className="sub sm after">앞의 5세대만 보여 드려요.</p>}
        </section>
      )}
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn full" disabled={busy || !rows.length} onClick={save} aria-live="polite">{busy ? '올리는 중…' : rows.length ? `${rows.length.toLocaleString()}세대에 보이기` : '올릴 수 있는 세대가 없어요'}</button>
    </>
  )
}
