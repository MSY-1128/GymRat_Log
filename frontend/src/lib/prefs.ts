import { useSyncExternalStore } from 'react';

/**
 * 이 브라우저에만 저장하는 화면 표시 설정. 서버에 저장하지 않는다.
 * 저장소가 막혀 있거나(사생활 보호 모드 등) 값이 깨져 있으면 기본값을 쓴다.
 */
function createPref<T>(key: string, fallback: T, valid: (v: unknown) => v is T) {
  const listeners = new Set<() => void>();
  const read = (): T => {
    try {
      const raw = localStorage.getItem(key);
      if (raw == null) return fallback;
      const v: unknown = JSON.parse(raw);
      return valid(v) ? v : fallback;
    } catch {
      return fallback;
    }
  };
  let value = read();
  const set = (next: T) => {
    value = next;
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // 저장이 막혀 있어도 이번 화면에서는 적용
    }
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  const use = (): [T, (next: T) => void] => [useSyncExternalStore(subscribe, () => value, () => fallback), set];
  /** 테스트용: 저장소에서 다시 읽는다 */
  const reload = () => {
    value = read();
    listeners.forEach((l) => l());
  };
  return { use, set, reload };
}

const oneOf =
  <T extends string>(...values: T[]) =>
  (v: unknown): v is T =>
    typeof v === 'string' && (values as string[]).includes(v);

/** 목표 막대: 섭취량 / 남은 양 */
export type TargetView = 'consumed' | 'remaining';
export const targetViewPref = createPref<TargetView>('fitlog.targetView', 'consumed', oneOf('consumed', 'remaining'));

/** 세 번째 링: 목표 대비 남음(기본, 운동 미가산) / 밸런스(소모 추정 − 섭취) */
export type RingMode = 'TARGET' | 'BALANCE';

/** 다이어리 행 오른쪽 숫자 */
export type DiaryColumn = 'kcal' | 'protein' | 'carbs' | 'fat' | 'sodium';
export const DIARY_COLUMNS: { value: DiaryColumn; label: string }[] = [
  { value: 'kcal', label: '열량' },
  { value: 'protein', label: '단백질' },
  { value: 'carbs', label: '탄수화물' },
  { value: 'fat', label: '지방' },
  { value: 'sodium', label: '나트륨' },
];

/** 목표 막대 아래에 띄울 제한 영양소(강조 목표) */
export type HighlightKey = 'SODIUM' | 'SUGARS' | 'SATURATED_FAT';
export const HIGHLIGHTS: { value: HighlightKey; label: string }[] = [
  { value: 'SODIUM', label: '나트륨' },
  { value: 'SUGARS', label: '당류' },
  { value: 'SATURATED_FAT', label: '포화지방' },
];

export interface DisplayPrefs {
  /** 오늘 화면의 에너지 요약(링 3개) */
  showEnergy: boolean;
  ringMode: RingMode;
  diaryColumn: DiaryColumn;
  highlights: HighlightKey[];
}

export const DEFAULT_DISPLAY: DisplayPrefs = {
  showEnergy: true,
  ringMode: 'TARGET',
  diaryColumn: 'kcal',
  highlights: [],
};

const isRingMode = oneOf<RingMode>('TARGET', 'BALANCE');
const isColumn = oneOf<DiaryColumn>('kcal', 'protein', 'carbs', 'fat', 'sodium');
const isHighlight = oneOf<HighlightKey>('SODIUM', 'SUGARS', 'SATURATED_FAT');

function isDisplay(v: unknown): v is DisplayPrefs {
  if (typeof v !== 'object' || v == null) return false;
  const d = v as Record<string, unknown>;
  return (
    typeof d.showEnergy === 'boolean' &&
    isRingMode(d.ringMode) &&
    isColumn(d.diaryColumn) &&
    Array.isArray(d.highlights) &&
    d.highlights.every(isHighlight)
  );
}

export const displayPref = createPref<DisplayPrefs>('fitlog.display', DEFAULT_DISPLAY, isDisplay);

export function useDisplayPrefs(): [DisplayPrefs, (patch: Partial<DisplayPrefs>) => void] {
  const [value, set] = displayPref.use();
  return [value, (patch) => set({ ...value, ...patch })];
}

/** 계속 추가: 음식을 추가한 뒤 창을 닫지 않음 */
export const keepAddingPref = createPref<boolean>('fitlog.keepAdding', false, (v): v is boolean => typeof v === 'boolean');
