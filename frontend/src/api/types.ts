// 서버 DTO 타입. 숫자 값은 서버 계산값(반올림 전)이며 화면에서 반올림한다.

export type SexForFormula = 'MALE' | 'FEMALE';
export type Goal = 'LOSE' | 'MAINTAIN' | 'GAIN';
export type MealType = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';
export type Source = 'DEMO' | 'USER' | 'MFDS' | 'CATALOG';
export type MfdsKind = 'GENERIC' | 'BRAND' | 'ALL';
/** 기초대사량 계산 방식: 키·몸무게 공식 / 체지방률(제지방량) 공식 / 측정기 값 */
export type BmrMethod = 'FORMULA' | 'BODY_FAT' | 'MEASURED';

export interface User {
  id: number;
  username: string;
}

/** 탄수화물·지방 목표 방식: 열량 목표를 비율로 나눔 · 고정 g */
export type MacroMode = 'RATIO' | 'FIXED';

/** 하루 영양소 목표(g). 모르면 null */
export interface MacroTargets {
  kcal: number | null;
  proteinG: number;
  /** LEAN_MASS: 제지방 1kg당 목표 · BODY_WEIGHT: 제지방량이 없어 체중 × 1.6g */
  proteinBasis: 'LEAN_MASS' | 'BODY_WEIGHT';
  carbsG: number | null;
  fatG: number | null;
  mode: MacroMode;
  fatPct: number;
}

export interface Credentials {
  username: string;
  password: string;
}

export interface Profile {
  id: number;
  age: number;
  sexForFormula: SexForFormula | null;
  heightCm: number;
  weightKg: number;
  activityFactor: number;
  goal: Goal;
  dailyTargetKcal: number | null;
  bmrMethod: BmrMethod;
  /** 실제로 계산에 쓴 방식(측정값이 없으면 FORMULA). BMR을 못 구하면 null */
  bmrAppliedMethod: BmrMethod | null;
  /** BODY_FAT·MEASURED로 계산했을 때 쓴 측정 날짜 */
  bmrMeasuredOn: string | null;
  bmrKcal: number | null;
  tdeeKcal: number | null;
  /** 최근 체지방률 측정으로 구한 제지방량 */
  leanMassKg: number | null;
  leanMassMeasuredOn: string | null;
  /** 단백질 목표(제지방 1kg당 g) */
  proteinGPerKgLean: number | null;
  proteinTargetG: number | null;
  updatedAt: string;
  macroMode: MacroMode;
  /** RATIO에서 지방 열량 비율(%) */
  fatPct: number;
  /** FIXED에서 정한 값(RATIO면 null) */
  carbsTargetG: number | null;
  fatTargetG: number | null;
  /** 계산된 하루 목표 */
  macroTargets: MacroTargets;
}

export interface ProfileInput {
  age: number;
  sexForFormula: SexForFormula | null;
  heightCm: number;
  weightKg: number;
  activityFactor: number;
  goal: Goal;
  dailyTargetKcal: number | null;
  bmrMethod: BmrMethod;
  proteinGPerKgLean: number | null;
  macroMode?: MacroMode;
  fatPct?: number | null;
  carbsTargetG?: number | null;
  fatTargetG?: number | null;
}

export interface Food {
  id: number;
  name: string;
  kcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  servingGrams: number | null;
  source: Source;
  /** 원본이 100mL 기준이라 1mL ≈ 1g으로 근사한 값 */
  volumeBased: boolean;
  /** 100g 기준 당류(g)·나트륨(mg)·포화지방(g). 모르면 null */
  sugarsG: number | null;
  sodiumMg: number | null;
  saturatedFatG: number | null;
  /** 이 사용자가 즐겨찾기(★)했는지 */
  favorite?: boolean;
  /** 1개 무게(g): 내가 정한 값 → 이름으로 찾은 기본값 → null */
  pieceGrams?: number | null;
  /** 개수 단위 이름(알·개·조각·피스) */
  pieceLabel?: string;
  /** pieceGrams가 내가 정한 값인지 */
  pieceCustom?: boolean;
}

