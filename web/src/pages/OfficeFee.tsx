import { useState } from 'react'
import { Icon } from '../components/Icon'
import { state } from '../proto/fee'

const SAMPLE = [['101동', '101호', '59', '218,400'], ['101동', '102호', '59', '203,900'], ['102동', '1104호', '84', '299,000'], ['103동', '702호', '84', '312,600']]

export function FeeAdmin() {
  const [step, setStep] = useState<'home' | 'check'>('home')
  const [notice, setNotice] = useState('')
  const [open, setOpen] = useState(state.open)
  const [unit, setUnit] = useState('')
  const show = (on: boolean) => { state.open = on; setOpen(on) }
  if (step === 'check') return <Check onBack={() => setStep('home')} onDone={() => { show(true); setStep('home'); setNotice('1월분 관리비를 638세대에 보이게 했어요.'); scrollTo(0, 0) }} />
  return (
    <>
      <div className="row between wrap"><h1>관리비</h1><label className="btn small">엑셀 올리기<input className="sr" type="file" accept=".xlsx" onChange={() => { setNotice(''); setStep('check'); scrollTo(0, 0) }} /></label></div>
      {notice && <div className="note" role="status"><Icon name="ok" />{notice}</div>}
      <div className="note"><Icon name="info" /><div>시안이라 파일을 읽지 않습니다. <button className="text" onClick={() => { setNotice(''); setStep('check'); scrollTo(0, 0) }}>예시 파일로 해 보기</button></div></div>
      <div className="two even">
        <section className="card stack">
          <h2>올린 관리비</h2>
          {[['12월분', '640세대 · 1월 3일에 올림', open], ['11월분', '640세대 · 12월 3일에 올림', true]].map(([m, s, on]) => (
            <div className="row between line-row" key={m as string}>
              <span><b>{m}</b> <span className={`tag ${on ? 'done' : ''}`}>{on ? '보이는 중' : '내림'}</span><br /><span className="sub sm">{s}</span></span>
              {m === '12월분' && <button className="btn line small" onClick={() => show(!open)}>{open ? '내리기' : '다시 보이기'}</button>}
            </div>
          ))}
          <p className="sub sm">2년이 지난 관리비는 저절로 지웁니다. 작년 같은 달과 비교하려고 그때까지 보관합니다.</p>
          <button className="btn line full">양식 파일 받기</button>
        </section>
        <section className="card stack">
          <h2>세대 코드</h2>
          <p><b>640세대 가운데 212세대</b>가 연결했어요.</p>
          <div className="meter"><i style={{ width: '33%' }} /></div>
          <button className="btn line full" onClick={() => setNotice('실제 앱에서는 인쇄 창이 열립니다. 안내문은 아래 모양이에요.')}>아직 연결 안 한 428세대 안내문 인쇄</button>
          <div>
            <label className="label" htmlFor="u">한 세대만 새 코드 만들기</label>
            <div className="row"><input id="u" type="text" value={unit} placeholder="예: 102동 1104호" onChange={(e) => setUnit(e.target.value)} /><button className="btn small mt" disabled={!unit.trim()} onClick={() => { setNotice(`${unit.trim()}의 새 코드를 만들었어요. 전에 쓰던 코드와 연결된 휴대폰은 더 이상 볼 수 없습니다.`); setUnit(''); scrollTo(0, 0) }}>만들기</button></div>
            <p className="sub sm after">이사했거나 코드를 잃어버린 집에 쓰세요.</p>
          </div>
        </section>
      </div>
      <section className="card">
        <h2>우편함에 넣는 안내문</h2>
        <div className="slip after">
          <div><b className="big">102동 1104호</b><p>우리 집 관리비를 휴대폰으로 보세요</p><p className="code-lg">7K3M-92QF</p><p className="sub sm">다른 사람에게 알려 주지 마세요</p></div>
          <span className="slip-qr"><Icon name="qr" /></span>
        </div>
        <p className="sub sm after">A4 한 장에 8세대씩 인쇄해 잘라 쓰세요.</p>
      </section>
    </>
  )
}

function Check({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  return (
    <>
      <button className="btn line small fit" onClick={onBack}><Icon name="back" />관리비</button>
      <h1>올리기 전에 확인하세요</h1>
      <p className="sub">2027년 1월 관리비.xlsx</p>
      <div className="two even">
        <section className="card stack">
          <h2>언제 관리비인가요?</h2>
          <div className="pair">
            <div><label className="label" htmlFor="m">몇 월분</label><select id="m" defaultValue="1"><option value="1">2027년 1월</option><option>2026년 12월</option></select></div>
            <div><label className="label" htmlFor="d">납부 마감</label><input id="d" type="date" defaultValue="2027-02-28" /></div>
          </div>
          <h2>읽은 내용</h2>
          <dl className="kv"><dt>세대</dt><dd>638세대</dd><dt>평형</dt><dd>59㎡, 84㎡, 114㎡</dd><dt>항목</dt><dd>일반관리비, 청소비, 경비비 등 11개</dd></dl>
        </section>
        <section className="card stack">
          <h2>고쳐야 할 줄 2개</h2>
          <div className="note red"><Icon name="warn" /><div><b>104동 305호</b><br />항목을 더한 금액과 합계가 1,200원 달라요.</div></div>
          <div className="note red"><Icon name="warn" /><div><b>105동 1201호</b><br />같은 세대가 두 번 있어요.</div></div>
          <p className="sub">이 두 세대는 빼고 올립니다. 엑셀에서 고친 뒤 다시 올리면 채워져요.</p>
        </section>
      </div>
      <section className="card">
        <h2>미리 보기</h2>
        <table className="fees after"><thead><tr><th scope="col">세대</th><th scope="col">전용(㎡)</th><th scope="col">합계(원)</th></tr></thead>
          <tbody>{SAMPLE.map((r) => <tr key={r[0] + r[1]}><th scope="row">{r[0]} {r[1]}</th><td>{r[2]}</td><td>{r[3]}</td></tr>)}</tbody></table>
      </section>
      <button className="btn full" onClick={onDone}>638세대에 보이기</button>
    </>
  )
}
