import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { PhotoGrid, PhotoPicker, type Photo } from '../components/PhotoPicker'
import { isCategory } from '../lib/categories'
import { Failed, UnknownQr } from '../components/States'
import { FormSkeleton } from '../components/Skeleton'
import { ApiError, sendReport, usePlace, type Place } from '../lib/api'
import { addMine, load, save } from '../lib/storage'
import { MAX_TEXT, emptyForm, validateStep, type FormErrors, type ReportForm } from '../lib/reportForm'

/** 카메라를 쓰는 동안 휴대폰이 화면을 새로 열어도 적은 글이 남게 이 탭에만 잠시 둔다 */
interface Draft {
  form: ReportForm
  clientKey: string
}
const newDraft = (): Draft => ({ form: emptyForm, clientKey: crypto.randomUUID() })

export function NewReport() {
  const token = useParams().token!
  const place = usePlace(token)
  if (place.state === 'loading') return <FormSkeleton />
  if (place.state === 'error') return place.error.code === 'LOCATION_NOT_FOUND' ? <UnknownQr /> : <Failed {...place} />
  return <Form token={token} place={place.data} />
}

function Form({ token, place }: { token: string; place: Place }) {
  const type = useSearchParams()[0].get('type')
  const go = useNavigate()
  const [step, setStep] = useState<1 | 2>(1)
  const draftKey = `draft.${token}`
  const [draft] = useState(() => load(draftKey, newDraft(), true))
  const [form, setForm] = useState<ReportForm>({ ...emptyForm, ...draft.form })
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const done = useRef(false)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [errors, setErrors] = useState<FormErrors>({})
  useEffect(() => {
    if (!done.current) save(draftKey, { form, clientKey: draft.clientKey }, true)
  }, [draftKey, form, draft])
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
  async function send() {
    const e = validateStep(2, form)
    setErrors(e)
    if (Object.keys(e).length || sending) return
    setSending(true)
    setSendError('')
    try {
      const r = await sendReport({ location: token, category: type!, form, photos: photos.flatMap((p) => p.blob ?? []), clientKey: draft.clientKey })
      done.current = true
      save(draftKey, null, true)
      photos.forEach((p) => URL.revokeObjectURL(p.url))
      const kept = addMine(r.token, draft.clientKey)
      go(`/r/${token}/done`, { replace: true, state: { no: r.no, createdAt: r.createdAt, location: place.name, category: type, photoCount: photos.length, kept, token: r.token, email: form.email.trim() } })
      scrollTo(0, 0)
    } catch (x) {
      setSendError(x instanceof ApiError ? x.message : '보내지 못했어요. 다시 시도해 주세요')
      setSending(false)
    }
  }
  const err = (k: keyof FormErrors) => errors[k] && <p className="err" id={`${k}-err`} role="alert">{errors[k]}</p>

  return (
    <>
      <div className="row between">
        <button className="btn line small" disabled={sending} onClick={() => (step === 2 ? move(1) : go(`/r/${token}`))}>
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
              <h3>{place.name}</h3>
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
              <dt>위치</dt><dd>{place.name}</dd>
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
              <p className="sub sm after">조회 링크를 보내 드리고, 보류되거나 끝났을 때 알려 드려요. 광고는 보내지 않습니다.</p>
            </div>
          </div>
          <div className="card">
            <h3>개인정보 안내</h3>
            <p className="sub gap">적어 주신 동·호수와 이메일은 민원 확인과 처리 안내에만 씁니다. 적지 않아도 접수됩니다. 처리가 끝나고 {place.keep}일이 지나면 동·호수, 이메일, 사진을 저절로 지웁니다.</p>
            <label className="check">
              <input type="checkbox" checked={form.agreed} onChange={(e) => set({ agreed: e.target.checked })} />
              <b>안내를 확인했어요</b>
            </label>
          </div>
          {err('agreed')}
          {sendError && (
            <div className="note red" role="alert">
              <Icon name="warn" />
              <div>
                <b>접수하지 못했어요</b>
                <br />
                {sendError}. 적은 내용은 그대로 있어요.
              </div>
            </div>
          )}
          <button className="btn full" onClick={send} disabled={sending} aria-live="polite">
            {sending ? (photos.length ? `사진 ${photos.length}장과 함께 보내는 중…` : '보내는 중…') : sendError ? '다시 보내기' : '접수하기'}
          </button>
        </>
      )}
    </>
  )
}
