import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useMe } from '../components/OfficeLayout'
import { PhotoGrid, PhotoPicker, shown, type Photo } from '../components/PhotoPicker'
import { Late, ReportCard } from '../components/ReportCard'
import { Failed, Status } from '../components/States'
import { DetailSkeleton, ReportsSkeleton } from '../components/Skeleton'
import { ago, useLoad, when, type ApiError } from '../lib/api'
import { office, type Detail, type Member, type Row } from '../lib/office'
import { NEXT, needsMemo, toward } from '../lib/progress'

const FILTERS: Record<string, (r: Row) => boolean> = {
  '진행 중': (r) => r.open,
  미배정: (r) => r.open && !r.assignee,
  '목표 넘음': (r) => r.late,
  완료: (r) => r.status === '완료',
  전체: () => true,
}

const MAIL = { wait: '보내는 중', sent: '보냄', fail: '보내지 못함', skip: '보내지 않음', test: '점검용이라 보내지 않음' }
const mailText = (d: Detail) => (d.erased ? '보관 기간이 지나 지움' : !d.email ? '신청 안 함' : d.mail ? `${d.mail.kind === '접수됨' ? '접수' : d.mail.kind} 안내 ${MAIL[d.mail.state]}` : '신청함')

export function Reports() {
  const me = useMe()
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const [version, setVersion] = useState(0)
  const [notice, setNotice] = useState('')
  const [q, setQ] = useState('')
  const load = useLoad(`office:list:${version}`, office.reports)
  const [last, setLast] = useState<Row[]>()
  if (load.state === 'ready' && load.data !== last) setLast(load.data)
  const all = load.state === 'ready' ? load.data : last

  if (!all) return load.state === 'error' ? <Failed {...load} /> : <ReportsSkeleton open={!!id} />
  const f = FILTERS[params.get('f') ?? ''] ? params.get('f')! : '진행 중'
  const word = q.trim()
  const rows = all.filter(FILTERS[f]).filter((r) => !word || `${r.location} ${r.text} ${r.no}`.includes(word))
  const current = all.find((r) => r.id === id)
  const query = `?f=${encodeURIComponent(f)}`
  return (
    <div className={`split ${id ? 'open' : ''}`}>
      <section className="list stack">
        <div className="row between">
          <h1>민원</h1>
          <button className="btn line small" onClick={() => setVersion(version + 1)}>새로 불러오기</button>
        </div>
        <input type="search" aria-label="민원 검색" placeholder="위치, 내용, 접수번호 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="pills" role="group" aria-label="보기">
          {Object.keys(FILTERS).filter((k) => me.role === 'boss' || k !== '미배정').map((k) => (
            <button key={k} className="pill" aria-pressed={k === f} onClick={() => setParams({ f: k }, { replace: true })}>{k}</button>
          ))}
        </div>
        {rows.map((r) => <ReportCard key={r.id} r={r} to={`/office/reports/${r.id}${query}`} selected={r.id === id} />)}
        {!rows.length && <div className="card empty">조건에 맞는 민원이 없어요.</div>}
      </section>
      <section className="detail">
        {!id && <div className="card empty">왼쪽에서 민원을 고르면 내용이 보여요.</div>}
        {id && !current && (
          <div className="card stack">
            <p>찾을 수 없는 민원이에요. 입주민이 지웠거나 다른 담당자에게 넘어갔어요.</p>
            <Link className="btn line full" to={`/office/reports${query}`}>목록으로</Link>
          </div>
        )}
        {current && (
          <Panel key={`${current.id}`} row={current} version={version} back={`/office/reports${query}`} notice={notice}
            onChange={(text) => { setNotice(text); setVersion(version + 1); scrollTo(0, 0) }} />
        )}
      </section>
    </div>
  )
}

function Panel({ row, version, back, notice, onChange }: { row: Row; version: number; back: string; notice: string; onChange: (notice: string) => void }) {
  const me = useMe()
  const load = useLoad(`office:report:${row.id}:${version}`, () => office.report(row.id))
  const [last, setLast] = useState<Detail>()
  if (load.state === 'ready' && load.data !== last) setLast(load.data)
  const d = load.state === 'ready' ? load.data : last
  return (
    <div className="stack">
      <Link className="btn line small fit back" to={back}><Icon name="back" />목록</Link>
      {notice && <div className="note" role="status"><Icon name="ok" />{notice}</div>}
      <div className="row wrap">
        {row.late && <Late hours={row.due} />}
        <Status value={row.status} />
        <span className="sub sm">{row.no}</span>
      </div>
      <h1>{row.location}</h1>
      {!d && (load.state === 'error' ? <Failed {...load} /> : <DetailSkeleton />)}
      {d && (
        <div className="dg">
          <div className="stack">
            <div className="card">
              <p className="body">{row.text}</p>
              {d.photos.length > 0 && <div className="after"><PhotoGrid photos={shown(d.photos)} /></div>}
              <dl className="kv after">
                <dt>유형</dt><dd>{row.category}</dd>
                <dt>접수</dt><dd>{when(row.createdAt)} ({ago(row.createdAt)})</dd>
                <dt>동·호수</dt><dd>{d.unit ?? (d.erased ? '보관 기간이 지나 지움' : '적지 않음')}</dd>
                <dt>이메일 안내</dt><dd>{mailText(d)}</dd>
              </dl>
            </div>
            {row.repeat > 2 && (
              <div className="note orange">
                <Icon name="info" />
                <div><b>30일 안에 같은 위치에서 {row.repeat}번째 {row.category} 민원이에요.</b><br />근본 원인을 함께 확인해 보세요.</div>
              </div>
            )}
            <div className="card hist">
              <h2 className="gap">변경 기록</h2>
              <ol className="timeline">
                {[...d.logs].reverse().map((l) => (
                  <li key={l.id}>
                    <b>{l.status}</b>
                    <span className="sub sm">{when(l.at)} · {l.by}</span>
                    {l.memo && <p>{l.memo}</p>}
                    {l.photos.length > 0 && <div className="after"><PhotoGrid photos={shown(l.photos)} /></div>}
                  </li>
                ))}
              </ol>
            </div>
          </div>
          <div className="stack act">
            {me.role === 'boss' && row.open && <Assign key={`a${row.assignee?.id}`} row={row} onChange={onChange} />}
            {NEXT[row.status] && <ChangeStatus key={row.status} row={row} onChange={onChange} />}
            <Memo id={row.id} first={d.memo} />
          </div>
        </div>
      )}
    </div>
  )
}

