import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { FlyerViewer } from '../components/FlyerViewer'
import { Icon } from '../components/Icon'
import { PhotoGrid, shown } from '../components/PhotoPicker'
import { Img } from '../components/Skeleton'
import { dayText, ended, order, saleText, timeText, useNews, type News as Item } from '../proto/news'

const KIND_CLASS: Record<string, string> = { 공지: 'work', 반상회: 'done', 행사: 'hold', 마트: '' }
export const KindTag = ({ n }: { n: Item }) => <span className={`tag ${KIND_CLASS[n.kind]}`}>{n.kind === '마트' ? '광고' : n.kind}</span>

/** 첫 화면에 한 줄로 보이는 중요한 공지 */
export function TopNotice() {
  const n = useNews().filter((x) => x.kind !== '마트' && x.top && !ended(x)).sort(order)[0]
  return n ? <Link className="card strip" to={`/news/${n.id}`}><KindTag n={n} /><b>{n.title}</b><Icon name="next" /></Link> : null
}

export function NewsList() {
  const [f, setF] = useState('전체')
  const all = useNews().filter((n) => n.kind !== '마트' && !ended(n)).sort(order)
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
          {n.photos[0] && <div className="thumb"><Img src={n.photos[0]} alt="" /></div>}
        </Link>
      ))}
      {!rows.length && <div className="card empty">지금은 새 소식이 없어요.</div>}
    </>
  )
}

export function MartList() {
  const all = useNews().filter((n) => n.kind === '마트' && !ended(n)).sort(order)
  const rows = all.filter((n) => !n.link)
  const links = all.filter((n) => n.link)
  return (
    <>
      <h1>마트 소식</h1>
      {links.length > 0 && <h2>대형마트 전단지</h2>}
      {links.map((n) => (
        <a className="card strip official" key={n.id} href={n.link} target="_blank" rel="noreferrer">
          <span><b>{n.shop} {n.title}</b><span className="sub sm">{n.shop} 공식 페이지가 새 창으로 열려요</span></span><Icon name="next" />
        </a>
      ))}
      <h2>동네 가게 전단지</h2>
      <p className="sub">끝난 할인은 저절로 내려갑니다.</p>
      <div className="flyers">
        {rows.map((n) => (
          <Link className="card flyer" key={n.id} to={`/mart/${n.id}`}>
            {n.photos[0] && <div className="paper"><Img src={n.photos[0]} alt={`${n.shop} 전단지`} /></div>}
            <div className="row wrap tags"><KindTag n={n} /><span className="tag work">{saleText(n)}</span></div>
            <h2>{n.shop}</h2>
            <p className="sub">{n.title}</p>
          </Link>
        ))}
      </div>
      {!rows.length && <div className="card empty">지금은 진행 중인 동네 할인이 없어요.</div>}
      <p className="sub sm">가격과 재고는 가게마다 바뀔 수 있어요. 가게에 확인해 주세요.</p>
    </>
  )
}

export function NewsDetail() {
  const id = Number(useParams().id)
  const n = useNews().find((x) => x.id === id)
  useEffect(() => { scrollTo(0, 0) }, [id])
  if (!n || ended(n)) return <div className="card stack"><h1>지난 소식이에요</h1><p>기간이 끝났거나 내려간 소식입니다.</p><Link className="btn full" to="/news">소식 보기</Link></div>
  const mart = n.kind === '마트'
  return (
    <>
      <Link className="btn line small fit" to={mart ? '/mart' : '/news'}><Icon name="back" />{mart ? '마트 소식' : '아파트 소식'}</Link>
      <div className="row wrap tags"><KindTag n={n} />{n.top && <span className="tag late">중요</span>}</div>
      <h1>{mart ? `${n.shop} ${n.title}` : n.title}</h1>
      {n.at && (
        <div className="card">
          <dl className="kv">
            <dt>언제</dt><dd>{timeText(n.at)}</dd>
            {n.place && <><dt>어디서</dt><dd>{n.place}</dd></>}
          </dl>
        </div>
      )}
      {mart ? n.photos.length > 0 && <FlyerViewer photos={n.photos} alt={`${n.shop} 전단지`} /> : (
        <div className="card">
          <p className="body text-body">{n.body}</p>
          {n.photos.length > 0 && <div className="after"><PhotoGrid photos={shown(n.photos)} /></div>}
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
      <p className="sub sm">{mart ? '가게에서 받은 광고예요. 가격과 재고는 가게에 확인해 주세요.' : `${n.by} · ${dayText(n.posted)}에 올림`}</p>
    </>
  )
}
