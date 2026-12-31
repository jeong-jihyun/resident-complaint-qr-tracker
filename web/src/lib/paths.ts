import { load } from './storage'

/** QR에 들어가는 주소. 미리보기에서 만든 QR도 운영 주소로 열려야 하므로 고정한다 */
export const SITE = 'https://resident-complaint-qr-tracker.pages.dev'
/** 처음 온 사람이 둘러보는 예시 위치 */
export const DEMO_PATH = '/r/demo'
/** 마지막으로 찍은 QR 위치. 없으면 예시 위치 */
export const reportPath = () => {
  const last = load<string>('last', '')
  return /^[A-Za-z0-9_-]{4,40}$/.test(last) ? `/r/${last}` : DEMO_PATH
}
