import { describe, expect, it } from 'vitest';
import { addDays, isValidDateString, parseLocalDate, toLocalDateString } from './date';
import { formatGram, formatKcal } from './format';
import { dropDateParamOnLoad } from './useSelectedDate';
import { groupByName, restaurantPortion } from './mfdsMenu';
import type { ExternalFood } from '../api/types';

describe('date utils (local, no UTC shift)', () => {
  it('formats a local date without converting to UTC', () => {
    // 로컬 23:30 — toISOString()이었다면 시간대에 따라 다음/이전 날짜가 될 수 있다.
    expect(toLocalDateString(new Date(2026, 0, 31, 23, 30))).toBe('2026-01-31');
    expect(toLocalDateString(new Date(2026, 2, 1, 0, 5))).toBe('2026-03-01');
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2026-03-10', -6)).toBe('2026-03-04');
  });

  it('rejects invalid dates', () => {
    expect(isValidDateString('2026-02-30')).toBe(false);
    expect(isValidDateString('2026-13-01')).toBe(false);
    expect(isValidDateString('20260101')).toBe(false);
    expect(isValidDateString(null)).toBe(false);
    expect(parseLocalDate('2026-12-31')?.getDate()).toBe(31);
  });
});

describe('display rounding', () => {
  it('rounds kcal to integers and macros to one decimal', () => {
    expect(formatKcal(547.5)).toBe('548');
    expect(formatKcal(-47.5)).toBe('-48');
    expect(formatKcal(1978.4)).toBe('1,978');
    expect(formatKcal(null)).toBe('—');
    expect(formatGram(1.1988)).toBe('1.2');
    expect(formatGram(52.45)).toBe('52.5');
    expect(formatGram(0)).toBe('0.0');
  });
});

describe('dropDateParamOnLoad', () => {
  it('removes a stale ?date so a fresh open starts from today and keeps other params', () => {
    window.history.replaceState(null, '', '/meals?date=2026-11-25&tab=x#top');
    dropDateParamOnLoad();
    expect(window.location.pathname).toBe('/meals');
    expect(window.location.search).toBe('?tab=x');
    expect(window.location.hash).toBe('#top');
    window.history.replaceState(null, '', '/');
  });
});

describe('mfdsMenu', () => {
  const item = (over: Partial<ExternalFood>): ExternalFood => ({
    externalCode: 'X', name: '김치찌개', makerName: null, dbGroupName: '음식', dbClassName: '품목대표', restaurant: false,
    category: '찌개 및 전골류', kcal: 40, carbsG: 1, proteinG: 1, fatG: 1, sugarsG: null, sodiumMg: null,
    saturatedFatG: null, servingGrams: 400, basisLabel: '100g', volumeBased: false, missingNutrients: [],
    importedFoodId: null, ...over,
  });

  it('groups by name ignoring spaces and picks the median kcal, preferring an imported one', () => {
    const g = groupByName([
      item({ externalCode: 'a', kcal: 61 }),
      item({ externalCode: 'b', name: '김치 찌개', kcal: 19 }),
      item({ externalCode: 'c', kcal: 35 }),
      item({ externalCode: 'd', name: '된장찌개', kcal: 50 }),
    ]);
    expect(g).toHaveLength(2);
    expect(g[0]!.rep.externalCode).toBe('c');
    expect(g[0]!.others.map((f) => f.externalCode)).toEqual(['a', 'b']);
    // 짝수 개면 낮은 쪽 가운데
    expect(groupByName([item({ externalCode: 'a', kcal: 10 }), item({ externalCode: 'b', kcal: 20 })])[0]!.rep.externalCode).toBe('a');
    // 이미 가져온 항목이 대표
    expect(
      groupByName([item({ externalCode: 'a', kcal: 10 }), item({ externalCode: 'b', kcal: 20, importedFoodId: 5 }), item({ externalCode: 'c', kcal: 30 })])[0]!
        .rep.externalCode,
    ).toBe('b');
  });

  it('suggests a restaurant portion only for dishes with a small source serving', () => {
    expect(restaurantPortion(item({ servingGrams: 200 }))).toBe(400);
    expect(restaurantPortion(item({ servingGrams: 400 }))).toBeNull();
    expect(restaurantPortion(item({ servingGrams: null, category: '볶음류' }))).toBe(250);
    expect(restaurantPortion(item({ servingGrams: 100, restaurant: true }))).toBeNull();
    expect(restaurantPortion(item({ servingGrams: 30, dbClassName: '상용제품' }))).toBeNull();
    expect(restaurantPortion(item({ servingGrams: 30, category: '과자류' }))).toBeNull();
  });
});
