import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { DEMO_PATH } from '../lib/paths'

export function MyReports() {
  return (
    <>
      <h1>내 민원</h1>
      <div className="card stack">
        <p>아직 접수한 민원이 없어요. 공용공간의 QR을 찍어 접수하면 여기에 보입니다.</p>
        <Link className="btn full" to={DEMO_PATH}>민원 접수하기</Link>
      </div>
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
            <p className="sub">접수가 끝나면 나만의 링크를 드려요. 이메일을 적으면 처리 소식도 보내 드립니다.</p>
          </li>
        </ol>
      </div>
      <div className="note red">
        <Icon name="warn" />
        <div>
          <b>긴급 상황은 119, 112</b>
          <br />화재, 구조, 범죄는 이곳에 접수하지 말고 바로 신고하세요.
        </div>
      </div>
      <Link className="btn line full" to="/office">관리사무소 직원 화면</Link>
    </>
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
