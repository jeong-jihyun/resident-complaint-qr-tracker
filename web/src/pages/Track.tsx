import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CopyLink } from '../components/CopyLink'
import { Icon } from '../components/Icon'
import { PhotoGrid, shown } from '../components/PhotoPicker'
import { Failed, Loading, Status } from '../components/States'
import { ApiError, actOnReport, deleteMine, fetchReport, useLoad, when, type Tracked } from '../lib/api'
import { stepOf } from '../lib/progress'
import { reportPath } from '../lib/paths'
import { myTokens, ownerKey, removeMine } from '../lib/storage'

export function Track() {
  const token = useParams().lookup!
  const report = useLoad(`track:${token}`, () => fetchReport(token))
  if (report.state === 'loading') return <Loading what="진행 상황을" />
  if (report.state === 'error')
    return report.error.code === 'REPORT_NOT_FOUND' ? (
      <div className="card stack" role="alert">
        <h1>찾을 수 없는 링크예요</h1>
        <p>주소가 잘렸거나 지워진 민원이에요. 접수할 때 받은 링크를 끝까지 복사했는지 확인해 주세요.</p>
        <Link className="btn full" to={reportPath()}>처음 화면으로</Link>
      </div>
    ) : (
      <Failed {...report} />
    )
  return <Detail key={token} token={token} first={report.data} />
}

function Detail({ token, first }: { token: string; first: Tracked }) {
  const [r, setReport] = useState(first)
  const [memo, setMemo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ask = useRef<HTMLDialogElement>(null)
  const go = useNavigate()
  const mine = myTokens().includes(token)
  const key = ownerKey(token)
  const step = stepOf(r.status)

  async function act(action: 'reopen' | 'demo-complete') {
    setBusy(true)
    setError('')
    try {
      setReport(await actOnReport(token, action, action === 'reopen' ? memo : ''))
      setMemo('')
      scrollTo(0, 0)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '처리하지 못했어요. 다시 시도해 주세요')
    }
    setBusy(false)
  }

  async function remove() {
    ask.current?.close()
    setBusy(true)
    setError('')
    try {
      await deleteMine(token, key!)
      removeMine(token)
      go('/my', { replace: true, state: { deleted: r.no } })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '지우지 못했어요. 다시 시도해 주세요')
      setBusy(false)
    }
  }

  return (
    <>
      {mine && (
        <Link className="btn line small fit" to="/my">
          <Icon name="back" />내 민원
        </Link>
      )}
      <h1>{r.location}</h1>
      <div className="row wrap">
        <Status value={r.status} />
        <span className="sub">접수번호 {r.no}</span>
      </div>
      {step > 0 && (
        <ol className="prog" aria-label="진행 단계">
          {['접수', '담당 배정', '처리 중', '완료'].map((t, i) => (
            <li key={t} className={i < step ? 'on' : ''} aria-current={i === step - 1 ? 'step' : undefined}>{t}</li>
          ))}
        </ol>
      )}
      <div className="card">
        <p className="sub sm">{r.category}</p>
        <p className="body">{r.text}</p>
        {r.photos.length > 0 && <div className="after"><PhotoGrid photos={shown(r.photos)} /></div>}
      </div>
      {r.canCancel && key && (
        <div>
          <div className="row two-btn">
            <Link className="btn line" to={`/s/${token}/edit`}>수정하기</Link>
            <button className="btn line" disabled={busy} onClick={() => ask.current?.showModal()}>삭제하기</button>
          </div>
          <p className="sub sm after">관리사무소가 확인하기 전까지 고치거나 지울 수 있어요.</p>
        </div>
      )}
      <div className="card">
        <h2 className="gap">처리 과정</h2>
        <ol className="timeline">
          {[...r.logs].reverse().map((l) => (
            <li key={l.id}>
              <b>{l.status === '접수됨' && l.memo ? '내용 수정' : l.status}</b>
              <span className="sub sm">{when(l.at)}</span>
              {l.memo && <p>{l.memo}</p>}
              {l.photos.length > 0 && <div className="after"><PhotoGrid photos={shown(l.photos)} /></div>}
            </li>
          ))}
        </ol>
      </div>
      {error && <div className="note red" role="alert"><Icon name="warn" /><b>{error}</b></div>}
      {r.reopenUntil && (
        <div className="card stack">
          <h2>아직 해결되지 않았나요?</h2>
          <p className="sub">{when(r.reopenUntil)}까지 다시 요청할 수 있어요. 지금까지의 기록이 그대로 이어집니다.</p>
          <div>
            <label className="label" htmlFor="memo">남은 문제 <small>선택</small></label>
            <input id="memo" type="text" maxLength={200} value={memo} placeholder="예: 다시 꺼졌어요" autoComplete="off" onChange={(e) => setMemo(e.target.value)} />
          </div>
          <button className="btn line full" disabled={busy} onClick={() => act('reopen')}>{busy ? '보내는 중…' : '다시 요청하기'}</button>
        </div>
      )}
      {r.status === '완료' && !r.reopenUntil && <p className="sub">완료된 지 7일이 지났어요. 문제가 남아 있으면 새로 접수해 주세요.</p>}
      <CopyLink token={token} />
      {r.demo && ['접수됨', '재검토 요청'].includes(r.status) && (
        <div className="card stack">
          <h2>검수용</h2>
          <p className="sub">관리사무소 화면은 4단계에서 만듭니다. 그 전에 완료된 모습과 다시 요청을 볼 수 있게 예시로 완료 처리합니다.</p>
          <button className="btn line full" disabled={busy} onClick={() => act('demo-complete')}>{busy ? '처리하는 중…' : '예시로 완료 처리해 보기'}</button>
        </div>
      )}
      <dialog ref={ask} aria-labelledby="ask-title">
        <div className="stack">
          <h2 id="ask-title">이 민원을 지울까요?</h2>
          <p>적은 내용과 사진이 모두 지워지고 되돌릴 수 없어요. 조회 링크도 열리지 않습니다.</p>
          <button className="btn danger full" onClick={remove}>삭제하기</button>
          <button className="btn line full" onClick={() => ask.current?.close()}>그대로 두기</button>
        </div>
      </dialog>
    </>
  )
}
