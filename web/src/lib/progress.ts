const STEP: Record<string, number> = { 접수됨: 1, '확인 중': 1, 배정됨: 2, '처리 중': 3, 보류: 3, '재검토 요청': 3, 완료: 4 }
/** 진행 막대에서 채울 칸 수. 반려와 취소는 막대를 보이지 않으므로 0 */
export const stepOf = (status: string) => STEP[status] ?? 0
