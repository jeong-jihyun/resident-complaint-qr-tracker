import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useMe, useRefreshMe } from '../components/OfficeLayout'
import { ReportCard } from '../components/ReportCard'
import { Failed } from '../components/States'
import { DashboardSkeleton, SettingsSkeleton } from '../components/Skeleton'
import { call, useLoad, when, type ApiError } from '../lib/api'
import { CATEGORIES } from '../lib/categories'
import { logout, office, type Setup } from '../lib/office'

export function Dashboard() {
  const me = useMe()
  const go = useNavigate()
  const load = useLoad('office:list', office.reports)
  const title = me.role === 'boss' ? '오늘 먼저 볼 민원' : `${me.name}님이 맡은 민원`
  if (load.state === 'loading') return <DashboardSkeleton title={title} />
  if (load.state === 'error') return <Failed {...load} />
  const all = load.data
  const open = all.filter((r) => r.open)
  const tiles: [string, number, string, boolean?][] = [
    ['목표 시간 넘음', open.filter((r) => r.late).length, '목표 넘음', true],
    me.role === 'boss' ? ['담당자 없음', open.filter((r) => !r.assignee).length, '미배정'] : ['새로 배정', open.filter((r) => r.status === '배정됨').length, '진행 중'],
    ['처리 중', open.filter((r) => r.status === '처리 중').length, '진행 중'],
    ['최근 완료', all.filter((r) => r.status === '완료').length, '완료'],
  ]
  const most = Math.max(1, ...CATEGORIES.map((c) => all.filter((r) => r.category === c).length))
  return (
    <>
      <h1>{title}</h1>
      <div className="tiles">
        {tiles.map(([title, n, filter, hot]) => (
          <button className={`tile ${hot && n ? 'hot' : ''}`} key={title} onClick={() => go(`/office/reports?f=${encodeURIComponent(filter)}`)}>
            <b>{n}건</b>
            <span>{title}</span>
          </button>
        ))}
      </div>
      <div className="two">
        <section>
          <h2>처리할 순서</h2>
          <div className="stack">
            {open.slice(0, 5).map((r) => <ReportCard key={r.id} r={r} to={`/office/reports/${r.id}`} />)}
            {!open.length && <div className="card empty">남은 민원이 없어요.</div>}
          </div>
        </section>
        <section className="card">
          <h2>유형별 접수</h2>
          {CATEGORIES.map((c) => {
            const n = all.filter((r) => r.category === c).length
            return (
              <div className="hbar" key={c}>
                <span>{c}</span>
                <i style={{ width: `${(n / most) * 100}%` }} />
                <span>{n}건</span>
              </div>
            )
          })}
          <p className="sub sm after">진행 중인 민원과 최근 90일 안에 접수한 민원이에요.</p>
        </section>
      </div>
    </>
  )
}

export function Settings() {
  const me = useMe()
  const go = useNavigate()
  const [server, setServer] = useState('확인 중…')
  useEffect(() => {
    call<{ ok?: boolean }>('/health').then((d) => setServer(d.ok ? '정상' : '응답 이상'), () => setServer('연결 안 됨'))
  }, [])
  return (
    <>
      <h1>설정</h1>
      {me.role === 'boss' && <Link className="card strip only-phone" to="/office/staff"><Icon name="team" /><b>담당자 관리</b><Icon name="next" /></Link>}
      {me.role === 'boss' && <ComplexSettings />}
      <div className="two even">
        <div className="card">
          <h2>내 계정</h2>
          <dl className="kv after">
            <dt>이름</dt><dd>{me.name}</dd>
            <dt>하는 일</dt><dd>{me.job}</dd>
            <dt>단지</dt><dd>{me.complex}</dd>
          </dl>
          <button className="btn line full after" onClick={() => logout().then(() => go('/office/login', { replace: true }))}>로그아웃</button>
        </div>
        <div className="card">
          <h2>서비스 상태</h2>
          <dl className="kv after">
            <dt>서버와 저장소</dt><dd aria-live="polite">{server}</dd>
            <dt>개발 단계</dt><dd>8단계 / 8단계</dd>
          </dl>
        </div>
      </div>
    </>
  )
}

