import { load } from './storage'

/** 5단계에서 실제 위치를 만들기 전까지 쓰는 예시 위치 */
export const DEMO_PATH = '/r/demo'
/** 마지막으로 찍은 QR 위치. 없으면 예시 위치 */
export const reportPath = () => {
  const last = load<string>('last', '')
  return /^[A-Za-z0-9_-]{4,40}$/.test(last) ? `/r/${last}` : DEMO_PATH
}
