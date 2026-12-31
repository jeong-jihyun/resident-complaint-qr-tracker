import type { ApiError } from '../lib/api'
import { Icon } from './Icon'

export const Loading = ({ what }: { what: string }) => (
  <div className="card empty" role="status">
    {what} 불러오는 중…
  </div>
)
export const Failed = ({ error, retry }: { error: ApiError; retry: () => void }) => (
  <div className="card stack" role="alert">
    <p>{error.message}</p>
    <button className="btn full" onClick={retry}>다시 시도</button>
  </div>
)
export const UnknownQr = () => (
  <div className="card stack" role="alert">
    <h1>등록되지 않은 QR이에요</h1>
    <p>QR이 바뀌었거나 떼어 낸 위치일 수 있어요. 가까운 다른 QR을 찍거나 관리사무소에 직접 알려 주세요.</p>
  </div>
)
export function Status({ value }: { value: string }) {
  const kind = value === '완료' ? 'done' : ['배정됨', '처리 중', '재검토 요청'].includes(value) ? 'work' : ['보류', '반려'].includes(value) ? 'hold' : ''
  return (
    <span className={`tag ${kind}`}>
      <Icon name={value === '완료' ? 'ok' : 'clock'} />
      {value}
    </span>
  )
}
