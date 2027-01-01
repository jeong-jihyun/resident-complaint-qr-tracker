import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { FeeSkeleton } from '../components/Skeleton'
import { Failed } from '../components/States'
import { useLoad, type ApiError } from '../lib/api'
import { cleanCode, dayName, feeKey, forget, linkHome, monthName, myFee, showCode, unlinkHome, won, type Bill, type MyFee } from '../lib/fee'
import { unitName } from '../lib/feeSheet'

/** 안내문 QR은 /fee#세대코드. # 뒤는 서버 기록에 남지 않는다 */
const fromQr = () => cleanCode(decodeURIComponent(location.hash.slice(1)))

export function Fee() {
  const [key, setKey] = useState(feeKey)
  const [lost, setLost] = useState('')
  const [scanned] = useState(fromQr)
  useEffect(() => {
    if (location.hash) history.replaceState(history.state, '', location.pathname)
  }, [])
  const [switching, setSwitching] = useState(scanned.length === 8)
  if (!key || switching)
    return <LinkHome first={scanned} lost={lost} onCancel={key ? () => setSwitching(false) : undefined} onDone={() => { setLost(''); setSwitching(false); setKey(feeKey()); scrollTo(0, 0) }} />
  return <Mine key={key} id={key} onLeave={(why) => { forget(); setLost(why); setKey(null); scrollTo(0, 0) }} />
}

function LinkHome({ first, lost, onDone, onCancel }: { first: string; lost: string; onDone: () => void; onCancel?: () => void }) {
  const [code, setCode] = useState(showCode(first))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const once = useRef(false)
  async function send(value: string) {
    if (cleanCode(value).length < 8) return setError('코드 8자리를 모두 적어 주세요')
    setBusy(true)
    setError('')
    await linkHome(cleanCode(value)).then(onDone, (e: ApiError) => { setError(e.message); setBusy(false) })
  }
  useEffect(() => {
    if (once.current || first.length !== 8) return
    once.current = true
    void send(first)
  }, [])
  return (
    <>
      <h1>우리 집 관리비</h1>
      {lost && <div className="note red" role="alert"><Icon name="warn" />{lost}</div>}
      <p>관리사무소가 우편함에 넣어 드린 안내문의 <b>세대 코드</b>를 한 번만 적으면 됩니다.</p>
      <form className="card stack" onSubmit={(e) => { e.preventDefault(); void send(code) }} noValidate>
        <div>
          <label className="label" htmlFor="fee-code">세대 코드</label>
          <input id="fee-code" className="code" type="text" value={code} placeholder="ABCD-2345" autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={!!error} aria-describedby="fee-err" onChange={(e) => { setCode(showCode(cleanCode(e.target.value))); setError('') }} />
          {error && <p className="err" id="fee-err" role="alert">{error}</p>}
        </div>
        <button className="btn full" disabled={busy}>{busy ? '확인하는 중…' : '관리비 보기'}</button>
        <p className="sub sm">안내문의 QR을 찍으면 코드를 적지 않아도 열려요.</p>
      </form>
      {onCancel && <button className="btn line full" onClick={onCancel}>지금 연결된 집 보기</button>}
      <p className="sub">코드를 잃어버렸거나 새로 이사 오셨으면 관리사무소에 새 코드를 요청해 주세요.</p>
    </>
  )
}

function Mine({ id, onLeave }: { id: string; onLeave: (why: string) => void }) {
  const fee = useLoad(`fee:${id}`, myFee)
  const gone = fee.state === 'error' && fee.error.code === 'NOT_LINKED' ? fee.error.message : ''
  useEffect(() => { if (gone) onLeave(gone) }, [gone])
  if (fee.state === 'loading' || gone) return <FeeSkeleton />
  if (fee.state === 'error') return <><h1>우리 집 관리비</h1><Failed {...fee} /></>
  return <Bills data={fee.data} onLeave={() => onLeave('')} />
}

