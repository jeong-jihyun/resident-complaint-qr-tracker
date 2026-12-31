import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { PhotoPicker, type Photo } from '../components/PhotoPicker'
import { Failed } from '../components/States'
import { FormSkeleton } from '../components/Skeleton'
import { ApiError, editMine, loadMine, useLoad, type Editable } from '../lib/api'
import { CATEGORIES } from '../lib/categories'
import { MAX_TEXT, validateStep, type FormErrors, type ReportForm } from '../lib/reportForm'
import { ownerKey } from '../lib/storage'

export function EditReport() {
  const token = useParams().lookup!
  const key = ownerKey(token)
  const old = useLoad(`edit:${token}`, () =>
    key ? loadMine(token, key) : Promise.reject(new ApiError('NOT_OWNER', '접수한 휴대폰에서만 고치거나 지울 수 있어요')),
  )
  if (old.state === 'loading') return <FormSkeleton edit />
  if (old.state === 'error')
    return ['NOT_OWNER', 'BAD_STATE'].includes(old.error.code) ? (
      <div className="card stack" role="alert">
        <h1>고칠 수 없어요</h1>
        <p>{old.error.message}.</p>
        <Link className="btn full" to={`/s/${token}`}>진행 상황 보기</Link>
      </div>
    ) : (
      <Failed {...old} />
    )
  return <EditForm token={token} ownerKey={key!} old={old.data} />
}

function EditForm({ token, ownerKey, old }: { token: string; ownerKey: string; old: Editable }) {
  const go = useNavigate()
  const [category, setCategory] = useState(old.category)
  const [form, setForm] = useState<ReportForm>({ text: old.text, unit: old.unit, email: old.email, agreed: true })
  const [photos, setPhotos] = useState<Photo[]>(old.photos)
  const [errors, setErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState('')
  useEffect(() => {
    // 요즘 브라우저의 scrollTo는 값을 돌려주므로 그대로 return하면 안 된다
    scrollTo(0, 0)
  }, [])

  const set = (patch: Partial<ReportForm>) => {
    setForm({ ...form, ...patch })
    setErrors({})
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const found = { ...validateStep(1, form), ...validateStep(2, form) }
    setErrors(found)
    if (Object.keys(found).length) return document.getElementById(found.text ? 'text' : 'email')?.focus()
    setSaving(true)
    setFailed('')
    try {
      await editMine({ token, key: ownerKey, category, form, keep: photos.filter((p) => !p.blob).map((p) => p.id), photos: photos.flatMap((p) => p.blob ?? []) })
      go(`/s/${token}`, { replace: true })
    } catch (x) {
      setFailed(x instanceof ApiError ? x.message : '저장하지 못했어요. 다시 시도해 주세요')
      setSaving(false)
    }
  }

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <button type="button" className="btn line small fit" disabled={saving} onClick={() => go(`/s/${token}`, { replace: true })}>
        <Icon name="back" />이전
      </button>
      <h1>민원 고치기</h1>
      <div className="card">
        <fieldset className="pick">
          <legend className="label">유형</legend>
          {CATEGORIES.map((c) => (
            <label key={c}>
              <input type="radio" name="category" checked={category === c} onChange={() => setCategory(c)} />
              {c}
            </label>
          ))}
        </fieldset>
      </div>
      <PhotoPicker photos={photos} onChange={setPhotos} />
      <div className="card">
        <label className="label" htmlFor="text">내용 <small>{MAX_TEXT}자까지</small></label>
        <textarea id="text" maxLength={MAX_TEXT} value={form.text} aria-invalid={!!errors.text} aria-describedby="text-err" onChange={(e) => set({ text: e.target.value })} />
        <div className="row between">
          <span>{errors.text && <p className="err" id="text-err" role="alert">{errors.text}</p>}</span>
          <span className="sub sm">{form.text.length}/{MAX_TEXT}</span>
        </div>
      </div>
      <div className="card stack">
        <div>
          <label className="label" htmlFor="unit">동·호수 <small>선택</small></label>
          <input id="unit" type="text" maxLength={30} value={form.unit} placeholder="예: 102동 1104호" autoComplete="off" onChange={(e) => set({ unit: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="email">처리 소식을 받을 이메일 <small>선택</small></label>
          <input id="email" type="email" value={form.email} aria-invalid={!!errors.email} aria-describedby="email-err" placeholder="name@example.com" onChange={(e) => set({ email: e.target.value })} />
          {errors.email && <p className="err" id="email-err" role="alert">{errors.email}</p>}
        </div>
      </div>
      {failed && (
        <div className="note red" role="alert">
          <Icon name="warn" />
          <div><b>저장하지 못했어요</b><br />{failed}</div>
        </div>
      )}
      <button className="btn full" disabled={saving}>{saving ? '저장하는 중…' : '고친 내용 저장'}</button>
    </form>
  )
}