/** 최근에 기록한 음식(다시 기록할 때 마지막 양을 기본으로) */
export interface RecentFood {
  food: Food;
  lastGrams: number;
  lastMealType: MealType;
  lastEatenOn: string;
  timesEaten: number;
}

export type RecentSort = 'RECENT' | 'FREQUENT';
export type FoodSort = 'NAME' | 'NAME_DESC';

/** 식약처 식품영양성분DB 검색 결과)(서버가 100g 기준으로 정규화). */
export interface ExternalFood {
  externalCode: string;
  name: string;
  makerName: string | null;
  /** 원본 식품군(음식/가공식품 등) */
  dbGroupName: string | null;
  dbClassName: string | null;
  /** 외식 프랜차이즈 메뉴(식품군 음식 + 상용제품) */
  restaurant: boolean;
  category: string | null;
  kcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  /** 100g 기준. 원본에 없거나 앞뒤가 맞지 않으면 null */
  sugarsG: number | null;
  sodiumMg: number | null;
  saturatedFatG: number | null;
  servingGrams: number | null;
  /** 원본 영양성분 기준량(예: 100g, 100mL) */
  basisLabel: string;
  volumeBased: boolean;
  /** 원본에 값이 없어 0으로 둔 영양소 */
  missingNutrients: ('carbsG' | 'proteinG' | 'fatG')[];
  /** 이미 가져온 경우 FitLog 음식 ID */
  importedFoodId: number | null;
}

export interface ExternalFoodPage extends Page<ExternalFood> {
  /** 이 페이지에서 데이터 부족·오류로 제외한 건수 */
  excluded: number;
  /** 원래 검색어로 결과가 없어 바꿔 찾은 표기(예: 돈까스 → 돈가스). 없으면 null */
  searchedAs?: string | null;
}

/** 바코드로 찾은 제품(식품안전나라). 영양성분은 items에 있다. */
export interface BarcodeProduct {
  barcode: string;
  productName: string | null;
  makerName: string | null;
  category: string | null;
  /** 대표 품목제조보고번호 */
  reportNo: string | null;
  /** 같은 바코드의 보고번호 전체(공장별로 여러 개일 수 있음) */
  reportNos: string[];
  source: string;
}

/** REPORT_NO: 보고번호로 정확히 연결 · NAME: 제품명으로 찾은 후보 · NO_NUTRITION: 영양성분DB에 없음 · NOT_FOUND: 제품 없음 */
export type BarcodeMatch = 'REPORT_NO' | 'NAME' | 'NO_NUTRITION' | 'NOT_FOUND';

export interface BarcodeLookup {
  barcode: string;
  product: BarcodeProduct | null;
  match: BarcodeMatch;
  items: ExternalFood[];
}

export interface FoodInput {
  name: string;
  kcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  servingGrams: number | null;
  /** 선택. 비우면 '정보 없음' */
  sugarsG?: number | null;
  sodiumMg?: number | null;
  saturatedFatG?: number | null;
}

export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
}

/** STRENGTH: 헬스(세트·횟수·무게), TIME: 시간(거리 계수가 있으면 거리도) */
export type ExerciseKind = 'STRENGTH' | 'TIME';
export type BodyPart = 'CHEST' | 'BACK' | 'SHOULDER' | 'LEGS' | 'BICEPS' | 'TRICEPS' | 'FOREARM' | 'CORE';
export type WorkoutMode = 'TIME' | 'DISTANCE' | 'SETS';

