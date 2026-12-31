import { useEffect, useRef, useState } from 'react'
import { shrinkPhoto } from '../lib/image'
import { MAX_PHOTOS, takePhotos } from '../lib/reportForm'
import { Icon } from './Icon'
import { Img } from './Skeleton'

export interface Photo {
  id: string
  /** 이미 저장된 사진이면 없다 */
  blob?: Blob
  url: string
}

/** 화면에 보일 사진: 고르는 중인 사진이나 저장된 사진 주소 */
type Shown = Pick<Photo, 'id' | 'url'>
export const shown = (urls: string[]): Shown[] => urls.map((url) => ({ id: url, url }))

export function PhotoGrid({ photos, onRemove, children }: { photos: Shown[]; onRemove?: (id: string) => void; children?: React.ReactNode }) {
  const [open, setOpen] = useState<number | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (open !== null && !dialog.current?.open) dialog.current?.showModal()
  }, [open])
  const move = (d: number) => setOpen((o) => ((o ?? 0) + d + photos.length) % photos.length)
  return (
    <>
      <div className="photos">
        {children}
        {photos.map((p, i) => (
          <div key={p.id}>
            <button type="button" className="view" onClick={() => setOpen(i)} aria-label={`사진 ${i + 1} 크게 보기`}>
              <Img src={p.url} alt="" />
            </button>
            {onRemove && (
              <button type="button" className="del" onClick={() => onRemove(p.id)} aria-label={`사진 ${i + 1} 지우기`}>
                <span>×</span>
              </button>
            )}
          </div>
        ))}
      </div>
      <dialog ref={dialog} onClose={() => setOpen(null)}>
        {open !== null && photos[open] && (
          <div className="big">
            <b>
              사진 {open + 1}/{photos.length}
            </b>
            <img src={photos[open].url} alt={`크게 본 사진 ${open + 1}`} />
            <div className="row">
              {photos.length > 1 && (
                <>
                  <button type="button" className="btn line" onClick={() => move(-1)}>이전</button>
                  <button type="button" className="btn line" onClick={() => move(1)}>다음</button>
                </>
              )}
              <button type="button" className="btn" onClick={() => dialog.current?.close()}>닫기</button>
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}

// 요즘 안드로이드는 사진 고르기 창에 카메라가 없어 따로 둔다
const touch = matchMedia('(pointer: coarse)').matches

function PickButton({ label, camera, disabled, onPick }: { label: string; camera?: boolean; disabled: boolean; onPick: (f: File[]) => void }) {
  return (
    <label>
      <Icon name={camera ? 'cam' : 'photo'} />
      {label}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={!camera}
        capture={camera ? 'environment' : undefined}
        disabled={disabled}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) onPick(files)
        }}
      />
    </label>
  )
}

interface PickerProps {
  photos: Photo[]
  onChange: (p: Photo[]) => void
  title?: string
  note?: string
  /** 다른 카드 안에 넣을 때 테두리를 뺀다 */
  plain?: boolean
}

export function PhotoPicker({ photos, onChange, title = '사진', note = '얼굴, 차량 번호, 집 안이 보이지 않게 찍어 주세요.', plain }: PickerProps) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function add(files: File[]) {
    const { take, message: limit } = takePhotos(photos.length, files.length)
    const notes = limit ? [limit] : []
    const added: Photo[] = []
    setBusy(true)
    for (const f of files.slice(0, take)) {
      try {
        const blob = await shrinkPhoto(f)
        added.push({ id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob) })
      } catch (e) {
        notes.push((e as Error).message)
      }
    }
    setBusy(false)
    setMessage([...new Set(notes)].join('. '))
    onChange([...photos, ...added])
  }

  function remove(id: string) {
    const gone = photos.find((p) => p.id === id)
    if (gone) URL.revokeObjectURL(gone.url)
    setMessage('')
    onChange(photos.filter((p) => p.id !== id))
  }

  return (
    <div className={plain ? '' : 'card'}>
      <div className="row between">
        <span className="label">{title} <small>선택</small></span>
        <b aria-live="polite">{busy ? '넣는 중…' : `${photos.length}/${MAX_PHOTOS}장`}</b>
      </div>
      {!plain && <p className="sub sm gap">한 번에 여러 장을 고를 수 있어요. 가까이 한 장, 멀리서 한 장이면 찾기 쉽습니다.</p>}
      {plain && <p className="sub sm gap">한 번에 여러 장을 고를 수 있어요.</p>}
      <PhotoGrid photos={photos} onRemove={remove}>
        {photos.length < MAX_PHOTOS && (
          <>
            {touch && <PickButton label="카메라" camera disabled={busy} onPick={add} />}
            <PickButton label={touch ? '앨범에서' : '사진 추가'} disabled={busy} onPick={add} />
          </>
        )}
      </PhotoGrid>
      {message && <p className="err" role="alert">{message}</p>}
      <p className="sub sm after">{note} 촬영 위치 정보는 자동으로 지웁니다.</p>
    </div>
  )
}
