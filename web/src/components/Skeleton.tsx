// 불러오는 동안 실제 화면과 같은 자리에 보이는 회색 모양. 제목처럼 이미 아는 글자는 그대로 보여 준다
import { useState } from 'react'
import { CATEGORIES } from '../lib/categories'
import { Brand } from './Icon'

/** 글 한 줄이나 버튼 하나 */
const S = ({ w = '100%', h = 16, r }: { w?: number | string; h?: number; r?: number }) => <i className="sk" style={{ width: w, height: h, borderRadius: r }} />
/** 글줄은 실제 줄 높이(1.5~1.6배)를 차지하게 해서 내용이 나올 때 화면이 밀리지 않게 한다 */
const Line = ({ w = '100%', size = 16 }: { w?: number | string; size?: number }) => <span className="skl" style={{ fontSize: size }}><S w={w} h={Math.round(size * 0.8)} /></span>
const times = (n: number) => Array.from({ length: n }, (_, i) => i)

const Wrap = ({ children }: { children: React.ReactNode }) => (
  <div className="sks" role="status">
    <span className="sr">불러오는 중</span>
    <div className="stack" aria-hidden="true">{children}</div>
  </div>
)
const Kv = ({ rows }: { rows: number }) => <div className="kv after">{times(rows * 2).map((i) => <Line key={i} size={15} w={i % 2 ? '70%' : 52} />)}</div>
const Field = ({ h = 50 }: { h?: number }) => <div><Line w={90} size={15} /><div className="after-sm"><S h={h} r={12} /></div></div>
const Item = () => (
  <div className="card item">
    <div className="thumb sk" />
    <div><S w={78} h={26} r={99} /><div className="after-sm"><Line w="70%" size={17} /><Line w="92%" /><Line w="55%" size={14} /></div></div>
  </div>
)
const Tiles = () => <div className="tiles">{times(4).map((i) => <div className="tile" key={i}><Line w={56} size={24} /><Line w="70%" size={15} /></div>)}</div>

export const HomeSkeleton = () => (
  <Wrap>
    <div className="card loc"><S w={44} h={44} r={14} /><div className="grow"><Line w={110} size={14} /><Line w="65%" size={19} /></div></div>
    <h1 className="ask">어떤 불편을 알려 주시겠어요?</h1>
    <div className="chips">{CATEGORIES.map((c) => <div className="chip" key={c}><S w={24} h={24} /><S w={34} h={14} /></div>)}</div>
    <Line w="88%" size={15} />
  </Wrap>
)
const PhotoCard = () => <div className="card"><div className="row between"><S w={64} h={14} /><S w={52} h={14} /></div><div className="after-sm"><Line size={14} /><Line w="40%" size={14} /></div><div className="photos after"><div className="sk" /></div><div className="after"><Line size={14} /><Line w="55%" size={14} /></div></div>
export const FormSkeleton = ({ edit = false }: { edit?: boolean }) => (
  <Wrap>
    <div className="row between"><S w={92} h={44} r={14} />{!edit && <S w={52} h={14} />}</div>
    {!edit && <div className="bar"><i className="on" /><i /></div>}
    <h1>{edit ? '민원 고치기' : '상황을 알려 주세요'}</h1>
    {!edit && <div className="card row between"><div className="grow"><Line w={64} size={14} /><Line w="70%" size={17} /></div><div><Line w={36} size={14} /><Line w={44} size={17} /></div></div>}
    {edit && <div className="card"><Line w={36} size={15} /><div className="pick">{CATEGORIES.map((c) => <S key={c} h={48} r={12} />)}</div></div>}
    <PhotoCard />
    <div className="card"><Field h={120} /></div>
    <S h={52} r={14} />
  </Wrap>
)
export const TrackSkeleton = () => (
  <Wrap>
    <Line w="65%" size={26} />
    <div className="row"><S w={78} h={26} r={99} /><S w={140} h={14} /></div>
    <div className="prog">{times(4).map((i) => <div key={i}><S h={8} r={9} /><div className="after-sm"><S w="60%" h={12} /></div></div>)}</div>
    <div className="card"><Line w={36} size={14} /><Line w="90%" /><div className="photos after">{times(3).map((i) => <div className="sk" key={i} />)}</div></div>
    <div className="card"><h2 className="gap">처리 과정</h2>{times(2).map((i) => <div className="after" key={i}><Line w={70} /><Line w={130} size={14} /></div>)}</div>
  </Wrap>
)
export const ItemsSkeleton = ({ n = 3 }: { n?: number }) => <Wrap>{times(n).map((i) => <Item key={i} />)}</Wrap>

