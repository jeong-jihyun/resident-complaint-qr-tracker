import { createContext, useContext, useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useLoad } from '../lib/api'
import { LOGIN_LOST, office, type Me } from '../lib/office'
import { save } from '../lib/storage'
import { useSwipeTabs } from '../lib/swipe'
import { Brand, Icon, type IconName } from './Icon'
import { Failed } from './States'
import { OfficeSkeleton } from './Skeleton'

const MENU: [string, IconName, string][] = [
  ['/office', 'home', '현황'],
  ['/office/reports', 'list', '민원'],
  ['/office/news', 'news', '소식 관리'],
  ['/office/fees', 'fee', '관리비'],
  ['/office/locations', 'qr', '위치 QR'],
  ['/office/staff', 'team', '담당자'],
  ['/office/settings', 'set', '설정'],
]
const MeContext = createContext<Me | null>(null)
export const useMe = () => useContext(MeContext)!
const RefreshContext = createContext(() => {})
/** 단지 이름을 바꾼 뒤 위쪽 이름과 안내판에 바로 보이게 다시 불러온다 */
export const useRefreshMe = () => useContext(RefreshContext)

export function OfficeLayout() {
  const [turn, setTurn] = useState(0)
  const me = useLoad(`office:me:${turn}`, office.me)
  const [last, setLast] = useState<Me>()
  if (me.state === 'ready' && me.data !== last) setLast(me.data)
  const { pathname } = useLocation()
  const out = me.state === 'error' && ['LOGIN', 'NOT_STAFF'].includes(me.error.code)
  // 화면을 보는 중에 로그인이 풀리면 직원 확인을 다시 해서 로그인 화면으로 보낸다
  useEffect(() => {
    const again = () => setTurn((t) => t + 1)
    addEventListener(LOGIN_LOST, again)
    return () => removeEventListener(LOGIN_LOST, again)
  }, [])
  // 직원이 쓰는 기기에서만 입주민 화면에 돌아오는 버튼을 보여 준다. 권한과는 관계없는 표시다
  useEffect(() => { if (out) save('staffDevice', null); else if (me.state === 'ready') save('staffDevice', true) }, [out, me.state])
  // 담당자는 맡은 민원만 본다. 막는 것은 서버가 하고, 여기서는 쓸 수 없는 메뉴를 숨긴다
  const role = (me.state === 'ready' ? me.data : last)?.role
  const menu = role === 'boss' ? MENU : [...MENU.slice(0, 3), MENU[6]]
  // 폰 아래 메뉴는 6개까지만 들어가 담당자는 설정 안에 둔다. 옆으로 밀 때도 건너뛴다
  useSwipeTabs(role ? menu.map(([to]) => to).filter((to) => to !== '/office/staff') : [])
  if (out)
    return <Navigate to="/office/login" replace state={{ from: pathname, reason: me.state === 'error' ? me.error.code : 'LOGIN' }} />
  const who = me.state === 'ready' ? me.data : last
  if (!who) return me.state === 'error' ? <main className="lost"><Failed {...me} /></main> : <OfficeSkeleton />
  if (!menu.some(([to]) => (to === '/office' ? pathname === to : pathname.startsWith(to)))) return <Navigate to="/office" replace />
  const links = menu.map(([to, icon, label]) => (
    <NavLink key={to} to={to} end={to === '/office'}>
      <Icon name={icon} />
      {label}
    </NavLink>
  ))
  return (
    <RefreshContext.Provider value={() => setTurn((t) => t + 1)}>
    <MeContext.Provider value={who}>
      <header className="top">
        <Link className="row" to="/office" aria-label="콕접수 관리사무소 현황">
          <Brand />
          <span className="desk">관리사무소</span>
        </Link>
        <span className="row">
          <span className="sub wide">{who.complex}</span>
          {who.place && <Link className="btn line small" to={`/r/${who.place}`}>입주민 화면 보기</Link>}
        </span>
      </header>
      <div className="office">
        <nav className="side" aria-label="메뉴">
          {links}
          <div className="who">
            <b>{who.name}</b>
            <span className="sub sm">{who.role === 'boss' ? '관리소장' : `담당자 · ${who.job}`}</span>
          </div>
        </nav>
        <main className="main stack">
          <Outlet />
        </main>
        <nav className={`tabs ${menu.length > 5 ? 'six' : ''}`} aria-label="메뉴">
          {links.filter((_, i) => menu.length < 7 || i !== 5)}
        </nav>
      </div>
    </MeContext.Provider>
    </RefreshContext.Provider>
  )
}
