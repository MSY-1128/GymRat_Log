import type { MealType } from '../api/types';

/** 지금 시각으로 끼니를 고른다(음식 추가 기본값). */
export function defaultMealType(now: Date = new Date()): MealType {
  const h = now.getHours();
  if (h < 10) return 'BREAKFAST';
  if (h < 15) return 'LUNCH';
  if (h < 21) return 'DINNER';
  return 'SNACK';
}
