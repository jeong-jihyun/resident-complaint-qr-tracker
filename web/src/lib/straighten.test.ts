import { expect, test } from 'vitest'
import { convex, warp } from './straighten'

test('네 모서리가 그대로 맞는다', () => {
  const q = [{ x: 30, y: 20 }, { x: 410, y: 60 }, { x: 380, y: 590 }, { x: 10, y: 540 }]
  const [a, b, c, d, e, f, g, h] = warp(300, 400, q)
  ;[[0, 0], [300, 0], [300, 400], [0, 400]].forEach(([x, y], i) => {
    const z = g * x + h * y + 1
    expect((a * x + b * y + c) / z).toBeCloseTo(q[i].x, 6)
    expect((d * x + e * y + f) / z).toBeCloseTo(q[i].y, 6)
  })
})
test('꼬인 모서리는 거절한다', () => {
  expect(convex([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }])).toBe(true)
  expect(convex([{ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }])).toBe(false)
})
