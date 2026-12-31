import { useState } from 'react'
import { Icon } from './Icon'

export const CopyLink = ({ token }: { token: string }) => <CopyButton url={`${location.origin}/s/${token}`} label="조회 링크 복사" />

/** 주소 복사. 복사가 막힌 브라우저에서는 주소를 보여 주고 직접 복사하게 한다 */
export function CopyButton({ url, label }: { url: string; label: string }) {
  const [state, setState] = useState<'' | 'done' | 'blocked'>('')
  return (
    <>
      <button className="btn line full" onClick={() => navigator.clipboard ? navigator.clipboard.writeText(url).then(() => setState('done'), () => setState('blocked')) : setState('blocked')}>
        <Icon name={state === 'done' ? 'ok' : 'link'} />
        <span aria-live="polite">{state === 'done' ? '복사했어요' : label}</span>
      </button>
      {state === 'blocked' && (
        <label className="sub sm">
          복사가 막혀 있어요. 아래 주소를 길게 눌러 복사해 주세요
          <input type="text" readOnly value={url} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  )
}
