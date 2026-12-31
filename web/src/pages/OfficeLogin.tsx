import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Brand, Icon } from '../components/Icon'
import { ApiError } from '../lib/api'
import { PROVIDERS, finishLogin, hasSession, login, logout, office } from '../lib/office'
import { load, save } from '../lib/storage'

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="top"><Link to="/" aria-label="콕접수 처음 화면"><Brand /></Link></header>
      <main className="lost stack">{children}</main>
    </>
  )
}

function Buttons({ next }: { next: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function start(provider: string) {
    setBusy(true)
    setError('')
    save('next', next, true)
    await login(provider).catch((e: Error) => {
      setError(e.message)
      setBusy(false)
    })
  }
  return (
    <>
      {PROVIDERS.map(([id, label]) => (
        <button key={id} className="btn line full" disabled={busy} onClick={() => start(id)}>{label}</button>
      ))}
      {error && <p className="err" role="alert">{error}</p>}
    </>
  )
}

export function OfficeLogin() {
  const state = useLocation().state as { from?: string; reason?: string } | null
  const outsider = state?.reason === 'NOT_STAFF'
  return (
    <Shell>
      <h1>관리사무소 로그인</h1>
      <p className="sub">관리소장이 초대한 직원만 들어올 수 있어요.</p>
      {outsider && (
        <div className="note red" role="alert">
          <Icon name="warn" />
          <div><b>이 계정은 등록된 직원이 아니에요.</b><br />초대 링크를 받은 계정으로 로그인하거나 관리소장에게 문의해 주세요.</div>
        </div>
      )}
      <Buttons next={state?.from?.startsWith('/office') ? state.from : '/office'} />
      <p className="sub sm">입주민은 로그인하지 않아도 됩니다. <Link className="text" to="/">민원 접수하기</Link></p>
    </Shell>
  )
}

/** 로그인하고 돌아오는 화면 */
export function OfficeAuth() {
  const [params] = useSearchParams()
  const go = useNavigate()
  const [failed, setFailed] = useState(false)
  const once = useRef(false)
  useEffect(() => {
    if (once.current) return
    once.current = true
    const code = params.get('code')
    const next = load('next', '/office', true)
    ;(code ? finishLogin(code) : Promise.resolve(false)).then(
      (ok) => (ok ? go(next.startsWith('/office') ? next : '/office', { replace: true }) : setFailed(true)),
      () => setFailed(true),
    )
  }, [params, go])
  return (
    <Shell>
      {failed ? (
        <>
          <h1>로그인하지 못했어요</h1>
          <p>취소했거나 시간이 지났어요. 다시 시도해 주세요.</p>
          <Link className="btn full" to="/office/login">다시 로그인하기</Link>
        </>
      ) : (
        <p role="status">로그인하는 중…</p>
      )}
    </Shell>
  )
}

/** 초대 링크로 들어온 화면 */
export function OfficeJoin() {
  const code = useParams().code!
  const go = useNavigate()
  const [state, setState] = useState<'checking' | 'login' | 'ready' | 'joining'>('checking')
  const [error, setError] = useState('')
  useEffect(() => {
    hasSession().then((v) => setState(v ? 'ready' : 'login'))
  }, [])
  async function join() {
    setState('joining')
    setError('')
    try {
      await office.join(code)
      go('/office', { replace: true })
    } catch (e) {
      setError((e as ApiError).message)
      setState((e as ApiError).code === 'LOGIN' ? 'login' : 'ready')
    }
  }
  return (
    <Shell>
      <h1>직원 초대를 받았어요</h1>
      {error && <div className="note red" role="alert"><Icon name="warn" /><b>{error}</b></div>}
      {state === 'login' && (
        <>
          <p>앞으로 관리사무소에 들어올 때 쓸 계정으로 로그인해 주세요.</p>
          <Buttons next={`/office/join/${code}`} />
        </>
      )}
      {(state === 'ready' || state === 'joining') && (
        <>
          <p>지금 로그인한 계정으로 들어갑니다.</p>
          <button className="btn full" disabled={state === 'joining'} onClick={join}>{state === 'joining' ? '들어가는 중…' : '관리사무소 들어가기'}</button>
          <button className="btn line full" onClick={() => logout().then(() => setState('login'))}>다른 계정으로 로그인하기</button>
        </>
      )}
    </Shell>
  )
}
