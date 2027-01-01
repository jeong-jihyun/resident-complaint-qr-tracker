// 이 휴대폰에만 남기는 값. 저장이 막힌 브라우저에서도 앱은 멈추지 않아야 한다
// 'staff'는 로그인 정보가 쓰는 자리라 여기서 쓰지 않는다 (office.ts)
const key = (k: string) => `kok.${k}`

export function load<T>(k: string, fallback: T, session = false): T {
  try {
    const v = (session ? sessionStorage : localStorage).getItem(key(k))
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}
export function save(k: string, value: unknown, session = false): boolean {
  try {
    const box = session ? sessionStorage : localStorage
    if (value === null) box.removeItem(key(k))
    else box.setItem(key(k), JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

/** 이 휴대폰에서 접수한 민원. t는 조회 열쇠, k는 고치고 지울 때 쓰는 열쇠(2단계 때 접수한 것에는 없다) */
interface Mine {
  t: string
  k?: string
}
const mine = (): Mine[] => {
  const v = load<unknown>('reports', [])
  return Array.isArray(v) ? v.flatMap((x) => (typeof x === 'string' ? [{ t: x }] : typeof x?.t === 'string' ? [x as Mine] : [])) : []
}
export const myTokens = () => mine().map((m) => m.t)
export const ownerKey = (token: string) => mine().find((m) => m.t === token)?.k
export const addMine = (t: string, k: string) => save('reports', [{ t, k }, ...mine().filter((m) => m.t !== t)].slice(0, 50))
export const removeMine = (t: string) => save('reports', mine().filter((m) => m.t !== t))
