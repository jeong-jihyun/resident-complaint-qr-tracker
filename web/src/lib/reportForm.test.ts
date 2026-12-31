import { describe, expect, it } from 'vitest'
import { emptyForm, takePhotos, validateStep } from './reportForm'

describe('접수 입력 확인', () => {
  it('내용이 비었거나 빈칸뿐이면 막는다', () => {
    expect(validateStep(1, emptyForm).text).toBeTruthy()
    expect(validateStep(1, { ...emptyForm, text: '   ' }).text).toBeTruthy()
    expect(validateStep(1, { ...emptyForm, text: '조명이 꺼졌어요' })).toEqual({})
  })
  it('200자를 넘으면 막는다', () => {
    expect(validateStep(1, { ...emptyForm, text: '가'.repeat(200) })).toEqual({})
    expect(validateStep(1, { ...emptyForm, text: '가'.repeat(201) }).text).toContain('200자')
  })
  it('이메일은 비워도 되고, 적었으면 형식을 본다', () => {
    const ok = { ...emptyForm, agreed: true }
    expect(validateStep(2, ok)).toEqual({})
    expect(validateStep(2, { ...ok, email: 'abc' }).email).toBeTruthy()
    expect(validateStep(2, { ...ok, email: 'a@b.co' })).toEqual({})
  })
  it('안내 확인이 없으면 막는다', () => {
    expect(validateStep(2, emptyForm).agreed).toBeTruthy()
  })
  it('사진은 모두 합쳐 10장까지 받는다', () => {
    expect(takePhotos(0, 10)).toEqual({ take: 10 })
    expect(takePhotos(8, 5).take).toBe(2)
    expect(takePhotos(10, 1).message).toBeTruthy()
  })
})