export interface Exercise {
  id: number;
  name: string;
  met: number;
  source: Source;
  kind: ExerciseKind;
  energySystem: EnergySystem;
  bodyPart: BodyPart | null;
  /** 시간 운동의 강도별 MET(헬스는 null). met는 보통 강도 */
  metLight: number | null;
  metVigorous: number | null;
  /** 속도별 MET 점. 거리·속도로 강도를 정할 수 있는 운동만 값이 있다 */
  speedMetCurve: SpeedPoint[];
  /** 헬스 종목만 값이 있다 */
  equipment: Equipment | null;
  primaryMuscles: Muscle[];
  secondaryMuscles: Muscle[];
  /** 동작 애니메이션 키(패턴[:변형]) */
  motion: string | null;
}

export interface SpeedPoint {
  speedKmh: number;
  met: number;
}

/** 무산소 / 유산소 / 무산소+유산소 */
export type EnergySystem = 'ANAEROBIC' | 'AEROBIC' | 'MIXED';

export const ENERGY_SYSTEMS: { value: EnergySystem; label: string }[] = [
  { value: 'ANAEROBIC', label: '무산소' },
  { value: 'AEROBIC', label: '유산소' },
  { value: 'MIXED', label: '무산소+유산소' },
];

export const energyLabel = (e: EnergySystem): string => ENERGY_SYSTEMS.find((x) => x.value === e)?.label ?? e;

export type Intensity = 'LIGHT' | 'MODERATE' | 'VIGOROUS';
export type IntensityBasis = 'LEVEL' | 'DISTANCE' | 'SPEED';

export const INTENSITIES: { value: Intensity; label: string }[] = [
  { value: 'LIGHT', label: '가볍게' },
  { value: 'MODERATE', label: '보통' },
  { value: 'VIGOROUS', label: '힘들게' },
];

export const intensityLabel = (i: Intensity): string => INTENSITIES.find((x) => x.value === i)?.label ?? i;

export type Equipment = 'BARBELL' | 'DUMBBELL' | 'MACHINE' | 'CABLE' | 'BODYWEIGHT' | 'KETTLEBELL';

export const EQUIPMENT: { value: Equipment; label: string }[] = [
  { value: 'BARBELL', label: '바벨' },
  { value: 'DUMBBELL', label: '덤벨' },
  { value: 'MACHINE', label: '머신' },
  { value: 'CABLE', label: '케이블' },
  { value: 'BODYWEIGHT', label: '맨몸' },
  { value: 'KETTLEBELL', label: '케틀벨' },
];

export const equipmentLabel = (e: Equipment): string => EQUIPMENT.find((x) => x.value === e)?.label ?? e;

export type Muscle =
  | 'CHEST'
  | 'FRONT_DELT'
  | 'SIDE_DELT'
  | 'REAR_DELT'
  | 'TRAPS'
  | 'LATS'
  | 'MID_BACK'
  | 'LOWER_BACK'
  | 'BICEPS'
  | 'TRICEPS'
  | 'FOREARMS'
  | 'ABS'
  | 'OBLIQUES'
  | 'GLUTES'
  | 'QUADS'
  | 'HAMSTRINGS'
  | 'ADDUCTORS'
  | 'CALVES';

export const MUSCLE_LABELS: Record<Muscle, string> = {
  CHEST: '대흉근',
  FRONT_DELT: '전면 삼각근',
  SIDE_DELT: '측면 삼각근',
  REAR_DELT: '후면 삼각근',
  TRAPS: '승모근',
  LATS: '광배근',
  MID_BACK: '능형근·중부 등',
  LOWER_BACK: '척추기립근',
  BICEPS: '이두근',
  TRICEPS: '삼두근',
  FOREARMS: '전완근',
  ABS: '복직근',
  OBLIQUES: '복사근',
  GLUTES: '둔근',
  QUADS: '대퇴사두근',
  HAMSTRINGS: '햄스트링',
  ADDUCTORS: '내전근',
  CALVES: '종아리',
};

export const BODY_PARTS: { value: BodyPart; label: string }[] = [
  { value: 'CHEST', label: '가슴' },
  { value: 'BACK', label: '등' },
  { value: 'SHOULDER', label: '어깨' },
  { value: 'LEGS', label: '하체' },
  { value: 'BICEPS', label: '이두' },
  { value: 'TRICEPS', label: '삼두' },
  { value: 'FOREARM', label: '전완' },
  { value: 'CORE', label: '복근' },
];

