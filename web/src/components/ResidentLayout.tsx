import { Link, NavLink, Outlet, useMatch, useParams } from 'react-router-dom'
import { Brand, Icon, type IconName } from './Icon'
import { PhotoSlider } from './PhotoSlider'
import { reportPath } from '../lib/paths'
import { load } from '../lib/storage'
import { useSwipeTabs } from '../lib/swipe'

const tabs = (home: string): [string, IconName, string][] => [
  [home, 'home', '접수'],
  ['/news', 'news', '소식'],
  ['/mart', 'cart', '마트'],
  ['/fee', 'fee', '관리비'],
  ['/my', 'list', '내 민원'],
  ['/guide', 'info', '이용 안내'],
]

export function ResidentLayout() {
  const home = useMatch('/r/:token')
  const adding = useMatch('/r/:token/new')
  const editing = useMatch('/s/:lookup/edit')
  const sending = useMatch('/mart/send')
  const form = adding || editing || sending
  const token = useParams().token
  const home2 = token ? `/r/${token}` : reportPath()
  useSwipeTabs(tabs(home2).map(([to]) => to))
  return (
    <div className={`resident ${home ? 'home' : ''}`}>
      <header className="top">
        <Link to={token ? `/r/${token}` : reportPath()} aria-label="콕접수 처음 화면">
          <Brand />
        </Link>
        {load('staffDevice', false) && <Link className="btn line small" to="/office">관리사무소로</Link>}
      </header>
      <PhotoSlider />
      <main className="pane stack">
        {!form && (
          <nav className="tabs six" aria-label="메뉴">
            {tabs(home2).map(([to, icon, label]) => (
              <NavLink key={to} to={to} end={to === home2}>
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
