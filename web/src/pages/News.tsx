import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { FlyerViewer } from '../components/FlyerViewer'
import { Icon } from '../components/Icon'
import { PhotoGrid } from '../components/PhotoPicker'
import { NewsForm } from '../components/NewsForm'
import { Img, ItemsSkeleton } from '../components/Skeleton'
import { Failed, UnknownQr } from '../components/States'
import type { Loaded } from '../lib/api'
import { dayText, nameOf, saleText, timeText, useNews, type News as Item } from '../lib/news'

const KIND_CLASS: Record<string, string> = { 공지: 'work', 반상회: 'done', 행사: 'hold', 마트: '' }
export const KindTag = ({ n }: { n: Item }) => <span className={`tag ${KIND_CLASS[n.kind]}`}>{n.kind === '마트' ? '광고' : n.kind}</span>

/** 불러오는 중과 실패를 한 모양으로 */
function Waiting({ load }: { load: Loaded<Item[]> }) {
  if (load.state === 'error') return load.error.code === 'LOCATION_NOT_FOUND' ? <UnknownQr /> : <Failed {...load} />
  return load.state === 'loading' ? <ItemsSkeleton /> : null
}

/** 첫 화면에 한 줄로 보이는 중요한 공지 */
export function TopNotice({ token }: { token: string }) {
  const load = useNews(token)
  const n = load.state === 'ready' ? load.data.find((x) => x.kind !== '마트' && x.top) : undefined
  return n ? <Link className="card strip" to={`/news/${n.id}`}><KindTag n={n} /><b>{n.title}</b><Icon name="next" /></Link> : null
}

export function NewsList() {
  const [f, setF] = useState('전체')
  const load = useNews()
  const all = load.state === 'ready' ? load.data.filter((n) => n.kind !== '마트') : []
  const rows = all.filter((n) => f === '전체' || n.kind === f)
  return (
    <>
      <h1>아파트 소식</h1>
      <div className="pills" role="group" aria-label="보기">
        {['전체', '공지', '반상회', '행사'].map((k) => <button key={k} className="pill" aria-pressed={k === f} onClick={() => setF(k)}>{k}</button>)}
      </div>
      {rows.map((n) => (
        <Link className={`card news ${n.photos[0] ? 'pic' : ''}`} key={n.id} to={`/news/${n.id}`}>
          <div>
            <div className="row wrap tags"><KindTag n={n} />{n.top && <span className="tag late">중요</span>}</div>
            <h2>{n.title}</h2>
            {n.at ? <p className="when"><Icon name="clock" />{timeText(n.at)}</p> : <p className="sub clamp">{n.body}</p>}
            {n.place && <p className="when"><Icon name="pin" />{n.place}</p>}
          </div>
          {n.photos[0] && <div className="thumb"><Img src={n.photos[0].url} alt="" /></div>}
        </Link>
      ))}
      <Waiting load={load} />
      {load.state === 'ready' && !rows.length && <div className="card empty">지금은 새 소식이 없어요.</div>}
    </>
  )
}

export function MartList() {
  const load = useNews()
  const sent = (useLocation().state as { sent?: boolean } | null)?.sent
  const all = load.state === 'ready' ? load.data.filter((n) => n.kind === '마트') : []
  const rows = all.filter((n) => !n.link)
  const links = all.filter((n) => n.link)
  return (
    <>
      <div className="row between wrap"><h1>마트 소식</h1><Link className="btn small" to="/mart/send">전단지 올리기</Link></div>
      {sent && <div className="note" role="status"><Icon name="ok" />전단지를 보냈어요. 관리사무소가 확인하면 여기에 보입니다.</div>}
      <Waiting load={load} />
      {links.length > 0 && <h2>대형마트 전단지</h2>}
      {links.map((n) => (
        <a className="card strip official" key={n.id} href={n.link!} target="_blank" rel="noreferrer">
          <span><b>{n.shop} {n.title}</b><span className="sub sm">{n.shop} 공식 페이지가 새 창으로 열려요</span></span><Icon name="next" />
        </a>
      ))}
      {load.state === 'ready' && <h2>동네 가게 전단지</h2>}
      {rows.length > 0 && <p className="sub">끝난 할인은 저절로 내려갑니다.</p>}
      <div className="flyers">
        {rows.map((n) => (
          <Link className="card flyer" key={n.id} to={`/mart/${n.id}`}>
            {n.photos[0] && <div className="paper"><Img src={n.photos[0].url} alt={`${n.shop} 전단지`} /></div>}
            <div className="row wrap tags"><KindTag n={n} /><span className="tag work">{saleText(n)}</span></div>
            <h2>{n.shop}</h2>
            <p className="sub">{n.title}</p>
          </Link>
        ))}
      </div>
      {load.state === 'ready' && !rows.length && <div className="card empty">지금은 진행 중인 동네 할인이 없어요. 받은 전단지가 있으면 올려 주세요.</div>}
      {all.length > 0 && <p className="sub sm">가격과 재고는 가게마다 바뀔 수 있어요. 가게에 확인해 주세요.</p>}
    </>
  )
}

/** 입주민이 받은 종이 전단지를 찍어 보내는 화면 */
export function MartSend() {
  const go = useNavigate()
  useEffect(() => { scrollTo(0, 0) }, [])
  return <NewsForm resident back="마트 소식" onClose={() => go('/mart')} onSaved={() => { go('/mart', { replace: true, state: { sent: true } }); scrollTo(0, 0) }} />
}

export function NewsDetail() {
  const { id } = useParams()
  const load = useNews()
  useEffect(() => { scrollTo(0, 0) }, [id])
  if (load.state !== 'ready') return <Waiting load={load} />
  const n = load.data.find((x) => x.id === id)
  if (!n) return <div className="card stack"><h1>지난 소식이에요</h1><p>기간이 끝났거나 내려간 소식입니다.</p><Link className="btn full" to="/news">소식 보기</Link></div>
  const mart = n.kind === '마트'
  return (
    <>
      <Link className="btn line small fit" to={mart ? '/mart' : '/news'}><Icon name="back" />{mart ? '마트 소식' : '아파트 소식'}</Link>
      <div className="row wrap tags"><KindTag n={n} />{n.top && <span className="tag late">중요</span>}</div>
      <h1>{nameOf(n)}</h1>
      {n.at && (
        <div className="card">
          <dl className="kv">
            <dt>언제</dt><dd>{timeText(n.at)}</dd>
            {n.place && <><dt>어디서</dt><dd>{n.place}</dd></>}
          </dl>
        </div>
      )}
      {mart ? n.photos.length > 0 && <FlyerViewer photos={n.photos.map((p) => p.url)} alt={`${n.shop} 전단지`} /> : (
        <div className="card">
          <p className="body text-body">{n.body}</p>
          {n.photos.length > 0 && <div className="after"><PhotoGrid photos={n.photos} /></div>}
        </div>
      )}
      {mart && (
        <div className="card">
          <dl className="kv">
            <dt>기간</dt><dd>{dayText(n.from!)}부터 {dayText(n.to!)}까지</dd>
            {n.body && <><dt>가게 안내</dt><dd>{n.body}</dd></>}
          </dl>
        </div>
      )}
      <p className="sub sm">{mart ? '가게에서 받은 광고예요. 가격과 재고는 가게에 확인해 주세요.' : `관리사무소 · ${dayText(n.posted)}에 올림`}</p>
    </>
  )
}
