import { Link, NavLink, Outlet, useMatch } from 'react-router-dom'
import { Brand, Icon, type IconName } from './Icon'
import { PhotoSlider } from './PhotoSlider'
import { DEMO_PATH } from '../lib/paths'

const TABS: [string, IconName, string][] = [
  [DEMO_PATH, 'home', '접수'],
  ['/my', 'list', '내 민원'],
  ['/guide', 'info', '이용 안내'],
]

export function ResidentLayout() {
  const home = useMatch('/r/:token')
  const form = useMatch('/r/:token/new')
  return (
    <div className={`resident ${home ? 'home' : ''}`}>
      <header className="top">
        <Link to={DEMO_PATH} aria-label="콕접수 처음 화면">
          <Brand />
        </Link>
      </header>
      <PhotoSlider />
      <main className="pane stack">
        {!form && (
          <nav className="tabs" aria-label="메뉴">
            {TABS.map(([to, icon, label]) => (
              <NavLink key={to} to={to} end>
                <Icon name={icon} />
                {label}
              </NavLink>
            ))}
          </nav>
        )}
        <Outlet />
      </main>
    </div>
  )
}
