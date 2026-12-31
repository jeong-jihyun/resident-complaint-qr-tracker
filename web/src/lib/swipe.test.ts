import { describe, expect, it } from 'vitest'
import { swipeStep } from './swipe'

describe('옆으로 밀기', () => {
  it('왼쪽으로 밀면 다음, 오른쪽으로 밀면 앞', () => {
    expect(swipeStep(-120, 10, 200)).toBe(1)
    expect(swipeStep(120, -10, 200)).toBe(-1)
  })
  it('짧거나, 위아래로 움직였거나, 천천히 움직인 것은 넘기지 않는다', () => {
    expect(swipeStep(-40, 0, 200)).toBe(0)
    expect(swipeStep(-120, 90, 200)).toBe(0)
    expect(swipeStep(-120, 0, 900)).toBe(0)
  })
})
