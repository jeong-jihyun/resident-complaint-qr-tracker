import { expect, it } from 'vitest'
import { NEXT, stepOf, toward } from './progress'

it('상태 이름 뒤 조사가 맞는다', () => {
  expect(['완료', '반려', '보류', '확인 중', '처리 중'].map(toward)).toEqual(['완료로', '반려로', '보류로', '확인 중으로', '처리 중으로'])
})
it('끝난 민원은 더 바꿀 수 없고, 다음 상태는 모두 아는 상태다', () => {
  for (const s of ['완료', '반려', '취소']) expect(NEXT[s]).toBeUndefined()
  for (const s of Object.values(NEXT).flat()) expect(s === '반려' || stepOf(s) > 0).toBe(true)
})
