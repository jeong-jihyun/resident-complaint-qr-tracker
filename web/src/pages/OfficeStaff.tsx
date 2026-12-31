import { useRef, useState } from 'react'
import { CopyButton } from '../components/CopyLink'
import { Failed } from '../components/States'
import { StaffSkeleton } from '../components/Skeleton'
import { useLoad, type ApiError } from '../lib/api'
import { CATEGORIES } from '../lib/categories'
import { office, type Member } from '../lib/office'

type Draft = Pick<Member, 'name' | 'job' | 'categories' | 'hours' | 'active'> & { id?: string; me?: boolean }
const blank: Draft = { name: '', job: '', categories: [], hours: '평일 09:00~18:00', active: true }

export function Staff() {
  const [version, setVersion] = useState(0)
  const load = useLoad(`office:staff:${version}`, office.staff)
  const [draft, setDraft] = useState<Draft>(blank)
  const [turn, setTurn] = useState(0)
  const [invite, setInvite] = useState<{ name: string; url: string }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const editor = useRef<HTMLDialogElement>(null)
  const link = useRef<HTMLDialogElement>(null)

  const open = (d: Draft) => {
    setDraft(d)
    setTurn(turn + 1)
    editor.current?.showModal()
  }
  async function makeInvite(m: Member) {
    setBusy(m.id)
    setError('')
    try {
      const { code } = await office.invite(m.id)
      setInvite({ name: m.name, url: `${location.origin}/office/join/${code}` })
      link.current?.showModal()
    } catch (e) {
      setError((e as ApiError).message)
    }
    setBusy('')
  }

  return (
    <>
      <div className="row between wrap">
        <h1>담당자</h1>
        <button className="btn small" onClick={() => open(blank)}>담당자 추가</button>
      </div>
      <p className="sub">민원이 들어오면 유형에 맞는 담당자를 추천합니다. 배정은 사람이 확인하고 누릅니다.</p>
      {error && <p className="err" role="alert">{error}</p>}
      {load.state === 'loading' && <StaffSkeleton />}
      {load.state === 'error' && <Failed {...load} />}
      {load.state === 'ready' && (
        <div className="cards">
          {load.data.map((s) => (
            <article className={`card ${s.active ? '' : 'off'}`} key={s.id}>
              <div className="row between">
                <h2>{s.name}</h2>
                <span className={`tag ${s.active && s.joined ? 'done' : ''}`}>{!s.active ? '사용 중지' : s.joined ? '들어옴' : '초대 전'}</span>
              </div>
              <dl className="kv after">
                <dt>하는 일</dt><dd>{s.job}</dd>
                <dt>맡는 유형</dt><dd>{s.categories.join(', ') || '없음'}</dd>
                <dt>근무</dt><dd>{s.hours || '적지 않음'}</dd>
              </dl>
              <div className="row two-btn after">
                <button className="btn line small" onClick={() => open(s)}>고치기</button>
                {s.active && !s.joined && <button className="btn line small" disabled={busy === s.id} onClick={() => makeInvite(s)}>{busy === s.id ? '만드는 중…' : '초대 링크'}</button>}
              </div>
            </article>
          ))}
        </div>
      )}
      <dialog ref={editor} aria-labelledby="staff-title">
        <Editor key={turn} first={draft} onClose={() => editor.current?.close()} onSaved={() => { editor.current?.close(); setVersion(version + 1) }} />
      </dialog>
      <dialog ref={link} aria-labelledby="invite-title">
        {invite && (
          <div className="stack">
            <h2 id="invite-title">{invite.name}님 초대 링크</h2>
            <p>이 링크를 {invite.name}님에게만 보내 주세요. 한 번만 쓸 수 있고 7일 뒤에 닫힙니다.</p>
            <CopyButton url={invite.url} label="초대 링크 복사" />
            <p className="sub sm">새로 만들면 앞의 링크는 쓸 수 없게 됩니다.</p>
            <button className="btn full" onClick={() => link.current?.close()}>닫기</button>
          </div>
        )}
      </dialog>
    </>
  )
}

function Editor({ first, onClose, onSaved }: { first: Draft; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState(first)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (patch: Partial<Draft>) => { setD({ ...d, ...patch }); setError('') }
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!d.name.trim() || !d.job.trim()) return setError('이름과 하는 일을 적어 주세요')
    setBusy(true)
    try {
      await office.saveStaff({ id: d.id, name: d.name, job: d.job, categories: d.categories, hours: d.hours, active: d.active })
      onSaved()
    } catch (x) {
      setError((x as ApiError).message)
      setBusy(false)
    }
  }
  return (
    <form className="stack" onSubmit={save} noValidate>
      <h2 id="staff-title">{first.id ? '담당자 고치기' : '담당자 추가'}</h2>
      <div><label className="label" htmlFor="s-name">이름</label><input id="s-name" type="text" maxLength={20} value={d.name} autoComplete="off" onChange={(e) => set({ name: e.target.value })} /></div>
      <div><label className="label" htmlFor="s-job">하는 일</label><input id="s-job" type="text" maxLength={20} value={d.job} placeholder="예: 설비" autoComplete="off" onChange={(e) => set({ job: e.target.value })} /></div>
      <fieldset className="pick">
        <legend className="label">맡는 유형 <small>추천에 쓰여요</small></legend>
        {CATEGORIES.map((c) => (
          <label key={c}>
            <input type="checkbox" checked={d.categories.includes(c)} onChange={(e) => set({ categories: e.target.checked ? [...d.categories, c] : d.categories.filter((x) => x !== c) })} />
            {c}
          </label>
        ))}
      </fieldset>
      <div><label className="label" htmlFor="s-hours">근무 시간</label><input id="s-hours" type="text" maxLength={40} value={d.hours} autoComplete="off" onChange={(e) => set({ hours: e.target.value })} /></div>
      {first.id && !first.me && (
        <label className="check">
          <input type="checkbox" checked={!d.active} onChange={(e) => set({ active: !e.target.checked })} />
          <span><b>사용 중지</b><br /><span className="sub sm">들어올 수 없게 되고, 맡은 민원은 담당자 없음으로 돌아가요.</span></span>
        </label>
      )}
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn full" disabled={busy}>{busy ? '저장하는 중…' : '저장'}</button>
      <button type="button" className="btn line full" onClick={onClose}>닫기</button>
    </form>
  )
}
