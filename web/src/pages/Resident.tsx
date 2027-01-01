import { Link, Navigate, useLocation } from 'react-router-dom'
import { CopyLink } from '../components/CopyLink'
import { Icon } from '../components/Icon'
import { Failed, Status } from '../components/States'
import { Img, ItemsSkeleton } from '../components/Skeleton'
import { fetchMine, useLoad, when } from '../lib/api'
import { isCategory } from '../lib/categories'
import { DEMO_PATH, reportPath } from '../lib/paths'
import { myTokens, ownerKey } from '../lib/storage'

interface DoneState {
  no: string
  createdAt: string
  location: string
  category: string
  photoCount: number
  kept: boolean
  token: string
  email: string
}

export function Done() {
  const r = useLocation().state as DoneState | null
  if (!r?.token) return <Navigate to="/my" replace />
  return (
    <>
      <h1>접수했어요</h1>
      <p>관리사무소에서 내용을 확인할 예정입니다.</p>
      <div className="card">
        <dl className="kv">
          <dt>접수번호</dt><dd>{r.no}</dd>
          <dt>위치</dt><dd>{r.location}</dd>
          <dt>유형</dt><dd>{r.category}</dd>
          <dt>사진</dt><dd>{r.photoCount ? `${r.photoCount}장` : '없음'}</dd>
          <dt>접수 시각</dt><dd>{when(r.createdAt)}</dd>
        </dl>
      </div>
      <div className="card stack">
        <h2>나만의 조회 링크</h2>
        <p className="sub">이 링크를 가진 사람만 진행 상황을 볼 수 있어요. 접수번호로는 조회되지 않습니다.</p>
        <CopyLink token={r.token} />
        {r.email && <div className="note"><Icon name="info" /><div><b>{r.email}</b>로도 이 링크를 보내 드려요. 몇 분이 지나도 없으면 스팸함을 확인해 주세요.</div></div>}
        <p className="sub sm">{r.kept ? '이 휴대폰의 ‘내 민원’에도 남겨 두었어요.' : '이 브라우저는 저장이 막혀 있어요. 링크를 꼭 복사해 두세요.'}</p>
      </div>
      <Link className="btn full" to={`/s/${r.token}`}>진행 상황 보기</Link>
      <Link className="btn line full" to={reportPath()}>처음 화면으로</Link>
    </>
  )
}

export function MyReports() {
  const tokens = myTokens()
  const deleted = (useLocation().state as { deleted?: string } | null)?.deleted
  const mine = useLoad(`mine:${tokens.join()}`, () => (tokens.length ? fetchMine(tokens) : Promise.resolve([])))
  return (
    <>
      <h1>내 민원</h1>
      <p className="sub">이 휴대폰에서 접수한 민원이에요.</p>
      {deleted && <div className="note" role="status"><Icon name="ok" />{deleted} 민원을 지웠어요.</div>}
      {mine.state === 'loading' && tokens.length > 0 && <ItemsSkeleton n={Math.min(tokens.length, 4)} />}
      {mine.state === 'error' && <Failed {...mine} />}
      {mine.state === 'ready' &&
        mine.data.map((r) => (
          <Link className="card item" key={r.no} to={`/s/${r.token}`}>
            <div className="thumb">
              {r.photo ? <Img src={r.photo} alt={`${r.location} 접수 사진`} loading="lazy" /> : <Icon name={isCategory(r.category) ? r.category : '기타'} />}
              {r.photoCount > 1 && <b>{r.photoCount}장</b>}
            </div>
            <div>
              <Status value={r.status} />
              <h2>{r.location}</h2>
              <p className="sub">{r.text}</p>
              <p className="sub sm">{r.no} · {when(r.createdAt)}</p>
              {r.status === '접수됨' && ownerKey(r.token) && <p className="sub sm more">눌러서 수정하거나 삭제할 수 있어요</p>}
            </div>
          </Link>
        ))}
      {mine.state === 'ready' && !mine.data.length && (
        <div className="card stack">
          <p>아직 접수한 민원이 없어요. 공용공간의 QR을 찍어 접수하면 여기에 보입니다.</p>
          <Link className="btn full" to={reportPath()}>민원 접수하기</Link>
        </div>
      )}
    </>
  )
}

export function Guide() {
  return (
    <>
      <h1>이용 안내</h1>
      <div className="card">
        <ol className="timeline">
          <li>
            <b>공용공간의 QR을 찍어요</b>
            <p className="sub">엘리베이터, 주차장, 분리수거장에 붙어 있어요. 위치가 저절로 입력됩니다.</p>
          </li>
          <li>
            <b>불편한 점을 적어요</b>
            <p className="sub">유형을 고르고 한두 줄이면 됩니다. 사진은 10장까지 올릴 수 있어요.</p>
          </li>
          <li>
            <b>조회 링크로 확인해요</b>
            <p className="sub">접수가 끝나면 나만의 링크를 드려요. 이메일을 적으면 접수, 보류, 완료, 반려 소식도 보내 드립니다.</p>
          </li>
        </ol>
      </div>
      <div className="card">
        <h2>우리 집 관리비 보기</h2>
        <p className="sub after-sm">관리사무소가 우편함에 넣어 드린 세대 코드를 한 번만 적으면 됩니다.</p>
        <Link className="btn line full after" to="/fee">관리비 보기</Link>
      </div>
      <div className="note red">
        <Icon name="warn" />
        <div>
          <b>긴급 상황은 119, 112</b>
          <br />화재, 구조, 범죄는 이곳에 접수하지 말고 바로 신고하세요.
        </div>
      </div>
      <Link className="btn line full" to="/office">관리사무소 직원 로그인</Link>
    </>
  )
}

export function Broken() {
  return (
    <main className="lost stack" role="alert">
      <h1>화면을 열지 못했어요</h1>
      <p>잠시 문제가 생겼어요. 접수한 민원은 그대로 있습니다. 화면을 새로 열어 주세요.</p>
      <button className="btn full" onClick={() => location.reload()}>새로 열기</button>
      <a className="btn line full" href="/my">내 민원</a>
    </main>
  )
}

export function NotFound() {
  return (
    <main className="lost stack">
      <h1>없는 화면이에요</h1>
      <p>주소가 잘못되었거나 지워진 화면입니다. 공용공간의 QR을 다시 찍어 주세요.</p>
      <Link className="btn full" to={DEMO_PATH}>처음 화면으로</Link>
    </main>
  )
}
