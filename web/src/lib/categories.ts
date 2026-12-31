export const CATEGORIES = ['시설', '청소', '소음', '주차', '안전', '기타'] as const
export type Category = (typeof CATEGORIES)[number]
export const isCategory = (v: string | null): v is Category => CATEGORIES.includes(v as Category)