export const bodyPartLabel = (p: BodyPart): string => BODY_PARTS.find((b) => b.value === p)?.label ?? p;

export interface MealEntry {
  id: number;
  date: string;
  mealType: MealType;
  foodId: number;
  grams: number;
  foodNameSnapshot: string;
  kcalPer100Snapshot: number;
  carbsPer100Snapshot: number;
  proteinPer100Snapshot: number;
  fatPer100Snapshot: number;
  calculatedKcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  /** 섭취량 기준. 음식에 정보가 없으면 null */
  sugarsG: number | null;
  sodiumMg: number | null;
  saturatedFatG: number | null;
  /** 입력한 단위. 인분·개면 수량과 단위당 g(아니면 null) */
  unit?: MealUnit;
  quantity?: number | null;
  unitGrams?: number | null;
  /** 단위 이름(알·개·인분, G면 g) */
  unitLabel?: string;
}

/** G: 그램 · SERVING: 인분 · PIECE: 개 */
export type MealUnit = 'G' | 'SERVING' | 'PIECE';

/** 양은 grams 또는 unit(SERVING·PIECE) + quantity. 인분·개의 g 변환은 서버가 한다 */
export interface MealInput {
  date: string;
  mealType: MealType;
  foodId: number;
  grams?: number;
  unit?: MealUnit;
  quantity?: number;
}

export interface WorkoutEntry {
  id: number;
  date: string;
  exerciseId: number;
  mode: WorkoutMode;
  minutes: number | null;
  distanceKm: number | null;
  sets: number | null;
  reps: number | null;
  liftedKg: number | null;
  /** 헬스 볼륨(세트 × 횟수 × 전체 무게. 한쪽당 무게면 × 2) */
  volumeKg: number | null;
  /** 운동 시간(헬스는 세트 × 2.5분 추정) */
  durationMinutes: number;
  bodyPart: BodyPart | null;
  nameSnapshot: string;
  weightKgSnapshot: number;
  metSnapshot: number;
  kcalPerKgKmSnapshot: number | null;
  /** 시간 운동의 강도 기준. 이전 시간 기록은 null(보통) */
  intensityBasis: IntensityBasis | null;
  intensity: Intensity | null;
  speedKmh: number | null;
  energySystem: EnergySystem;
  calculatedKcal: number;
  /** 헬스 무게 기준. 헬스가 아니거나 이전 기록이면 null(= 합계) */
  weightSide: WeightSide | null;
}

/** mode별로 필요한 값만 보낸다. TIME: minutes + (intensity | distanceKm | speedKmh) / SETS: sets·reps·liftedKg */
export interface WorkoutInput {
  date: string;
  exerciseId: number;
  mode: WorkoutMode;
  minutes?: number | null;
  distanceKm?: number | null;
  sets?: number | null;
  reps?: number | null;
  liftedKg?: number | null;
  intensity?: Intensity | null;
  speedKmh?: number | null;
  weightSide?: WeightSide | null;
}

/**
 * 헬스 무게 기준. 좌우가 따로 움직이는 머신·덤벨은 한쪽 무게만 적을 수 있다.
 * BOTH: 전체(합계) 무게 / EACH: 한쪽당, 양쪽 동시 / ALTERNATE: 한쪽당, 한쪽씩 번갈아(한 세트에 횟수 × 2번)
 */
export type WeightSide = 'BOTH' | 'EACH' | 'ALTERNATE';

export const WEIGHT_SIDES: { value: WeightSide; label: string }[] = [
  { value: 'BOTH', label: '전체 무게' },
  { value: 'EACH', label: '한쪽당 · 동시' },
  { value: 'ALTERNATE', label: '한쪽당 · 번갈아' },
];