export const DashboardSkeleton = ({ title }: { title?: string }) => (
  <Wrap>
    {title ? <h1>{title}</h1> : <Line w={210} size={26} />}
    <Tiles />
    <div className="two">
      <section><h2>처리할 순서</h2><div className="stack">{times(3).map((i) => <Item key={i} />)}</div></section>
      <section className="card"><h2>유형별 접수</h2>{CATEGORIES.map((c) => <div className="hbar" key={c}><span>{c}</span><S w="60%" h={14} /><S h={14} /></div>)}</section>
    </div>
  </Wrap>
)
export const ReportsSkeleton = ({ open = false }: { open?: boolean }) => (
  <div className="sks" role="status">
    <span className="sr">불러오는 중</span>
    <div className={`split ${open ? 'open' : ''}`} aria-hidden="true">
      <section className="list stack">
        <div className="row between"><h1>민원</h1><S w={118} h={44} r={14} /></div>
        <S h={50} r={12} />
        <div className="pills">{[74, 74, 88, 62, 62].map((w, i) => <S key={i} w={w} h={44} r={99} />)}</div>
        {times(4).map((i) => <Item key={i} />)}
      </section>
      <section className="detail">{open ? <DetailBody head /> : <div className="card empty">왼쪽에서 민원을 고르면 내용이 보여요.</div>}</section>
    </div>
  </div>
)
const DetailBody = ({ head = false }: { head?: boolean }) => (
  <div className="stack">
    {head && <><S w={78} h={26} r={99} /><Line w="60%" size={26} /></>}
    <div className="dg">
      <div className="stack">
        <div className="card"><Line w="90%" /><div className="photos after">{times(2).map((i) => <div className="sk" key={i} />)}</div><Kv rows={4} /></div>
      </div>
      <div className="card stack act"><Line w={90} size={19} /><S h={50} r={12} /><S h={52} r={14} /></div>
    </div>
  </div>
)
export const DetailSkeleton = () => <Wrap><DetailBody /></Wrap>
export const PlacesSkeleton = () => (
  <Wrap>
    <div className="card row between wrap"><b>한꺼번에 인쇄</b><span className="row wrap"><S w={98} h={44} r={14} /><S w={98} h={44} r={14} /></span></div>
    <div className="cards">{times(3).map((i) => <div className="card" key={i}><div className="row between"><S w={44} h={15} /><S w={64} h={26} r={99} /></div><div className="after-sm"><Line w="60%" size={19} /><Line w="45%" size={15} /></div><div className="after"><S h={44} r={14} /></div><div className="row two-btn after-sm"><S h={44} r={14} /><S h={44} r={14} /></div></div>)}</div>
  </Wrap>
)
export const FeeSkeleton = () => (
  <Wrap>
    <div className="row between"><h1>우리 집 관리비</h1><S w={92} h={44} r={99} /></div>
    <div className="card"><Line w="40%" size={15} /><S w="60%" h={42} /><Line w="50%" size={15} /></div>
    <div className="card"><h2>비교해 보기</h2>{times(4).map((i) => <div className="after" key={i}><Line w="100%" size={15} /><S h={12} /></div>)}</div>
    <div className="card"><h2>항목별 금액</h2>{times(6).map((i) => <Line key={i} w="100%" size={24} />)}</div>
  </Wrap>
)
export const FeeAdminSkeleton = () => (
  <Wrap>
    <div className="two even">{times(2).map((i) => <div className="card stack" key={i}><S w="40%" h={22} /><Line w="80%" size={15} /><Line w="60%" size={15} /><S h={52} r={14} /></div>)}</div>
  </Wrap>
)
export const StaffSkeleton = () => (
  <Wrap>
    <div className="cards">{times(4).map((i) => <div className="card" key={i}><div className="row between"><S w={70} h={18} /><S w={64} h={26} r={99} /></div><Kv rows={3} /><div className="after"><S h={44} r={14} /></div></div>)}</div>
  </Wrap>
)
export const SettingsSkeleton = () => (
  <Wrap>
    <div className="two even">
      <div className="card"><h2>유형별 목표 시간</h2><p className="sub gap">넘기면 관리사무소 화면 맨 위에 표시돼요. 입주민에게는 보이지 않습니다.</p>{CATEGORIES.map((c) => <div className="row between due" key={c}><span>{c}</span><S w={122} h={50} r={12} /></div>)}</div>
      <div className="card stack"><h2>단지</h2>{times(4).map((i) => <Field key={i} />)}</div>
    </div>
    <S h={52} r={14} />
  </Wrap>
)

/** 관리사무소에 처음 들어올 때: 메뉴 자리까지 포함한 전체 모양 */
export function OfficeSkeleton() {
  const path = location.pathname
  const at = (p: string) => path.startsWith(`/office/${p}`)
  if (['login', 'auth', 'join'].some(at)) return null
  const body = at('reports') ? <ReportsSkeleton open={/reports\/./.test(path)} />
    : at('locations') ? <><h1>위치 QR</h1><PlacesSkeleton /></>
    : at('fees') ? <><h1>관리비</h1><FeeAdminSkeleton /></>
    : at('news') ? <><h1>소식 관리</h1><StaffSkeleton /></>
    : at('staff') ? <><h1>담당자</h1><StaffSkeleton /></>
    : at('settings') ? <><h1>설정</h1><SettingsSkeleton /></>
    : <DashboardSkeleton />
  return (
    <>
      <header className="top"><span className="row"><Brand /><span className="desk">관리사무소</span></span><span className="sks" aria-hidden="true"><S w={128} h={44} /></span></header>
      <div className="office">
        <div className="side sks" aria-hidden="true">{times(6).map((i) => <span className="skm" key={i}><S w={22} h={22} /><S w={64} h={14} /></span>)}</div>
        <main className="main stack">{body}</main>
        <div className="tabs" aria-hidden="true">{times(6).map((i) => <span className="skt" key={i}><S w={22} h={22} /><S w={34} h={11} /></span>)}</div>
      </div>
    </>
  )
}

/** 사진을 다 받을 때까지 그 자리에 같은 회색을 보여 준다 */
export function Img(props: React.ComponentProps<'img'>) {
  const [on, setOn] = useState(false)
  return <img {...props} className={on ? undefined : 'sk'} ref={(e) => { if (e?.complete) setOn(true) }} onLoad={() => setOn(true)} onError={() => setOn(true)} />
}
