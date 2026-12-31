// 이 휴대폰에만 남기는 값. 저장이 막힌 브라우저에서도 앱은 멈추지 않아야 한다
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

export const myTokens = () => {
  const v = load<unknown>('reports', [])
  return Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string') : []
}
export const addMyToken = (token: string) => save('reports', [token, ...myTokens().filter((t) => t !== token)].slice(0, 50))