/** 입력 무게 × 이 수 = 전체 무게. 서버 WeightSide.loadMultiplier와 같다. */
export const loadMultiplier = (s: WeightSide | null | undefined): number => (s === 'EACH' || s === 'ALTERNATE' ? 2 : 1);
/** 한 세트에 실제로 움직이는 횟수(번갈아 하면 × 2). 서버 WeightSide.movementsPerSet와 같다. */
export const movementsPerSet = (s: WeightSide | null | undefined, reps: number): number => (s === 'ALTERNATE' ? reps * 2 : reps);

/** 헬스 1회 수행 시간(초)·세트 사이 휴식(초). 서버 Calculator와 같다. */
export const SECONDS_PER_REP = 3;
export const REST_SECONDS_PER_SET = 120;

/** 헬스 1세트 시간(분) = (횟수 × 3초 + 휴식 120초) ÷ 60, 소수 둘째 자리. 10회면 2.5분. */
export const setMinutes = (reps: number): number =>
  Math.round(((reps * SECONDS_PER_REP + REST_SECONDS_PER_SET) / 60) * 100) / 100;

/** 헬스 체감 강도별 MET 배율(Compendium 웨이트 트레이닝 3.5 · 5.0 · 6.0을 보통 기준으로). 서버 Calculator.strengthMet과 같다. */
export const STRENGTH_EFFORT: Record<Intensity, number> = { LIGHT: 0.7, MODERATE: 1, VIGOROUS: 1.2 };
export const strengthMet = (met: number, i: Intensity): number => Math.round(met * STRENGTH_EFFORT[i] * 100) / 100;

export interface DailySummary {
  date: string;
  consumedKcal: number;
  targetKcal: number | null;
  remainingKcal: number | null;
  exerciseKcal: number;
  exerciseMinutes: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  /** 정보가 있는 기록만 더한 값 */
  sugarsG: number;
  sodiumMg: number;
  saturatedFatG: number;
  mealCount: number;
  /** 정보가 없어 합계에서 빠진 기록 수 */
  sugarsMissing: number;
  sodiumMissing: number;
  saturatedFatMissing: number;
}

export type LimitNutrient = 'SODIUM' | 'SUGARS' | 'SATURATED_FAT';
/** NO_RECORD 기록 없음 · NO_DATA 기록이 모두 정보 없음 · OK 상한의 80% 이하 · NEAR 80~100% · OVER 초과 */
export type LimitStatus = 'NO_RECORD' | 'NO_DATA' | 'OK' | 'NEAR' | 'OVER';

export interface LimitItem {
  nutrient: LimitNutrient;
  label: string;
  unit: string;
  today: number;
  todayMissing: number;
  /** 기록이 있는 날의 하루 평균 */
  average: number | null;
  limit: number;
  limitBasis: string;
  percent: number;
  status: LimitStatus;
  averageStatus: LimitStatus;
}

export interface LimitAdvice {
  nutrient: LimitNutrient;
  level: 'WARN' | 'INFO';
  message: string;
  topFoods: { name: string; mealType: MealType; amount: number }[];
  tips: string[];
}

export interface LimitGuide {
  date: string;
  referenceKcal: number;
  /** TARGET 하루 목표 · TDEE 프로필 계산 · DEFAULT 2,000kcal */
  referenceBasis: 'TARGET' | 'TDEE' | 'DEFAULT';
  averageFrom: string;
  averageDays: number;
  mealCount: number;
  items: LimitItem[];
  advice: LimitAdvice[];
}

export interface PlanNutrition {
  kcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  sugarsG: number | null;
  sodiumMg: number | null;
  saturatedFatG: number | null;
}

export interface PlanItem {
  foodId: number;
  name: string;
  role: 'CARB' | 'PROTEIN' | 'FAT' | 'VEG' | 'FRUIT';
  grams: number;
  nutrition: PlanNutrition;
}

export interface PlanMeal {
  mealType: MealType;
  sharePercent: number;
  target: PlanNutrition;
  total: PlanNutrition;
  items: PlanItem[];
}

