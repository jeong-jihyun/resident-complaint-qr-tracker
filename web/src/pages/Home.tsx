import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Failed, UnknownQr } from '../components/States'
import { HomeSkeleton } from '../components/Skeleton'
import { usePlace } from '../lib/api'
import { TopNotice } from './News'
import { CATEGORIES } from '../lib/categories'
import { save } from '../lib/storage'

export function Home() {
  const go = useNavigate()
  const token = useParams().token!
  const place = usePlace(token)
  const ready = place.state === 'ready'
  useEffect(() => {
    if (ready) save('last', token)
  }, [ready, token])

  if (place.state === 'loading') return <HomeSkeleton />
  if (place.state === 'error') return place.error.code === 'LOCATION_NOT_FOUND' ? <UnknownQr /> : <Failed {...place} />
  return (
    <>
      <div className="card loc">
        <Icon name="pin" />
        <div>
          <span className="sub sm">
            {place.data.complex}
            {place.data.demo && ' · 예시 위치'}
          </span>
          <h2>{place.data.name}</h2>
        </div>
      </div>
      <TopNotice token={token} />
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
