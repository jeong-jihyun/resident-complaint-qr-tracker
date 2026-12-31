import { useEffect, useState } from 'react'
import { CATEGORIES } from '../lib/categories'

const Empty = ({ children }: { children: React.ReactNode }) => <div className="card empty">{children}</div>

export function Dashboard() {
  return (
    <>
      <h1>오늘 먼저 볼 민원</h1>
      <div className="tiles">
        {['목표 시간 넘음', '담당자 없음', '처리 중', '최근 완료'].map((t) => (
          <div className="tile" key={t}>
            <b>–</b>
            <span>{t}</span>
          </div>
        ))}
      </div>
      <div className="two">
        <section>
          <h2>처리할 순서</h2>
          <Empty>접수된 민원은 4단계에서 직원 로그인을 만든 뒤 여기에 보입니다.</Empty>
        </section>
        <section className="card">
          <h2>유형별 접수</h2>
          {CATEGORIES.map((c) => (
            <div className="row between line-row" key={c}>
              <span>{c}</span>
              <b>–</b>
            </div>
          ))}
        </section>
      </div>
    </>
  )
}

export function Reports() {
  return (
    <div className="split">
      <section className="stack">
        <h1>민원</h1>
        <Empty>QR로 들어온 민원은 개인정보가 있어, 4단계에서 직원 로그인을 만든 뒤 여기에 보입니다.</Empty>
      </section>
      <section className="detail">
        <Empty>민원을 고르면 내용이 여기에 보여요.</Empty>
      </section>
    </div>
  )
}

export function Locations() {
  return (
    <>
      <h1>위치 QR</h1>
      <Empty>자주 민원이 나오는 곳부터 QR을 붙여 보세요. 만들기는 5단계에서 열립니다.</Empty>
    </>
  )
}

export function Staff() {
  return (
    <>
      <h1>담당자</h1>
      <Empty>유형별 담당자를 정하면 새 민원에 알맞은 사람을 추천합니다. 4단계에서 열립니다.</Empty>
    </>
  )
}

export function Settings() {
  const [server, setServer] = useState('확인 중…')
  useEffect(() => {
    const stop = new AbortController()
    fetch('/api/health', { signal: stop.signal })
      .then((r) => r.json())
      .then((d: { ok?: boolean }) => setServer(d.ok ? '정상' : '응답 이상'))
      .catch(() => stop.signal.aborted || setServer('연결 안 됨'))
    return () => stop.abort()
  }, [])
  return (
    <>
      <h1>설정</h1>
      <div className="card">
        <h2>서비스 상태</h2>
        <dl className="kv after">
          <dt>화면</dt><dd>정상</dd>
          <dt>서버와 저장소</dt><dd aria-live="polite">{server}</dd>
          <dt>개발 단계</dt><dd>3단계 / 6단계</dd>
        </dl>
      </div>
    </>
  )
}