export interface MealPlan {
  goal: Goal;
  variant: number;
  /** 식단표의 몸 기준(가장 최근 체성분, 없으면 프로필) */
  body: {
    source: 'BODY_COMPOSITION' | 'PROFILE';
    measuredOn: string | null;
    weightKg: number;
    bodyFatPct: number | null;
    leanMassKg: number | null;
    skeletalMuscleKg: number | null;
    bmrKcal: number;
    bmrSource: 'MEASURED' | 'LEAN_MASS' | 'PROFILE';
    bodyFatLevel: BodyLevel | null;
    bodyFatLabel: string | null;
    bodyFatNormalLow: number | null;
    bodyFatNormalHigh: number | null;
  };
  targets: {
    weightKg: number;
    tdeeKcal: number;
    kcal: number;
    kcalRule: string;
    proteinG: number;
    proteinPerKg: number;
    proteinRule: string;
    fatG: number;
    fatPercent: number;
    carbsG: number;
    carbsPerKg: number;
  };
  meals: PlanMeal[];
  total: PlanNutrition;
  notes: string[];
}

export interface ApiErrorBody {
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
}

export const MEAL_TYPES: { value: MealType; label: string }[] = [
  { value: 'BREAKFAST', label: '아침' },
  { value: 'LUNCH', label: '점심' },
  { value: 'DINNER', label: '저녁' },
  { value: 'SNACK', label: '간식' },
];

export const mealTypeLabel = (t: MealType): string =>
  MEAL_TYPES.find((m) => m.value === t)?.label ?? t;

/** 체성분 측정 기록(인바디 결과지를 직접 입력). 체지방량·제지방량은 서버 계산값. */
export interface SegmentValues {
  rightArm: number | null;
  leftArm: number | null;
  trunk: number | null;
  rightLeg: number | null;
  leftLeg: number | null;
}

export const SEGMENTS: { key: keyof SegmentValues; label: string }[] = [
  { key: 'rightArm', label: '오른팔' },
  { key: 'leftArm', label: '왼팔' },
  { key: 'trunk', label: '몸통' },
  { key: 'rightLeg', label: '오른다리' },
  { key: 'leftLeg', label: '왼다리' },
];

/** 정형화된 측정 기록(인바디 결과지). 체지방률·체지방량은 하나만 넣어도 서버가 둘 다 채운다. */
export interface BodyComposition {
  id: number;
  measuredOn: string;
  weightKg: number;
  bodyWaterL: number | null;
  proteinKg: number | null;
  mineralKg: number | null;
  fatMassKg: number | null;
  skeletalMuscleKg: number | null;
  bodyFatPct: number | null;
  leanMassKg: number | null;
  segmentalLean: SegmentValues;
  segmentalFat: SegmentValues;
  /** 팔·다리 근육량 합(네 부위가 다 있을 때) */
  appendicularLeanKg: number | null;
  measuredBmrKcal: number | null;
  visceralFatLevel: number | null;
  ecwRatio: number | null;
  waistHipRatio: number | null;
  inbodyScore: number | null;
}

export interface BodyCompositionInput {
  measuredOn: string;
  weightKg: number;
  bodyWaterL?: number | null;
  proteinKg?: number | null;
  mineralKg?: number | null;
  bodyFatMassKg?: number | null;
  skeletalMuscleKg: number | null;
  bodyFatPct: number | null;
  segmentalLean?: SegmentValues;
  segmentalFat?: SegmentValues;
  measuredBmrKcal: number | null;
  visceralFatLevel: number | null;
  ecwRatio?: number | null;
  waistHipRatio?: number | null;
  inbodyScore?: number | null;
}

export type BodyLevel = 'LOW' | 'NORMAL' | 'HIGH' | 'VERY_HIGH';