const useAction = () => {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (job: () => Promise<unknown>, after: () => void) => {
    setBusy(true)
    setError('')
    try {
      await job()
      after()
    } catch (e) {
      setError((e as ApiError).message)
    }
    setBusy(false)
  }
  return { busy, error, setError, run }
}

function Assign({ row, onChange }: { row: Row; onChange: (n: string) => void }) {
  const staff = useLoad('office:staff', office.staff)
  const { busy, error, run } = useAction()
  const people: Member[] = staff.state === 'ready' ? staff.data.filter((s) => s.active) : []
  // 추천만 하고, 배정은 사람이 누른다
  const hint = people.find((s) => s.role === 'worker' && s.categories.includes(row.category))
  const [pick, setPick] = useState('')
  const value = pick || row.assignee?.id || hint?.id || ''
  const name = people.find((s) => s.id === value)?.name
  if (staff.state === 'error') return <Failed {...staff} />
  return (
    <div className="card">
      <label className="label" htmlFor="assignee">담당자 {!row.assignee && hint && <small>추천: {hint.name} ({hint.job})</small>}</label>
      <div className="row after">
        <select id="assignee" value={value} disabled={staff.state === 'loading' || busy} onChange={(e) => setPick(e.target.value)}>
          <option value="" disabled>{staff.state === 'loading' ? '불러오는 중…' : '고르기'}</option>
          {people.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.job})</option>)}
        </select>
        <button className={`btn ${row.assignee ? 'line' : ''}`} disabled={busy || !value || value === row.assignee?.id}
          onClick={() => run(() => office.assign(row.id, value, row.status), () => onChange(`${name}님에게 배정했어요.`))}>
          {busy ? '저장 중…' : row.assignee ? '바꾸기' : '배정'}
        </button>
      </div>
      {error && <p className="err" role="alert">{error}</p>}
    </div>
  )
}

function ChangeStatus({ row, onChange }: { row: Row; onChange: (n: string) => void }) {
  const [to, setTo] = useState('')
  const [memo, setMemo] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const { busy, error, setError, run } = useAction()
  function submit() {
    if (needsMemo(to) && !memo.trim()) return setError('입주민이 이유를 알 수 있게 한 줄 적어 주세요')
    void run(
      () => office.status({ id: row.id, from: row.status, to, memo: memo.trim(), photos: photos.flatMap((p) => p.blob ?? []) }),
      () => {
        photos.forEach((p) => URL.revokeObjectURL(p.url))
        onChange(`${toward(to)} 바꿨어요. 입주민의 조회 링크에 바로 보입니다.`)
      },
    )
  }
  return (
    <>
      <div className="card stack">
        <h2>상태 바꾸기</h2>
        <div className="pills" role="group" aria-label="바꿀 상태">
          {NEXT[row.status].map((s) => <button key={s} className="pill" aria-pressed={s === to} disabled={busy} onClick={() => { setTo(s); setError('') }}>{s}</button>)}
        </div>
        <div>
          <label className="label" htmlFor="notice">입주민에게 보일 안내 <small>{needsMemo(to) ? '꼭 적어 주세요' : '선택'}</small></label>
          <textarea id="notice" className="short" maxLength={200} value={memo} placeholder="예: 부품을 교체했어요" aria-invalid={!!error && needsMemo(to) && !memo.trim()} onChange={(e) => { setMemo(e.target.value); setError('') }} />
        </div>
        <PhotoPicker plain title="처리 사진" note="입주민도 볼 수 있어요. 얼굴이나 집 안이 보이지 않게 찍어 주세요." photos={photos} onChange={setPhotos} />
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn full" disabled={!to || busy} onClick={submit}>{busy ? '저장하는 중…' : to ? `${toward(to)} 저장` : '바꿀 상태를 골라 주세요'}</button>
      </div>
    </>
  )
}

function Memo({ id, first }: { id: string; first: string }) {
  const [memo, setMemo] = useState(first)
  const [saved, setSaved] = useState(first)
  const { busy, error, run } = useAction()
  return (
    <div className="card">
      <label className="label" htmlFor="memo">내부 메모 <small>직원만 볼 수 있어요</small></label>
      <textarea id="memo" className="short" maxLength={1000} value={memo} onChange={(e) => setMemo(e.target.value)} />
      <button className="btn line small after" disabled={busy || memo.trim() === saved.trim()} onClick={() => run(() => office.memo(id, memo), () => setSaved(memo))}>
        {busy ? '저장 중…' : memo.trim() === saved.trim() && saved ? '저장됨' : '메모 저장'}
      </button>
      {error && <p className="err" role="alert">{error}</p>}
    </div>
  )
}
