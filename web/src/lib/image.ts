const MAX_SIDE = 1600

/** 사진을 줄이고 다시 저장한다. 다시 그리는 과정에서 촬영 위치 같은 숨은 정보가 사라진다 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('jpg, png, webp 사진만 올릴 수 있어요')
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('열 수 없는 사진이에요. 다른 사진을 골라 주세요')
  })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((ok, fail) =>
    canvas.toBlob((b) => (b ? ok(b) : fail(new Error('사진을 처리하지 못했어요'))), 'image/jpeg', 0.82),
  )
}
