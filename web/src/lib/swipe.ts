import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/** 손가락이 이만큼(px) 넘게 옆으로 움직여야 넘긴다. 화면 가장자리는 휴대폰의 '뒤로 가기' 자리라 비워 둔다 */
const FAR = 60
const EDGE = 24

/** 옆으로 민 것이면 +1(다음 메뉴) 또는 -1(앞 메뉴), 아니면 0 */
export function swipeStep(dx: number, dy: number, ms: number): -1 | 0 | 1 {
  if (Math.abs(dx) < FAR || Math.abs(dx) < Math.abs(dy) * 2 || ms > 700) return 0
  return dx < 0 ? 1 : -1
}

/** 사진 넘기기처럼 스스로 옆으로 움직이는 곳, 글을 고르는 칸, 열린 창에서는 메뉴를 넘기지 않는다 */
function busy(el: Element | null): boolean {
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    if (e.matches('input, textarea, select, dialog, [data-no-swipe]')) return true
    if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true
  }
  return !!document.querySelector('dialog[open]')
}

/** 메뉴 첫 화면에서 옆으로 밀면 옆 메뉴로 간다. 접수 쓰기나 상세 화면에서는 움직이지 않는다 */
export function useSwipeTabs(paths: string[]) {
  const go = useNavigate()
  const { pathname } = useLocation()
  const list = paths.join()
  useEffect(() => {
    const tabs = list.split(',')
    const at = tabs.indexOf(pathname)
    if (at < 0) return
    let from: { x: number; y: number; t: number } | null = null
    let typed = false // 적다 만 내용이 손짓 한 번에 사라지지 않게 한다
    const input = (e: Event) => { if ((e.target as HTMLInputElement).type !== 'search') typed = true }
    const start = (e: TouchEvent) => {
      const p = e.touches[0]
      from = e.touches.length > 1 || typed || p.clientX < EDGE || p.clientX > innerWidth - EDGE || busy(e.target as Element) ? null : { x: p.clientX, y: p.clientY, t: e.timeStamp }
    }
    const end = (e: TouchEvent) => {
      if (!from || e.touches.length || getSelection()?.toString()) return void (from = null)
      const p = e.changedTouches[0]
      const step = swipeStep(p.clientX - from.x, p.clientY - from.y, e.timeStamp - from.t)
      from = null
      const to = step && tabs[at + step]
      if (!to) return
      const root = document.documentElement
      root.dataset.slide = step > 0 ? 'next' : 'prev'
      go(to, { viewTransition: true })
      scrollTo(0, 0)
      setTimeout(() => delete root.dataset.slide, 600)
    }
    const cancel = () => (from = null)
    const on = { passive: true }
    document.addEventListener('input', input)
    document.addEventListener('touchstart', start, on)
    document.addEventListener('touchend', end, on)
    document.addEventListener('touchcancel', cancel, on)
    return () => {
      document.removeEventListener('input', input)
      document.removeEventListener('touchstart', start)
      document.removeEventListener('touchend', end)
      document.removeEventListener('touchcancel', cancel)
    }
  }, [list, pathname, go])
}
