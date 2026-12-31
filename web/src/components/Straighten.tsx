import { useEffect, useRef, useState } from 'react'
import { straighten, type Pt } from '../lib/straighten'

const START: Pt[] = [{ x: 0.06, y: 0.06 }, { x: 0.94, y: 0.06 }, { x: 0.94, y: 0.94 }, { x: 0.06, y: 0.94 }]
const NAMES = ['왼쪽 위', '오른쪽 위', '오른쪽 아래', '왼쪽 아래']
const clamp = (n: number) => Math.min(1, Math.max(0, n))

/** 종이 전단지의 네 모서리를 맞춰 반듯하게 편다 */
export function Straighten({ url, blob, onDone, onClose }: { url: string; blob: Blob; onDone: (b: Blob) => void; onClose: () => void }) {
  const [q, setQ] = useState(START)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  const put = (i: number, p: Pt) => { setError(''); setQ((old) => old.map((o, n) => (n === i ? { x: clamp(p.x), y: clamp(p.y) } : o))) }
  const drag = (i: number) => (e: React.PointerEvent) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = box.current!.getBoundingClientRect()
    put(i, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height })
  }
  const key = (i: number) => (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!step) return
    e.preventDefault()
    put(i, { x: q[i].x + step[0] * 0.01, y: q[i].y + step[1] * 0.01 })
  }
  async function run() {
    setBusy(true)
    // '펴는 중' 글자가 먼저 보이게 한 박자 쉬고 계산한다
    await new Promise((r) => setTimeout(r, 30))
    await straighten(blob, q).then(onDone, (e: Error) => { setError(e.message); setBusy(false) })
  }
  return (
    <dialog className="fix" ref={dialog} aria-labelledby="fix-title" onClose={onClose}>
      <h2 id="fix-title">종이의 네 모서리를 맞춰 주세요</h2>
      <div className="fix-area">
        <div className="fix-box" ref={box}>
          <img src={url} alt="펼 전단지" draggable={false} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points={q.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')} /></svg>
          {q.map((p, i) => <button type="button" key={i} aria-label={`${NAMES[i]} 모서리. 화살표로도 움직여요`} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }} onPointerDown={drag(i)} onPointerMove={drag(i)} onKeyDown={key(i)} />)}
        </div>
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      <div className="row two-btn">
        <button type="button" className="btn line" disabled={busy} onClick={() => dialog.current?.close()}>그대로 쓰기</button>
        <button type="button" className="btn" disabled={busy} onClick={run}>{busy ? '펴는 중…' : '반듯하게 펴기'}</button>
      </div>
    </dialog>
  )
}