const back = (month: string, n: number) => {
  const d = new Date(`${month}-01T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() - n)
  return d.toISOString().slice(0, 7)
}
/** 달마다 항목이 달라질 수 있어 이름으로 맞춘다 */
interface Versus { name: string; total: number; of: (item: string) => number | undefined }
const asVersus = (name: string, b: Bill | undefined): Versus[] => (b ? [{ name, total: b.total, of: (n) => b.amounts[b.items.indexOf(n)] }] : [])

function Bills({ data, onLeave }: { data: MyFee; onLeave: () => void }) {
  const { home, bills } = data
  const [month, setMonth] = useState(bills[0]?.month)
  const [pick, setPick] = useState('지난달')
  const [error, setError] = useState('')
  const bill = bills.find((b) => b.month === month)
  const leave = () => unlinkHome().then(onLeave, (e: ApiError) => setError(e.message))
  const head = <div><h1>우리 집 관리비</h1><p className="sub">{unitName(home.dong, home.ho)}{home.area ? ` · 전용 ${home.area}㎡` : ''}</p></div>
  const foot = (
    <>
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn line full" onClick={leave}>이 휴대폰에서 연결 끊기</button>
    </>
  )
  if (!bill) return <>{head}<div className="card empty">아직 올라온 관리비가 없어요. 관리사무소가 올리면 여기에 보입니다.</div>{foot}</>
  const { avg } = bill
  const versus = [
    ...asVersus('지난달', bills.find((b) => b.month === back(bill.month, 1))),
    ...asVersus('작년 같은 달', bills.find((b) => b.month === back(bill.month, 12))),
    ...(avg ? [{ name: '같은 평형 평균', total: avg.total, of: (n: string) => avg.amounts[bill.items.indexOf(n)] }] : []),
  ]
  const vs = versus.find((v) => v.name === pick) ?? versus[0]
  const most = Math.max(1, bill.total, ...versus.map((v) => v.total))
  const gap = vs ? bill.total - vs.total : 0
  const lines = bill.items.map((name, i) => ({ name, now: bill.amounts[i], was: vs?.of(name) }))
  const top = [...lines].sort((a, b) => Math.abs(b.now - (b.was ?? 0)) - Math.abs(a.now - (a.was ?? 0)))[0]
  const sign = (n: number) => (n > 0 ? `+${n.toLocaleString('ko-KR')}` : n < 0 ? `−${(-n).toLocaleString('ko-KR')}` : '같음')
  return (
    <>
      <div className="row between wrap">
        {head}
        {bills.length > 3 ? (
          <select className="months" aria-label="몇 월분" value={month} onChange={(e) => setMonth(e.target.value)}>
            {bills.map((b) => <option key={b.month} value={b.month}>{b.month.slice(0, 4)}년 {monthName(b.month)}분</option>)}
          </select>
        ) : (
          <div className="pills" role="group" aria-label="몇 월분">
            {bills.map((b) => <button key={b.month} className="pill" aria-pressed={b === bill} onClick={() => setMonth(b.month)}>{b.month.slice(0, 4) === bills[0].month.slice(0, 4) ? '' : `${b.month.slice(0, 4)}년 `}{monthName(b.month)}분</button>)}
          </div>
        )}
      </div>
      <div className="card">
        <p className="sub">{monthName(bill.month)}분 관리비</p>
        <p className="money">{won(bill.total)}</p>
        <p className="when"><Icon name="clock" />납부 마감 {dayName(bill.due)}</p>
      </div>
      {vs ? (
        <div className="card">
          <h2>비교해 보기</h2>
          {[{ name: `${monthName(bill.month)}분`, total: bill.total }, ...versus].map((v, i) => (
            <div className={`fbar ${i ? '' : 'me'}`} key={v.name}>
              <span>{v.name}</span><b>{won(v.total)}</b><i style={{ width: `${(Math.max(0, v.total) / most) * 100}%` }} />
            </div>
          ))}
        </div>
      ) : <p className="sub">지난달 관리비가 올라오면 여기에서 비교해 드려요.</p>}
      <div className="card">
        <h2>항목별 금액</h2>
        {vs && (
          <>
            <div className="pills after" role="group" aria-label="무엇과 비교">
              {versus.map((v) => <button key={v.name} className="pill" aria-pressed={v === vs} onClick={() => setPick(v.name)}>{v.name}</button>)}
            </div>
            <p className="after"><b>{vs.name}{gap ? `보다 ${won(Math.abs(gap))} ${gap > 0 ? '많아요' : '적어요'}.` : '과 같아요.'}</b>{top.now !== (top.was ?? 0) && ` 차이가 가장 큰 항목은 ${top.name}입니다.`}</p>
          </>
        )}
        <table className="fees after">
          <thead><tr><th scope="col">항목</th><th scope="col">금액</th>{vs && <th scope="col">차이</th>}</tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.name}><th scope="row">{l.name}</th><td>{won(l.now)}</td>{vs && <td className={l.was !== undefined && l.now === l.was ? 'diff none' : 'diff'}>{l.was === undefined ? '새 항목' : sign(l.now - l.was)}</td>}</tr>
            ))}
          </tbody>
          <tfoot><tr><th scope="row">합계</th><td>{won(bill.total)}</td>{vs && <td className="diff">{sign(gap)}</td>}</tr></tfoot>
        </table>
      </div>
      <p className="sub sm">같은 평형 평균은 5세대 이상일 때만 보여 드려요. 이 화면에서는 납부하지 않습니다. 고지서에 적힌 방법으로 내 주세요.</p>
      {foot}
    </>
  )
}
