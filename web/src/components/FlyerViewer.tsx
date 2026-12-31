// 전단지 확대 화면. 처음부터 크게 보이고, 작은 전체 그림의 사각형이 지금 보는 곳을 알려 준다.
// 움직이기는 브라우저의 스크롤을 그대로 쓴다. 두 손가락, 버튼, Ctrl+휠로 크기를 바꾼다
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './Icon'

const MAX = 5
/** 전단지 한 장이 다 보이는 크기. 이보다 작게는 줄이지 않는다 */
const fit = (e: HTMLElement, img: HTMLImageElement) => Math.min(1, (e.clientHeight * img.naturalWidth) / (e.clientWidth * img.naturalHeight))
/** 처음 크기: 휴대폰에서는 폭의 2.2배, 넓은 화면에서는 전단지 폭 1200px 정도 */
const first = (e: HTMLElement, img: HTMLImageElement) => Math.max(fit(e, img) * 1.6, Math.min(2.2, 1200 / e.clientWidth))
type Box = { x: number; y: number; w: number; h: number }

function Pane({ src, alt, full }: { src: string; alt: string; full?: boolean }) {
  const pane = useRef<HTMLDivElement>(null)
  const map = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [min, setMin] = useState(1)
  const [left, setLeft] = useState(false)
  const mapping = useRef(false)
  const [box, setBox] = useState<Box>({ x: 0, y: 0, w: 1, h: 1 })
  /** 크기를 바꾼 뒤 그대로 두어야 할 곳: 그림 안의 위치(0~1)와 화면 안의 위치 */
  const keep = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  const now = useRef(zoom)

  const measure = useCallback(() => {
    const e = pane.current
    if (!e || !e.scrollWidth) return
    const w = Math.min(1, e.clientWidth / e.scrollWidth)
    const h = Math.min(1, e.clientHeight / e.scrollHeight)
    const x = e.scrollLeft / e.scrollWidth
    const y = e.scrollTop / e.scrollHeight
    setBox({ x, y, w, h })
    // 오른쪽 아래 끝을 볼 때는 작은 그림이 내용을 가리지 않게 왼쪽으로 옮긴다
    if (!mapping.current) setLeft(x + w > 0.8 && y + h > 0.8 && x > 0.05)
  }, [])
  const zoomTo = useCallback((next: number, px?: number, py?: number) => {
    const e = pane.current!
    const z = Math.min(MAX, Math.max(fit(e, e.querySelector('img')!), next))
    if (z === now.current) return
    const cx = px ?? e.clientWidth / 2
    const cy = py ?? e.clientHeight / 2
    keep.current = { x: (e.scrollLeft + cx) / e.scrollWidth, y: (e.scrollTop + cy) / e.scrollHeight, px: cx, py: cy }
    now.current = z
    setZoom(z)
  }, [])
  useLayoutEffect(() => {
    const e = pane.current!
    const k = keep.current
    if (k) e.scrollTo(k.x * e.scrollWidth - k.px, k.y * e.scrollHeight - k.py)
    keep.current = null
    measure()
  }, [zoom, measure])
  useEffect(() => {
    const e = pane.current!
    const size = new ResizeObserver(measure)
    size.observe(e)
    let start = 0
    let from = 1
    const gap = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const down = (ev: TouchEvent) => { if (ev.touches.length === 2) { start = gap(ev.touches); from = now.current } }
    const pinch = (ev: TouchEvent) => {
      if (ev.touches.length !== 2 || !start) return
      ev.preventDefault()
      const r = e.getBoundingClientRect()
      zoomTo((from * gap(ev.touches)) / start, (ev.touches[0].clientX + ev.touches[1].clientX) / 2 - r.left, (ev.touches[0].clientY + ev.touches[1].clientY) / 2 - r.top)
    }
    const wheel = (ev: WheelEvent) => {
      if (!ev.ctrlKey) return
      ev.preventDefault()
      const r = e.getBoundingClientRect()
      zoomTo(now.current * Math.exp(-ev.deltaY / 300), ev.clientX - r.left, ev.clientY - r.top)
    }
    e.addEventListener('touchstart', down, { passive: true })
    e.addEventListener('touchmove', pinch, { passive: false })
    e.addEventListener('wheel', wheel, { passive: false })
    return () => {
      size.disconnect()
      e.removeEventListener('touchstart', down)
      e.removeEventListener('touchmove', pinch)
      e.removeEventListener('wheel', wheel)
    }
  }, [measure, zoomTo])

  function loaded(ev: React.SyntheticEvent<HTMLImageElement>) {
    const e = pane.current!
    setMin(fit(e, ev.currentTarget))
    now.current = first(e, ev.currentTarget)
    setZoom(now.current)
    measure()
  }

  /** PC에서 마우스로 잡고 끌기 */
  function drag(ev: React.PointerEvent<HTMLDivElement>) {
    if (ev.pointerType !== 'mouse' || ev.button) return
    const e = pane.current!
    const at = { x: ev.clientX + e.scrollLeft, y: ev.clientY + e.scrollTop }
    e.setPointerCapture(ev.pointerId)
    const move = (m: PointerEvent) => e.scrollTo(at.x - m.clientX, at.y - m.clientY)
    e.addEventListener('pointermove', move)
    e.addEventListener('lostpointercapture', () => e.removeEventListener('pointermove', move), { once: true })
  }
  /** 작은 그림에서 누른 곳이 가운데 오게 */
  function jump(ev: React.PointerEvent<HTMLDivElement>) {
    if (ev.type === 'pointerdown') {
      ev.currentTarget.setPointerCapture(ev.pointerId)
      mapping.current = true
    }
    else if (!ev.currentTarget.hasPointerCapture(ev.pointerId)) return
    const r = map.current!.getBoundingClientRect()
    const e = pane.current!
    e.scrollTo(((ev.clientX - r.left) / r.width) * e.scrollWidth - e.clientWidth / 2, ((ev.clientY - r.top) / r.height) * e.scrollHeight - e.clientHeight / 2)
  }
  const whole = box.w > 0.99 && box.h > 0.99
  return (
    <div className={`fv ${full ? 'full' : ''}`}>
      <div className="fv-pane" ref={pane} onScroll={measure} onPointerDown={drag} tabIndex={0} role="group" aria-label={`${alt} 확대 화면. 밀어서 움직일 수 있어요`}>
        <img src={src} alt={alt} draggable={false} style={{ width: `${zoom * 100}%` }} onLoad={loaded} />
      </div>
      {!whole && (
        <div className={`fv-map ${left ? 'left' : ''}`} ref={map} onPointerDown={jump} onPointerMove={jump} onLostPointerCapture={() => (mapping.current = false)} aria-hidden="true">
          <img src={src} alt="" draggable={false} />
          <i style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />
        </div>
      )}
      <div className="fv-zoom" role="group" aria-label="크기">
        <button type="button" aria-label="크게" disabled={zoom >= MAX} onClick={() => zoomTo(zoom * 1.4)}>+</button>
        <button type="button" aria-label="작게" disabled={zoom <= min + 0.001} onClick={() => zoomTo(zoom / 1.4)}>−</button>
      </div>
    </div>
  )
}

export function FlyerViewer({ photos, alt }: { photos: string[]; alt: string }) {
  const [at, setAt] = useState(0)
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (open) dialog.current?.showModal() }, [open])
  const turn = photos.length > 1 && (
    <>
      <button type="button" className="btn line small" disabled={!at} onClick={() => setAt(at - 1)}>이전 장</button>
      <button type="button" className="btn line small" disabled={at === photos.length - 1} onClick={() => setAt(at + 1)}>다음 장</button>
    </>
  )
  return (
    <>
      <Pane key={`a${at}`} src={photos[at]} alt={alt} />
      <div className="row two-btn">{turn}<button type="button" className="btn line small" onClick={() => setOpen(true)}>화면 가득 보기</button></div>
      <dialog className="fv-dialog" ref={dialog} aria-label={alt} onClose={() => setOpen(false)}>
        {open && <><Pane key={`b${at}`} src={photos[at]} alt={alt} full /><div className="row two-btn">{turn}<button type="button" className="btn small" onClick={() => dialog.current?.close()}><Icon name="back" />닫기</button></div></>}
      </dialog>
    </>
  )
}
