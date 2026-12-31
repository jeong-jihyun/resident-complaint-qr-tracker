const STEP: Record<string, number> = { 접수됨: 1, '확인 중': 1, 배정됨: 2, '처리 중': 3, 보류: 3, '재검토 요청': 3, 완료: 4 }
/** 진행 막대에서 채울 칸 수. 반려와 취소는 막대를 보이지 않으므로 0 */
export const stepOf = (status: string) => STEP[status] ?? 0

/** 지금 상태에서 직원이 바꿀 수 있는 상태. 최종 판단은 DB 함수 kok_office_status가 한다 */
export const NEXT: Record<string, string[]> = {
  접수됨: ['확인 중', '반려'], '확인 중': ['보류', '반려'], 배정됨: ['처리 중', '보류'], '처리 중': ['완료', '보류'], 보류: ['처리 중', '반려'], '재검토 요청': ['처리 중'],
}
export const needsMemo = (to: string) => ['완료', '보류', '반려'].includes(to)
/** 받침에 맞는 '로/으로' */
export const toward = (word: string) => {
  const last = (word.charCodeAt(word.length - 1) - 0xac00) % 28
  return word + (last === 0 || last === 8 ? '로' : '으로')
}
