import { useState } from 'react'
import { Icon } from '../components/Icon'
import { BILLS, CODE, state, sum, won, type Bill } from '../proto/fee'

export function Fee() {
  const [linked, setLinked] = useState(state.linked)
  const change = (on: boolean) => { state.linked = on; setLinked(on); scrollTo(0, 0) }
  return linked ? <Mine onLeave={() => change(false)} /> : <Link onDone={() => change(true)} />
}

function Link({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const type = (v: string) => {
    const s = v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8)
    setCode(s.length > 4 ? `${s.slice(0, 4)}-${s.slice(4)}` : s)
    setError('')
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (code.length < 9) return setError('코드 8자리를 모두 적어 주세요')
    if (code !== CODE) return setError('맞는 코드가 아니에요. 안내문을 다시 확인해 주세요')
    onDone()
  }
  return (
    <>
      <h1>우리 집 관리비</h1>
      <p>관리사무소가 우편함에 넣어 드린 안내문의 <b>세대 코드</b>를 한 번만 적으면 됩니다.</p>
      <form className="card stack" onSubmit={submit} noValidate>
        <div>
          <label className="label" htmlFor="fee-code">세대 코드</label>
          <input id="fee-code" className="code" type="text" value={code} placeholder="ABCD-1234" autoComplete="off" autoCapitalize="characters" aria-invalid={!!error} aria-describedby="fee-err" onChange={(e) => type(e.target.value)} />
          {error && <p className="err" id="fee-err" role="alert">{error}</p>}
        </div>
        <button className="btn full">관리비 보기</button>
        <p className="sub sm">안내문의 QR을 찍으면 코드를 적지 않아도 열려요.</p>
      </form>
      <div className="note"><Icon name="info" /><div>시안이라 예시 코드로 열립니다.<br /><button className="text" type="button" onClick={() => type(CODE)}>{CODE} 넣기</button></div></div>
      <p className="sub">코드를 잃어버렸거나 새로 이사 오셨으면 관리사무소에 새 코드를 요청해 주세요.</p>
    </>
  )
}

const VERSUS = [['지난달', 2], ['작년 같은 달', 3], ['같은 평형 평균', 4]] as const

function Mine({ onLeave }: { onLeave: () => void }) {
  const [bill, setBill] = useState<Bill>(BILLS[0])
  const [vs, setVs] = useState<(typeof VERSUS)[number]>(VERSUS[0])
  const total = sum(bill, 1)
  const rows = [[`${bill.label}`, 1], ['지난달', 2], ['작년 같은 달', 3], ['같은 평형 평균', 4]] as const
  const most = Math.max(...rows.map(([, i]) => sum(bill, i)))
  const gap = total - sum(bill, vs[1])
  const top = [...bill.lines].sort((a, b) => Math.abs(b[1] - b[vs[1]]) - Math.abs(a[1] - a[vs[1]]))[0]
  return (
    <>
      <div className="row between wrap">
        <div><h1>우리 집 관리비</h1><p className="sub">102동 1104호 · 전용 84㎡</p></div>
        <div className="pills" role="group" aria-label="몇 월분">
          {BILLS.map((b) => <button key={b.month} className="pill" aria-pressed={b === bill} onClick={() => setBill(b)}>{b.label}분</button>)}
        </div>
      </div>
      <div className="card">
        <p className="sub">{bill.label}분 관리비</p>
        <p className="money">{won(total)}</p>
        <p className="when"><Icon name="clock" />납부 마감 {bill.due}</p>
      </div>
      <div className="card">
        <h2>비교해 보기</h2>
        {rows.map(([n, i]) => (
          <div className={`fbar ${i === 1 ? 'me' : ''}`} key={n}>
            <span>{n}</span><b>{won(sum(bill, i))}</b><i style={{ width: `${(sum(bill, i) / most) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="card">
        <h2>항목별 금액</h2>
        <div className="pills after" role="group" aria-label="무엇과 비교">
          {VERSUS.map((v) => <button key={v[0]} className="pill" aria-pressed={v === vs} onClick={() => setVs(v)}>{v[0]}</button>)}
        </div>
        <p className="after"><b>{vs[0]}보다 {won(Math.abs(gap))} {gap > 0 ? '많아요' : gap < 0 ? '적어요' : '차이 없어요'}.</b> 차이가 가장 큰 항목은 {top[0]}예요.</p>
        <table className="fees after">
          <thead><tr><th scope="col">항목</th><th scope="col">금액</th><th scope="col">차이</th></tr></thead>
          <tbody>
            {bill.lines.map((l) => {
              const d = l[1] - l[vs[1]]
              return <tr key={l[0]}><th scope="row">{l[0]}</th><td>{won(l[1])}</td><td className={d ? 'diff' : 'diff none'}>{d > 0 ? `+${d.toLocaleString()}` : d < 0 ? `−${(-d).toLocaleString()}` : '같음'}</td></tr>
            })}
          </tbody>
          <tfoot><tr><th scope="row">합계</th><td>{won(total)}</td><td className="diff">{gap > 0 ? '+' : gap < 0 ? '−' : ''}{Math.abs(gap).toLocaleString()}</td></tr></tfoot>
        </table>
      </div>
      <p className="sub sm">같은 평형 평균은 5세대 이상일 때만 보여 드려요. 이 화면에서는 납부하지 않습니다. 고지서에 적힌 방법으로 내 주세요.</p>
      <button className="btn line full" onClick={onLeave}>이 휴대폰에서 연결 끊기</button>
    </>
  )
}
