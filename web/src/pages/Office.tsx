import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMe } from '../components/OfficeLayout'
import { ReportCard } from '../components/ReportCard'
import { Failed, Loading } from '../components/States'
import { call, useLoad } from '../lib/api'
import { CATEGORIES } from '../lib/categories'
import { logout, office } from '../lib/office'

export function Dashboard() {
  const me = useMe()
  const go = useNavigate()
  const load = useLoad('office:list', office.reports)
  if (load.state === 'loading') return <Loading what="민원을" />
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
      <h1>{me.role === 'boss' ? '오늘 먼저 볼 민원' : `${me.name}님이 맡은 민원`}</h1>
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

export function Locations() {
  return (
    <>
      <h1>위치 QR</h1>
      <div className="card empty">자주 민원이 나오는 곳부터 QR을 붙여 보세요. 만들기와 인쇄는 5단계에서 열립니다.</div>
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
          <dt>개발 단계</dt><dd>4단계 / 6단계</dd>
        </dl>
      </div>
      {me.role === 'boss' && <p className="sub sm">유형별 목표 시간, 단지 정보, 개인정보 보관 기간은 5단계에서 바꿀 수 있어요.</p>}
    </>
  )
}
