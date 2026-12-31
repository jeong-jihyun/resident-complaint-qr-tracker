import { Link } from 'react-router-dom'
import { ago } from '../lib/api'
import { isCategory } from '../lib/categories'
import type { Row } from '../lib/office'
import { Icon } from './Icon'
import { Img } from './Skeleton'
import { Status } from './States'

export const Late = ({ hours }: { hours?: number }) => (
  <span className="tag late"><Icon name="warn" />{hours ? `목표 ${hours}시간 넘음` : '목표 넘음'}</span>
)

export function ReportCard({ r, to, selected }: { r: Row; to: string; selected?: boolean }) {
  return (
    <Link className={`card item ${selected ? 'sel' : ''}`} to={to} aria-current={selected ? 'true' : undefined}>
      <div className="thumb">
        {r.photo ? <Img src={r.photo} alt="" loading="lazy" /> : <Icon name={isCategory(r.category) ? r.category : '기타'} />}
        {r.photoCount > 1 && <b>{r.photoCount}장</b>}
      </div>
      <div>
        <div className="row wrap tags">
          {r.late && <Late />}
          <Status value={r.status} />
          {r.repeat > 2 && <span className="tag hold">같은 위치 {r.repeat}번째</span>}
        </div>
        <h2>{r.location}</h2>
        <p className="clamp">{r.text}</p>
        <p className="sub sm">{r.category} · {r.assignee?.name ?? '담당자 없음'} · {ago(r.createdAt)}</p>
      </div>
    </Link>
  )
}