function ComplexSettings() {
  const load = useLoad('office:settings', office.settings)
  if (load.state === 'loading') return <SettingsSkeleton />
  if (load.state === 'error') return <Failed {...load} />
  return <ComplexForm first={load.data} />
}

function ComplexForm({ first }: { first: Setup }) {
  const [d, setD] = useState({ ...first, households: String(first.households ?? ''), due: Object.fromEntries(CATEGORIES.map((c) => [c, String(first.due[c])])) })
  const refresh = useRefreshMe()
  const [state, setState] = useState<'' | 'saving' | 'saved'>('')
  const [error, setError] = useState('')
  const set = (patch: Partial<typeof d>) => {
    setD({ ...d, ...patch })
    setState('')
    setError('')
  }
  const inRange = (v: string, max: number) => /^\d+$/.test(v) && +v >= 1 && +v <= max
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const wrong = CATEGORIES.find((c) => !inRange(d.due[c], 720))
    if (wrong) return setError(`${wrong} 목표 시간은 1부터 720까지 적어 주세요`)
    if (!d.name.trim()) return setError('단지 이름을 적어 주세요')
    if (d.households && !inRange(d.households, 99999)) return setError('세대 수는 1부터 99999까지 적어 주세요')
    setState('saving')
    try {
      await office.saveSettings({ name: d.name, hours: d.hours, keep: d.keep, households: d.households ? +d.households : null, due: Object.fromEntries(CATEGORIES.map((c) => [c, +d.due[c]])) })
      setState('saved')
      refresh()
    } catch (x) {
      setError((x as ApiError).message)
      setState('')
    }
  }
  return (
    <form className="stack" onSubmit={submit} noValidate>
      <div className="two even">
        <div className="card">
          <h2>유형별 목표 시간</h2>
          <p className="sub gap">넘기면 관리사무소 화면 맨 위에 표시돼요. 입주민에게는 보이지 않습니다.</p>
          {CATEGORIES.map((c) => (
            <div className="row between due" key={c}>
              <label htmlFor={`due-${c}`}>{c}</label>
              <span className="row"><input id={`due-${c}`} type="text" inputMode="numeric" maxLength={3} value={d.due[c]} onChange={(e) => set({ due: { ...d.due, [c]: e.target.value } })} />시간</span>
            </div>
          ))}
        </div>
        <div className="card stack">
          <h2>단지</h2>
          <div><label className="label" htmlFor="c-name">이름</label><input id="c-name" type="text" maxLength={40} value={d.name} onChange={(e) => set({ name: e.target.value })} /></div>
          <div><label className="label" htmlFor="c-house">세대 수 <small>선택</small></label><input id="c-house" type="text" inputMode="numeric" maxLength={5} value={d.households} onChange={(e) => set({ households: e.target.value })} /></div>
          <div><label className="label" htmlFor="c-hours">근무 시간</label><input id="c-hours" type="text" maxLength={40} value={d.hours} onChange={(e) => set({ hours: e.target.value })} /></div>
          <div>
            <label className="label" htmlFor="c-keep">개인정보 보관 <small>완료한 뒤</small></label>
            <select id="c-keep" value={d.keep} onChange={(e) => set({ keep: +e.target.value })}>
              {[30, 90, 180].map((n) => <option key={n} value={n}>{n}일 뒤 지우기</option>)}
            </select>
            <p className="sub sm after">날마다 새벽에 동·호수, 이메일, 사진을 저절로 지워요. 민원 글과 처리 기록은 남습니다.</p>
            <p className="sub sm after">{first.cleanedAt ? `마지막 확인: ${when(first.cleanedAt)}, ${first.cleaned ? `${first.cleaned}건 지움` : '지울 것 없음'}` : '아직 확인한 적이 없어요. 내일 새벽에 처음 확인합니다.'}</p>
          </div>
        </div>
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn full" disabled={state === 'saving'} aria-live="polite">{state === 'saving' ? '저장하는 중…' : state === 'saved' ? '저장했어요' : '설정 저장'}</button>
    </form>
  )
}
