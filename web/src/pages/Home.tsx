import { useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { CATEGORIES } from '../lib/categories'
import { DEMO_LOCATION } from '../lib/paths'

export function Home() {
  const go = useNavigate()
  const { token } = useParams()
  return (
    <>
      <div className="card loc">
        <Icon name="pin" />
        <div>
          <span className="sub sm">{DEMO_LOCATION.complex} · 예시 위치</span>
          <h2>{DEMO_LOCATION.name}</h2>
        </div>
      </div>
      <h1 className="ask">어떤 불편을 알려 주시겠어요?</h1>
      <div className="chips">
        {CATEGORIES.map((c) => (
          <button key={c} className="chip" onClick={() => go(`/r/${token}/new?type=${encodeURIComponent(c)}`)}>
            <Icon name={c} />
            {c}
          </button>
        ))}
      </div>
      <p className="sub">로그인 없이 접수해요. 이름과 연락처는 적지 않아도 됩니다.</p>
    </>
  )
}
