// 비스듬히 찍힌 종이를 네 모서리에 맞춰 반듯하게 편다
export interface Pt { x: number; y: number }

/** 직사각형(w×h)의 점을 네 모서리(왼위, 오른위, 오른아래, 왼아래)가 만드는 사각형의 점으로 옮기는 계수 8개 */
export function warp(w: number, h: number, q: Pt[]): number[] {
  const from = [[0, 0], [w, 0], [w, h], [0, h]]
  const m = from.flatMap(([x, y], i) => [[x, y, 1, 0, 0, 0, -x * q[i].x, -y * q[i].x, q[i].x], [0, 0, 0, x, y, 1, -x * q[i].y, -y * q[i].y, q[i].y]])
  for (let c = 0; c < 8; c++) {
    let best = c
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[best][c])) best = r
    ;[m[c], m[best]] = [m[best], m[c]]
    if (Math.abs(m[c][c]) < 1e-9) throw new Error('모서리를 다시 맞춰 주세요')
    for (let r = 0; r < 8; r++) if (r !== c) { const k = m[r][c] / m[c][c]; for (let j = c; j < 9; j++) m[r][j] -= k * m[c][j] }
  }
  return m.map((row, i) => row[8] / row[i])
}

/** 네 점이 안쪽으로 접히거나 꼬이지 않은 사각형인지 */
export function convex(q: Pt[]) {
  const turn = q.map((a, i) => { const b = q[(i + 1) % 4]; const c = q[(i + 2) % 4]; return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) })
  return turn.every((t) => t > 0)
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

export async function straighten(photo: Blob, corners: Pt[]): Promise<Blob> {
  const bitmap = await createImageBitmap(photo)
  const src = document.createElement('canvas')
  src.width = bitmap.width
  src.height = bitmap.height
  const sc = src.getContext('2d', { willReadFrequently: true })!
  sc.drawImage(bitmap, 0, 0)
  bitmap.close()
  const q = corners.map((c) => ({ x: c.x * src.width, y: c.y * src.height }))
  const w = Math.round(Math.max(dist(q[0], q[1]), dist(q[3], q[2])))
  const h = Math.round(Math.max(dist(q[0], q[3]), dist(q[1], q[2])))
  if (w < 50 || h < 50 || !convex(q)) throw new Error('모서리를 다시 맞춰 주세요')
  const [a, b, c, d, e, f, g, i] = warp(w, h, q)
  const S = sc.getImageData(0, 0, src.width, src.height)
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const oc = out.getContext('2d')!
  const O = oc.createImageData(w, h)
  const [sw, sh, s, o] = [S.width, S.height, S.data, O.data]
  for (let y = 0, k = 0; y < h; y++)
    for (let x = 0; x < w; x++, k += 4) {
      const z = g * x + i * y + 1
      const u = Math.min(sw - 1.001, Math.max(0, (a * x + b * y + c) / z))
      const v = Math.min(sh - 1.001, Math.max(0, (d * x + e * y + f) / z))
      const x0 = u | 0
      const y0 = v | 0
      const [fx, fy, p] = [u - x0, v - y0, (y0 * sw + x0) * 4]
      for (let n = 0; n < 3; n++) o[k + n] = (s[p + n] * (1 - fx) + s[p + 4 + n] * fx) * (1 - fy) + (s[p + sw * 4 + n] * (1 - fx) + s[p + sw * 4 + 4 + n] * fx) * fy
      o[k + 3] = 255
    }
  oc.putImageData(O, 0, 0)
  const { toJpeg } = await import('./image')
  return toJpeg(out)
}
