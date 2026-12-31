import { useEffect, useRef, useState } from 'react'

const SLIDES = [
  { src: '/photos/kids.jpg', alt: '아파트 단지 놀이터에서 뛰노는 아이들과 벤치에 앉은 부모', text: ['아이들이 마음껏 뛰노는', '안전한 단지'], at: '42% 62%' },
  { src: '/photos/walk.jpg', alt: '벚꽃 핀 단지 산책로를 함께 걷는 어르신들', text: ['느긋하게 걷는 산책길,', '작은 불편도 바로'], at: '48% 55%' },
  { src: '/photos/garden.jpg', alt: '소나무와 벚꽃, 잔디밭이 있는 단지 중앙 정원', text: ['살기 좋은 단지,', '함께 돌보는 공간'], at: '50% 48%' },
]

export function PhotoSlider() {
  const box = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(0)
  const [auto, setAuto] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    if (!auto) return
    const timer = setInterval(() => {
      const el = box.current
      if (!el || !el.clientWidth || document.hidden) return
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % SLIDES.length
      el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
    }, 5000)
    return () => clearInterval(timer)
  }, [auto])

  return (
    <section className="art" aria-label="단지 풍경 사진">
      <div
        className="slides"
        ref={box}
        tabIndex={0}
        onScroll={(e) => setNow(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {SLIDES.map((s, i) => (
          <figure key={s.src}>
            <img src={s.src} alt={s.alt} style={{ objectPosition: s.at }} fetchPriority={i ? 'low' : 'high'} />
            <figcaption>
              {s.text[0]}
              <br />
              {s.text[1]}
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="dots">
        <span>
          {now + 1}/{SLIDES.length}
        </span>
        <button onClick={() => setAuto(!auto)} aria-label={auto ? '자동 넘김 멈추기' : '자동 넘김 시작'}>
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
            <path d={auto ? 'M9 6v12M15 6v12' : 'M8 5l11 7-11 7z'} />
          </svg>
        </button>
      </div>
    </section>
  )
}
