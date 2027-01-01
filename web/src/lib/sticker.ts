import { encode } from 'uqr'
import { SITE } from './paths'

export const qrUrl = (token: string) => `${SITE}/r/${token}`
/** QR을 한 줄짜리 SVG 길로 만든다. 둘레에 표준 여백 4칸을 둔다 */
export const qrPath = (token: string) => qrOf(qrUrl(token))
export function qrOf(url: string) {
  const { data, size } = encode(url, { ecc: 'M', border: 4 })
  let d = ''
  data.forEach((row, y) => row.forEach((on, x) => (d += on ? `M${x} ${y}h1v1h-1z` : '')))
  return { d, size }
}

/** 안내판을 그림 파일로 만든다. 인쇄가 안 되는 휴대폰에서 인쇄소나 PC로 보낼 때 쓴다 */
export async function stickerImage(place: { name: string; token: string }, complex: string): Promise<Blob> {
  const [W, H] = [1240, 1754]
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')!
  const font = (weight: number, px: number) => `${weight} ${px}px "Pretendard Variable", Pretendard, sans-serif`
  await Promise.all([700, 500].map((w) => document.fonts.load(font(w, 90), `불편한 점이 있나요?찍고 알려 주세요로그인 없이 1분 접수${place.name}${complex}`)))
  c.fillStyle = '#c24e0e'
  c.fillRect(0, 0, W, H)
  c.fillStyle = '#fff'
  c.textAlign = 'center'
  const line = (text: string, y: number, weight: number, px: number) => {
    c.font = font(weight, px)
    while (c.measureText(text).width > W - 120 && px > 30) c.font = font(weight, (px -= 4))
    c.fillText(text, W / 2, y)
  }
  line('불편한 점이 있나요?', 210, 700, 112)
  line('찍고 알려 주세요', 350, 700, 112)
  const side = 860
  c.beginPath()
  c.roundRect((W - side) / 2, 450, side, side, 48)
  c.fill()
  const { d, size } = qrPath(place.token)
  c.save()
  c.translate((W - side) / 2 + 20, 470)
  c.scale((side - 40) / size, (side - 40) / size)
  c.fillStyle = '#1f1f1f'
  c.fill(new Path2D(d))
  c.restore()
  line(place.name, 1450, 700, 84)
  line('로그인 없이 1분 접수', 1550, 500, 52)
  line(`${complex} 관리사무소`, 1660, 500, 44)
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('그림을 만들지 못했어요'))), 'image/png'))
}