export interface BodyMetric {
  key: string;
  label: string;
  unit: string;
  value: number;
  /** 체중에서 차지하는 비율(%) */
  sharePct: number | null;
  level: BodyLevel | null;
  levelLabel: string | null;
  normalLow: number | null;
  normalHigh: number | null;
  /** 판정 기준 출처 */
  basis: string | null;
}

export interface BodyAnalysis {
  id: number;
  measuredOn: string;
  context: {
    sex: SexForFormula | null;
    age: number | null;
    heightCm: number | null;
    standardWeightKg: number | null;
    missing: string[];
  };
  groups: { key: string; title: string; items: BodyMetric[] }[];
}

export const BMR_METHODS: { value: BmrMethod; label: string; short: string }[] = [
  { value: 'FORMULA', label: '키·몸무게 공식 (Mifflin-St Jeor)', short: '키·몸무게 공식' },
  { value: 'BODY_FAT', label: '체지방률 공식 (Katch-McArdle)', short: '체지방률 공식' },
  { value: 'MEASURED', label: '인바디 측정값', short: '인바디 측정값' },
];

export const bmrMethodLabel = (m: BmrMethod): string => BMR_METHODS.find((x) => x.value === m)?.short ?? m;

export type MacroNutrient = 'CARBS' | 'PROTEIN' | 'FAT';
/**
 * NO_RECORD 기록 없음 · NO_TARGET 목표 없음(프로필·열량 목표 필요) · LOW 목표의 80% 미만 ·
 * OK 80~110%(단백질은 목표 이상도 OK) · HIGH 110% 초과
 */
export type MacroStatus = 'NO_RECORD' | 'NO_TARGET' | 'LOW' | 'OK' | 'HIGH';

export interface MacroItem {
  nutrient: MacroNutrient;
  label: string;
  today: number;
  /** 기록이 있는 날의 하루 평균 */
  average: number | null;
  target: number | null;
  targetBasis: string;
  percent: number | null;
  /** 오늘 섭취 열량 중 비중(%) */
  kcalShare: number | null;
  status: MacroStatus;
  averageStatus: MacroStatus;
}

export interface MacroAdvice {
  nutrient: MacroNutrient;
  /** WARN 목표보다 많음 · INFO 목표보다 적음 */
  level: 'WARN' | 'INFO';
  message: string;
  topFoods: { name: string; mealType: MealType; amount: number }[];
  tips: string[];
}

export interface MacroGuide {
  date: string;
  averageFrom: string;
  averageDays: number;
  mealCount: number;
  targetKcal: number | null;
  items: MacroItem[];
  advice: MacroAdvice[];
}

export type PaperCategory = 'SPORTS' | 'MEDICINE' | 'NUTRITION';
export type PaperSort = 'RECENT' | 'RELEVANCE';
/** ALL 전체 · REVIEWS 리뷰·메타분석 · TRIALS 무작위 대조 시험 */
export type PaperEvidence = 'ALL' | 'REVIEWS' | 'TRIALS';
export type PaperTag = 'META_ANALYSIS' | 'SYSTEMATIC_REVIEW' | 'REVIEW' | 'RCT' | 'CLINICAL_TRIAL' | 'GUIDELINE';

export interface Paper {
  pmid: string;
  title: string;
  /** 앞 저자 최대 3명 */
  authors: string[];
  authorCount: number;
  journal: string | null;
  pubDate: string | null;
  year: number | null;
  doi: string | null;
  tags: PaperTag[];
  hasAbstract: boolean;
  /** PubMed 논문 페이지 */
  url: string;
  scrapped: boolean;
  category: PaperCategory | null;
  scrappedAt: string | null;
}

export interface PaperPage {
  items: Paper[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  /** 한국어 검색어를 영어로 바꿨다면 바꾼 검색어 */
  searchedAs: string | null;
}

export interface PaperSearch {
  category: PaperCategory;
  q: string;
  page: number;
  sort: PaperSort;
  evidence: PaperEvidence;
  freeFullText: boolean;
}

export interface PaperAbstract {
  pmid: string;
  sections: { label: string | null; text: string }[];
}
