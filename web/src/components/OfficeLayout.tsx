import { Link, NavLink, Outlet } from 'react-router-dom'
import { Brand, Icon, type IconName } from './Icon'

const MENU: [string, IconName, string][] = [
  ['/office', 'home', '현황'],
  ['/office/reports', 'list', '민원'],
  ['/office/locations', 'qr', '위치 QR'],
  ['/office/staff', 'team', '담당자'],
  ['/office/settings', 'set', '설정'],
]

export function OfficeLayout() {
  const links = MENU.map(([to, icon, label]) => (
    <NavLink key={to} to={to} end={to === '/office'}>
      <Icon name={icon} />
      {label}
    </NavLink>
  ))
  return (
    <>
      <header className="top">
        <Link to="/office" aria-label="콕접수 관리사무소 현황">
          <Brand />
        </Link>
        <span className="sub">관리사무소</span>
      </header>
      <div className="office">
        <nav className="side" aria-label="메뉴">
          {links}
        </nav>
        <main className="main stack">
          <Outlet />
        </main>
        <nav className="tabs" aria-label="메뉴">
          {links}
        </nav>
      </div>
    </>
  )
}
