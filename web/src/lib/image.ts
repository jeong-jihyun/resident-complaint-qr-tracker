const MAX_SIDE = 1280
/** 전단지는 작은 글자까지 읽혀야 해서 더 크게 둔다 */
export const FLYER_SIDE = 2000
const MAX_BYTES = 1.4 * 1024 * 1024

/** 사진을 줄이고 다시 저장한다. 다시 그리는 과정에서 촬영 위치 같은 숨은 정보가 사라진다 */
export async function shrinkPhoto(file: File, side = MAX_SIDE): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('jpg, png, webp 사진만 올릴 수 있어요')
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('열 수 없는 사진이에요. 다른 사진을 골라 주세요')
  })
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return toJpeg(canvas)
}

export async function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  for (const quality of [0.8, 0.6, 0.4]) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', quality))
    if (blob && blob.size <= MAX_BYTES) return blob
  }
  throw new Error('사진을 처리하지 못했어요. 다른 사진을 골라 주세요')
}
