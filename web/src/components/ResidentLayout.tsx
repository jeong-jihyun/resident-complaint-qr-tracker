import { Link, NavLink, Outlet, useMatch, useParams } from 'react-router-dom'
import { Brand, Icon, type IconName } from './Icon'
import { PhotoSlider } from './PhotoSlider'
import { reportPath } from '../lib/paths'

const tabs = (home: string): [string, IconName, string][] => [
  [home, 'home', '접수'],
  ['/my', 'list', '내 민원'],
  ['/guide', 'info', '이용 안내'],
]

export function ResidentLayout() {
  const home = useMatch('/r/:token')
  const adding = useMatch('/r/:token/new')
  const editing = useMatch('/s/:lookup/edit')
  const form = adding || editing
  const token = useParams().token
  return (
    <div className={`resident ${home ? 'home' : ''}`}>
      <header className="top">
        <Link to={token ? `/r/${token}` : reportPath()} aria-label="콕접수 처음 화면">
          <Brand />
        </Link>
      </header>
      <PhotoSlider />
      <main className="pane stack">
        {!form && (
          <nav className="tabs" aria-label="메뉴">
            {tabs(token ? `/r/${token}` : reportPath()).map(([to, icon, label]) => (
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
