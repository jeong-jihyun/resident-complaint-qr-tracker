import { useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { PhotoGrid, PhotoPicker, type Photo } from '../components/PhotoPicker'
import { isCategory } from '../lib/categories'
import { DEMO_LOCATION } from '../lib/paths'
import { MAX_TEXT, emptyForm, validateStep, type FormErrors, type ReportForm } from '../lib/reportForm'

export function NewReport() {
  const { token } = useParams()
  const type = useSearchParams()[0].get('type')
  const go = useNavigate()
  const [step, setStep] = useState<1 | 2>(1)
  const [form, setForm] = useState<ReportForm>(emptyForm)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [errors, setErrors] = useState<FormErrors>({})
  if (!isCategory(type)) return <Navigate to={`/r/${token}`} replace />

  const set = (patch: Partial<ReportForm>) => {
    setForm({ ...form, ...patch })
    const rest = { ...errors }
    for (const k of Object.keys(patch)) delete rest[k as keyof FormErrors]
    setErrors(rest)
  }
  const move = (n: 1 | 2) => {
    setStep(n)
    scrollTo(0, 0)
  }
  const next = () => {
    const e = validateStep(1, form)
    setErrors(e)
    if (!Object.keys(e).length) move(2)
  }
  const err = (k: keyof FormErrors) => errors[k] && <p className="err" id={`${k}-err`} role="alert">{errors[k]}</p>

  return (
    <>
      <div className="row between">
        <button className="btn line small" onClick={() => (step === 2 ? move(1) : go(`/r/${token}`))}>
          <Icon name="back" />
          이전
        </button>
        <span className="sub">{step}/2단계</span>
      </div>
      <div className="bar" aria-hidden="true">
        <i className="on" />
        <i className={step === 2 ? 'on' : ''} />
      </div>
      {step === 1 ? (
        <>
          <h1>상황을 알려 주세요</h1>
          <div className="card row between">
            <div>
              <span className="sub sm">접수 위치</span>
              <h3>{DEMO_LOCATION.name}</h3>
            </div>
            <div>
              <span className="sub sm">유형</span>
              <h3>{type}</h3>
            </div>
          </div>
          {type === '안전' && (
            <div className="note red">
              <Icon name="warn" />
              <div>
                <b>화재, 다친 사람, 범죄는 먼저 119나 112로 신고하세요.</b>
                <br />이 접수는 긴급 신고를 대신하지 않습니다.
              </div>
            </div>
          )}
          <PhotoPicker photos={photos} onChange={setPhotos} />
          <div className="card">
            <label className="label" htmlFor="text">내용 <small>{MAX_TEXT}자까지</small></label>
            <textarea id="text" maxLength={MAX_TEXT} value={form.text} aria-invalid={!!errors.text} aria-describedby="text-err" placeholder="예: 기둥 옆 조명이 꺼져 어두워요" onChange={(e) => set({ text: e.target.value })} />
            <div className="row between">
              <span>{err('text')}</span>
              <span className="sub sm">{form.text.length}/{MAX_TEXT}</span>
            </div>
          </div>
          <button className="btn full" onClick={next}>다음</button>
        </>
      ) : (
        <>
          <h1>마지막으로 확인해 주세요</h1>
          <div className="card">
            <dl className="kv">
              <dt>위치</dt><dd>{DEMO_LOCATION.name}</dd>
              <dt>유형</dt><dd>{type}</dd>
              <dt>내용</dt><dd>{form.text}</dd>
              <dt>사진</dt><dd>{photos.length ? `${photos.length}장` : '없음'}</dd>
            </dl>
            {photos.length > 0 && <div className="after"><PhotoGrid photos={photos} /></div>}
          </div>
          <div className="card stack">
            <div>
              <label className="label" htmlFor="unit">동·호수 <small>선택</small></label>
              <input id="unit" type="text" maxLength={30} value={form.unit} placeholder="예: 102동 1104호" autoComplete="off" onChange={(e) => set({ unit: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="email">처리 소식을 받을 이메일 <small>선택</small></label>
              <input id="email" type="email" value={form.email} aria-invalid={!!errors.email} aria-describedby="email-err" placeholder="name@example.com" onChange={(e) => set({ email: e.target.value })} onBlur={() => setErrors({ ...errors, email: validateStep(2, form).email })} />
              {err('email')}
            </div>
          </div>
          <div className="card">
            <h3>개인정보 안내</h3>
            <p className="sub gap">적어 주신 동·호수와 이메일은 민원 확인과 처리 안내에만 씁니다. 적지 않아도 접수됩니다.</p>
            <label className="check">
              <input type="checkbox" checked={form.agreed} onChange={(e) => set({ agreed: e.target.checked })} />
              <b>안내를 확인했어요</b>
            </label>
          </div>
          <div className="note">
            <Icon name="info" />
            <div>
              <b>접수 저장은 다음 단계에서 열립니다.</b>
              <br />지금 적은 내용과 사진은 어디에도 보내지 않아요.
            </div>
          </div>
          <button className="btn full" disabled>접수하기</button>
        </>
      )}
    </>
  )
}
