export const MAX_TEXT = 200
export const MAX_PHOTOS = 10

export interface ReportForm {
  text: string
  unit: string
  email: string
  agreed: boolean
}
export type FormErrors = Partial<Record<'text' | 'email' | 'agreed', string>>

export const emptyForm: ReportForm = { text: '', unit: '', email: '', agreed: false }

/** 1단계: 상황 입력, 2단계: 확인. 문제가 없으면 빈 객체 */
export function validateStep(step: 1 | 2, form: ReportForm): FormErrors {
  const e: FormErrors = {}
  if (step === 1) {
    if (!form.text.trim()) e.text = '어떤 불편인지 한 줄만 적어 주세요'
    else if (form.text.length > MAX_TEXT) e.text = `${MAX_TEXT}자까지 적을 수 있어요`
    return e
  }
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
    e.email = '이메일 주소를 확인해 주세요. 비워 두어도 됩니다'
  if (!form.agreed) e.agreed = '안내를 확인하고 체크해 주세요'
  return e
}

/** 이미 고른 사진 수를 고려해 몇 장을 더 받을지와 안내 문구를 돌려준다 */
export function takePhotos(current: number, picked: number): { take: number; message?: string } {
  const take = Math.max(0, Math.min(picked, MAX_PHOTOS - current))
  return take < picked ? { take, message: `사진은 ${MAX_PHOTOS}장까지라 ${take}장만 넣었어요` } : { take }
}
