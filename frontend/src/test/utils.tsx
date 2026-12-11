import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { createQueryClient } from '../api/queryClient';
import type {
  BarcodeLookup,
  BodyAnalysis,
  BodyComposition,
  BodyPart,
  DailySummary,
  EnergySystem,
  Equipment,
  Exercise,
  ExternalFood,
  Food,
  Goal,
  LimitAdvice,
  LimitGuide,
  LimitItem,
  MacroGuide,
  MacroItem,
  MealEntry,
  MealPlan,
  Muscle,
  Paper,
  PaperAbstract,
  Profile,
  User,
  WorkoutEntry,
} from '../api/types';
import { loadMultiplier, movementsPerSet, setMinutes, strengthMet } from '../api/types';

export function renderWithProviders(ui: ReactElement, route = '/') {
  const client = createQueryClient(true);
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const json = (status: number, body: unknown) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/** 테스트용 인메모리 API. 계산은 서버 규칙과 동일하게 흉내 낸다. */
/** 시간 운동 픽스처(강도별 MET·속도 곡선) */
function timeEx(id: number, name: string, energySystem: EnergySystem, metLight: number, met: number, metVigorous: number, curve: [number, number][], motion: string): Exercise {
  return {
    id, name, met, source: 'CATALOG', kind: 'TIME', energySystem, bodyPart: null, metLight, metVigorous,
    speedMetCurve: curve.map(([speedKmh, m]) => ({ speedKmh, met: m })), equipment: null, primaryMuscles: [], secondaryMuscles: [], motion,
  };
}

/** 헬스 종목 픽스처 */
function gymEx(id: number, name: string, met: number, bodyPart: BodyPart, equipment: Equipment, primaryMuscles: Muscle[], secondaryMuscles: Muscle[], motion: string): Exercise {
  return {
    id, name, met, source: 'CATALOG', kind: 'STRENGTH', energySystem: 'ANAEROBIC', bodyPart, metLight: null, metVigorous: null,
    speedMetCurve: [], equipment, primaryMuscles, secondaryMuscles, motion,
  };
}

/** 서버 Calculator.metForSpeed와 같은 식 */
function metForSpeed(curve: { speedKmh: number; met: number }[], v: number): number {
  const first = curve[0]!;
  const last = curve[curve.length - 1]!;
  if (v <= first.speedKmh) return first.met;
  if (v >= last.speedKmh) return last.met;
  const i = curve.findIndex((p) => p.speedKmh >= v);
  const a = curve[i - 1]!;
  const b = curve[i]!;
  return Math.round((a.met + ((b.met - a.met) * (v - a.speedKmh)) / (b.speedKmh - a.speedKmh)) * 100) / 100;
}

/** 테스트가 넣는 체성분 기록. 측정일·체중·ID 외에는 결과지에 있는 값만 넣으면 된다. */
export type BodyFixture = Pick<BodyComposition, 'id' | 'measuredOn' | 'weightKg'> & Partial<BodyComposition>;

/** 분석 응답 예시: 서버와 같은 체지방률 기준(남 20~39세 8~20%, 여 21~33%)만 판정한다. */
export function analysisFixture(b: BodyComposition, profile: Profile | null): BodyAnalysis {
  const sex = profile?.sexForFormula ?? null;
  const [lo, hi, obese] = sex === 'FEMALE' ? [21, 33, 39] : [8, 20, 25];
  const pct = b.bodyFatPct;
  const level = sex == null || pct == null ? null : pct < lo ? 'LOW' : pct <= hi ? 'NORMAL' : pct < obese ? 'HIGH' : 'VERY_HIGH';
  const label = { LOW: '체지방 부족', NORMAL: '건강 범위', HIGH: '과체지방', VERY_HIGH: '비만' } as const;
  const metric = (key: string, labelText: string, unit: string, value: number) => ({
    key, label: labelText, unit, value, sharePct: null, level: null, levelLabel: null, normalLow: null, normalHigh: null, basis: null,
  });
  const groups: BodyAnalysis['groups'] = [
    { key: 'MUSCLE_FAT', title: '골격근·지방분석', items: [metric('weight', '체중', 'kg', b.weightKg)] },
  ];
  if (pct != null) {
    groups.push({
      key: 'OBESITY',
      title: '비만분석',
      items: [{
        ...metric('bodyFatPct', '체지방률', '%', pct),
        level,
        levelLabel: level ? label[level] : null,
        normalLow: level ? lo : null,
        normalHigh: level ? hi : null,
        basis: level ? 'Gallagher 외 2000 (AJCN) 나이·성별 건강 범위' : null,
      }],
    });
  }
  return {
    id: b.id,
    measuredOn: b.measuredOn,
    context: {
      sex,
      age: profile?.age ?? null,
      heightCm: profile?.heightCm ?? null,
      standardWeightKg: profile ? Math.round(22 * (profile.heightCm / 100) ** 2 * 10) / 10 : null,
      missing: sex == null ? ['프로필에 성별이 없어 체지방률·복부지방률·사지근육지수는 판정하지 않았어요.'] : [],
    },
    groups,
  };
}

/** 식단표 응답 예시:끼니마다 현미밥(1)·닭가슴살(2). variant가 홀수면 점심 양이 달라진다. */
export function planFixture(goal: Goal, variant: number): MealPlan {
  const n = (kcal: number, carbsG: number, proteinG: number, fatG: number) => ({
    kcal, carbsG, proteinG, fatG, sugarsG: 0.4, sodiumMg: 60, saturatedFatG: 1,
  });
  const meal = (mealType: MealPlan['meals'][number]['mealType'], sharePercent: number, rice: number, chicken: number) => ({
    mealType,
    sharePercent,
    target: { ...n(500, 60, 30, 10), sugarsG: null, sodiumMg: null, saturatedFatG: null },
    total: n(rice * 1.5 + chicken * 1.65, rice * 0.32, rice * 0.03 + chicken * 0.31, chicken * 0.036),
    items: [
      { foodId: 1, name: '현미밥', role: 'CARB' as const, grams: rice, nutrition: n(rice * 1.5, rice * 0.32, rice * 0.03, rice * 0.01) },
      { foodId: 2, name: '닭가슴살', role: 'PROTEIN' as const, grams: chicken, nutrition: n(chicken * 1.65, 0, chicken * 0.31, chicken * 0.036) },
    ],
  });
  return {
    goal,
    variant,
    body: {
      source: 'PROFILE', measuredOn: null, weightKg: 70, bodyFatPct: null, leanMassKg: null, skeletalMuscleKg: null,
      bmrKcal: 1650, bmrSource: 'PROFILE', bodyFatLevel: null, bodyFatLabel: null, bodyFatNormalLow: null,
      bodyFatNormalHigh: null,
    },
    targets: {
      weightKg: 70, tdeeKcal: 2000, kcal: goal === 'GAIN' ? 2200 : goal === 'LOSE' ? 1600 : 2000,
      kcalRule: '유지 열량 기준', proteinG: 126, proteinPerKg: 1.8, proteinRule: '체중 1kg당 1.8g',
      fatG: 61, fatPercent: 25, carbsG: 280, carbsPerKg: 4,
    },
    meals: [
      meal('BREAKFAST', 25, 150, 100),
      meal('LUNCH', 30, variant % 2 ? 250 : 200, 150),
      meal('DINNER', 30, 200, 150),
      meal('SNACK', 15, 100, 50),
    ],
    total: n(2200, 280, 130, 60),
    notes: ['단백질을 4번에 나눠 먹어요.'],
  };
}

export function createFakeServer() {
  const state = {
    /** 로그인한 사용자(null이면 로그아웃 상태). 기본은 로그인 상태. */
    user: { id: 1, username: 'tester' } as User | null,
    accounts: [{ id: 1, username: 'tester', password: 'password-123' }],
    csrfIssued: 0,
    profile: null as Profile | null,
    foods: [
      { id: 1, name: '현미밥', kcal: 150, carbsG: 32, proteinG: 3, fatG: 1, servingGrams: 210, source: 'DEMO', volumeBased: false, sugarsG: 0.2, sodiumMg: 2, saturatedFatG: 0.2 },
      { id: 2, name: '닭가슴살', kcal: 165, carbsG: 0, proteinG: 31, fatG: 3.6, servingGrams: null, source: 'DEMO', volumeBased: false, sugarsG: null, sodiumMg: null, saturatedFatG: null },
    ] as Food[],
    /** 내 음식 목록에서 지운(숨긴) 음식 ID */
    hiddenFoods: new Set<number>(),
    /** 즐겨찾기(★)한 음식 ID */
    favoriteFoods: new Set<number>(),
    /** 식약처 DB 검색 결과(서버가 정규화한 형태) */
    external: [] as ExternalFood[],
    /** 바코드 조회 결과(서버 응답 형태) */
    barcodes: {} as Record<string, BarcodeLookup>,
    exercises: [
      timeEx(1, '달리기', 'AEROBIC', 6, 8.3, 11, [[6.4, 6], [8, 8.3], [9.7, 9.8], [11.3, 11]], 'run'),
      timeEx(2, '테니스', 'MIXED', 5, 7.3, 8, [], 'racket'),
      gymEx(3, '벤치프레스', 5, 'CHEST', 'BARBELL', ['CHEST'], ['FRONT_DELT', 'TRICEPS'], 'bench'),
      gymEx(4, '푸시업', 3.8, 'CHEST', 'BODYWEIGHT', ['CHEST'], ['FRONT_DELT', 'TRICEPS', 'ABS'], 'pushup'),
      gymEx(5, '스쿼트', 6, 'LEGS', 'BARBELL', ['QUADS', 'GLUTES'], ['ADDUCTORS', 'HAMSTRINGS'], 'squat'),
      timeEx(6, '요가', 'ANAEROBIC', 2.3, 3, 4, [], 'yoga'),
      { ...gymEx(7, '점프 스쿼트', 8, 'LEGS', 'BODYWEIGHT', ['QUADS', 'GLUTES'], ['CALVES'], 'squat:jump'), energySystem: 'MIXED' },
      gymEx(8, '덤벨 컬', 3.5, 'BICEPS', 'DUMBBELL', ['BICEPS'], ['FOREARMS'], 'curl'),
      gymEx(9, '트라이셉스 푸시다운', 3.5, 'TRICEPS', 'CABLE', ['TRICEPS'], [], 'pushdown'),
    ] as Exercise[],
    meals: [] as MealEntry[],
    workouts: [] as WorkoutEntry[],
    /** 체성분 기록(서버 응답 형태: 체지방량·제지방량 포함) */
    bodies: [] as BodyFixture[],
    /** 줄여야 할 부분 안내(테스트가 넣는다) */
    limitAdvice: [] as LimitAdvice[],
    /** 논문 검색 결과(분야·검색어와 상관없이 이 목록을 돌려준다). totalElements는 papersTotal */
    papers: [] as Paper[],
    papersTotal: 0,
    /** 한국어 검색어를 이렇게 바꿨다고 알린다 */
    papersSearchedAs: null as string | null,
    scraps: [] as Paper[],
    abstracts: {} as Record<string, PaperAbstract['sections']>,
    nextId: 100,
    /** 식약처 검색 응답을 이만큼(ms) 늦춘다(실제 외부 API처럼 느릴 때) */
    externalDelayMs: 0,
    /** 특정 경로에 대해 다음 N번 강제로 실패시킨다. */
    failures: new Map<string, { count: number; status: number; body: unknown }>(),
    calls: [] as { method: string; path: string; body: unknown; csrf?: string; params?: Record<string, string> }[],
  };

  const summary = (date: string): DailySummary => {
    const meals = state.meals.filter((m) => m.date === date);
    const ws = state.workouts.filter((w) => w.date === date);
    const consumed = meals.reduce((a, m) => a + m.calculatedKcal, 0);
    const target = state.profile?.dailyTargetKcal ?? null;
    return {
      date,
      consumedKcal: consumed,
      targetKcal: target,
      remainingKcal: target == null ? null : target - consumed,
      exerciseKcal: ws.reduce((a, w) => a + w.calculatedKcal, 0),
      exerciseMinutes: Math.round(ws.reduce((a, w) => a + w.durationMinutes, 0)),
      carbsG: meals.reduce((a, m) => a + m.carbsG, 0),
      proteinG: meals.reduce((a, m) => a + m.proteinG, 0),
      fatG: meals.reduce((a, m) => a + m.fatG, 0),
      sugarsG: meals.reduce((a, m) => a + (m.sugarsG ?? 0), 0),
      sodiumMg: meals.reduce((a, m) => a + (m.sodiumMg ?? 0), 0),
      saturatedFatG: meals.reduce((a, m) => a + (m.saturatedFatG ?? 0), 0),
      mealCount: meals.length,
      sugarsMissing: meals.filter((m) => m.sugarsG == null).length,
      sodiumMissing: meals.filter((m) => m.sodiumMg == null).length,
      saturatedFatMissing: meals.filter((m) => m.saturatedFatG == null).length,
    };
  };

  /** 서버와 같은 상한(2,000kcal 기준)·상태 규칙. 7일 평균은 오늘 값으로 둔다. */
  const limitGuide = (date: string): LimitGuide => {
    const s = summary(date);
    const kcal = state.profile?.dailyTargetKcal ?? 2000;
    const rows: [LimitItem['nutrient'], string, string, number, number, number][] = [
      ['SODIUM', '나트륨', 'mg', s.sodiumMg, 2000, s.sodiumMissing],
      ['SUGARS', '당류', 'g', s.sugarsG, Math.round(kcal * 0.2 / 4 * 10) / 10, s.sugarsMissing],
      ['SATURATED_FAT', '포화지방', 'g', s.saturatedFatG, Math.round(kcal * 0.07 / 9 * 10) / 10, s.saturatedFatMissing],
    ];
    const status = (v: number, limit: number, missing = 0): LimitItem['status'] =>
      s.mealCount === 0 ? 'NO_RECORD' : missing >= s.mealCount ? 'NO_DATA' : v > limit ? 'OVER' : v > limit * 0.8 ? 'NEAR' : 'OK';
    return {
      date,
      referenceKcal: kcal,
      referenceBasis: state.profile?.dailyTargetKcal != null ? 'TARGET' : 'DEFAULT',
      averageFrom: date,
      averageDays: s.mealCount > 0 ? 1 : 0,
      mealCount: s.mealCount,
      items: rows.map(([nutrient, label, unit, today, limit, missing]) => ({
        nutrient, label, unit, today, todayMissing: missing, average: s.mealCount > 0 ? today : null, limit,
        limitBasis: '기준', percent: Math.round((today / limit) * 100), status: status(today, limit, missing),
        averageStatus: status(today, limit),
      })),
      advice: state.limitAdvice,
    };
  };

  const macroGuide = (date: string): MacroGuide => {
    const s = summary(date);
    const t = state.profile ? profileView()?.macroTargets ?? null : null;
    const rows: [MacroItem['nutrient'], string, number, number | null, number][] = [
      ['CARBS', '탄수화물', s.carbsG, t?.carbsG ?? null, 4],
      ['PROTEIN', '단백질', s.proteinG, t?.proteinG ?? null, 4],
      ['FAT', '지방', s.fatG, t?.fatG ?? null, 9],
    ];
    const kcal = s.carbsG * 4 + s.proteinG * 4 + s.fatG * 9;
    const status = (n: MacroItem['nutrient'], v: number, target: number | null): MacroItem['status'] =>
      target == null ? 'NO_TARGET' : v < target * 0.8 ? 'LOW' : n !== 'PROTEIN' && v > target * 1.1 ? 'HIGH' : 'OK';
    return {
      date,
      averageFrom: date,
      averageDays: s.mealCount > 0 ? 1 : 0,
      mealCount: s.mealCount,
      targetKcal: t?.kcal ?? null,
      items: rows.map(([nutrient, label, today, target, per]) => ({
        nutrient, label, today, average: s.mealCount > 0 ? today : null, target,
        targetBasis: '목표 기준', percent: target ? Math.round((today / target) * 100) : null,
        kcalShare: kcal > 0 ? Math.round(((today * per) / kcal) * 100) : null,
        status: s.mealCount === 0 ? 'NO_RECORD' : status(nutrient, today, target),
        averageStatus: s.mealCount === 0 ? 'NO_RECORD' : status(nutrient, today, target),
      })),
      advice: [],
    };
  };

  /** 서버처럼 정형화: 체지방률·체지방량 중 하나로 나머지를 채우고 빠진 항목은 null. */
  const bodyView = (b: BodyFixture & { bodyFatMassKg?: number | null }): BodyComposition => {
    const { bodyFatMassKg, ...rest } = b;
    const w = b.weightKg;
    const r1 = (n: number) => Math.round(n * 10) / 10;
    const fat = b.fatMassKg ?? bodyFatMassKg ?? (b.bodyFatPct == null ? null : r1((w * b.bodyFatPct) / 100));
    const pct = b.bodyFatPct ?? (fat == null ? null : r1((fat / w) * 100));
    const none = { rightArm: null, leftArm: null, trunk: null, rightLeg: null, leftLeg: null };
    const lean = b.segmentalLean ?? none;
    const limbs = [lean.rightArm, lean.leftArm, lean.rightLeg, lean.leftLeg];
    return {
      bodyWaterL: null,
      proteinKg: null,
      mineralKg: null,
      skeletalMuscleKg: null,
      measuredBmrKcal: null,
      visceralFatLevel: null,
      ecwRatio: null,
      waistHipRatio: null,
      inbodyScore: null,
      ...rest,
      bodyFatPct: pct,
      fatMassKg: fat,
      leanMassKg: fat == null ? null : r1(w - fat),
      segmentalLean: lean,
      segmentalFat: b.segmentalFat ?? none,
      appendicularLeanKg: limbs.every((v) => v != null) ? r1(limbs.reduce((a, v) => a! + v!, 0)!) : null,
    };
  };

  /** 서버와 같은 규칙으로 BMR 방식·제지방량·단백질 목표를 붙인다(키·몸무게 공식 값은 생략). */
  const profileView = (): Profile => {
    const p = state.profile!;
    const byDateDesc = state.bodies.map(bodyView).sort((a, b) => b.measuredOn.localeCompare(a.measuredOn));
    const fat = byDateDesc.find((b) => b.leanMassKg != null) ?? null;
    const measured = byDateDesc.find((b) => b.measuredBmrKcal != null) ?? null;
    const lean = fat?.leanMassKg ?? null;
    let applied: Profile['bmrAppliedMethod'] = null;
    let bmr: number | null = null;
    let basis: string | null = null;
    if (p.bmrMethod === 'MEASURED' && measured) {
      [applied, bmr, basis] = ['MEASURED', measured.measuredBmrKcal, measured.measuredOn];
    } else if (p.bmrMethod === 'BODY_FAT' && lean != null) {
      [applied, bmr, basis] = ['BODY_FAT', 370 + 21.6 * lean, fat!.measuredOn];
    }
    return {
      ...p,
      bmrMethod: p.bmrMethod ?? 'FORMULA',
      bmrAppliedMethod: applied ?? (p.sexForFormula ? 'FORMULA' : null),
      bmrMeasuredOn: basis,
      bmrKcal: bmr,
      tdeeKcal: bmr == null ? null : bmr * p.activityFactor,
      leanMassKg: lean,
      leanMassMeasuredOn: fat?.measuredOn ?? null,
      proteinGPerKgLean: p.proteinGPerKgLean ?? null,
      proteinTargetG: p.proteinGPerKgLean != null && lean != null ? p.proteinGPerKgLean * lean : null,
      ...macroView(p, p.proteinGPerKgLean != null && lean != null ? p.proteinGPerKgLean * lean : null),
    };
  };

  /** 서버(MacroTargets)와 같은 규칙: 단백질 목표가 없으면 체중 × 1.6g, 지방은 열량의 fatPct%, 나머지 탄수화물. */
  const macroView = (p: Profile, proteinTarget: number | null) => {
    const macroMode = p.macroMode ?? 'RATIO';
    const fatPct = p.fatPct ?? 25;
    const protein = Math.round(proteinTarget ?? p.weightKg * 1.6);
    const kcal = p.dailyTargetKcal;
    let carbs: number | null = null;
    let fat: number | null = null;
    if (macroMode === 'FIXED') {
      carbs = p.carbsTargetG ?? null;
      fat = p.fatTargetG ?? null;
    } else if (kcal != null) {
      fat = Math.round((kcal * fatPct) / 900);
      carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
    }
    return {
      macroMode,
      fatPct,
      carbsTargetG: macroMode === 'FIXED' ? p.carbsTargetG : null,
      fatTargetG: macroMode === 'FIXED' ? p.fatTargetG : null,
      macroTargets: {
        kcal,
        proteinG: protein,
        proteinBasis: proteinTarget != null ? ('LEAN_MASS' as const) : ('BODY_WEIGHT' as const),
        carbsG: carbs,
        fatG: fat,
        mode: macroMode,
        fatPct,
      },
    };
  };

  const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input), 'http://localhost');
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.pathname.replace('/api/v1', '');
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const csrf = (init?.headers as Record<string, string> | undefined)?.['X-XSRF-TOKEN'];
    state.calls.push({ method, path, body, csrf, params: Object.fromEntries(url.searchParams) });

    const fail = state.failures.get(`${method} ${path}`);
    if (fail && fail.count > 0) {
      fail.count -= 1;
      return json(fail.status, fail.body);
    }

    // ---- 인증 ----
    if (method === 'GET' && path === '/auth/csrf') {
      state.csrfIssued += 1;
      document.cookie = `XSRF-TOKEN=tok-${state.csrfIssued}; path=/`;
      return json(204, null);
    }
    if (method === 'GET' && path === '/auth/me') {
      return state.user ? json(200, state.user) : json(401, { code: 'UNAUTHORIZED', message: '로그인이 필요해요.' });
    }
    if (method === 'POST' && path === '/auth/login') {
      const acc = state.accounts.find(
        (a) => a.username.toLowerCase() === String(body.username).toLowerCase() && a.password === body.password,
      );
      if (!acc)
        return json(401, { code: 'INVALID_CREDENTIALS', message: '아이디 또는 비밀번호가 올바르지 않아요.', fieldErrors: {} });
      state.user = { id: acc.id, username: acc.username };
      return json(200, state.user);
    }
    if (method === 'POST' && path === '/auth/signup') {
      if (state.accounts.some((a) => a.username.toLowerCase() === String(body.username).toLowerCase()))
        return json(409, {
          code: 'USERNAME_TAKEN',
          message: '이미 사용 중인 아이디예요.',
          fieldErrors: { username: '이미 사용 중인 아이디예요.' },
        });
      const acc = { id: state.nextId++, username: body.username, password: body.password };
      state.accounts.push(acc);
      state.user = { id: acc.id, username: acc.username };
      return json(201, state.user);
    }
    if (method === 'POST' && path === '/auth/logout') {
      state.user = null;
      return json(204, null);
    }
    if (!state.user) return json(401, { code: 'UNAUTHORIZED', message: '로그인이 필요해요.' });

    const date = url.searchParams.get('date') ?? '';
    if (method === 'GET' && path === '/profile') return state.profile ? json(200, profileView()) : json(204, null);
    if (method === 'GET' && path === '/summary') return json(200, summary(date));
    if (method === 'GET' && path === '/nutrition/limits') return json(200, limitGuide(date));
    if (method === 'GET' && path === '/nutrition/macros') return json(200, macroGuide(date));

    // ---- 논문 ----
    const scrapped = (p: Paper) => state.scraps.some((s) => s.pmid === p.pmid);
    if (method === 'GET' && path === '/papers') {
      const page = Number(url.searchParams.get('page') ?? 0);
      const total = state.papersTotal || state.papers.length;
      return json(200, {
        items: state.papers.map((p) => ({ ...p, scrapped: scrapped(p) })),
        page,
        size: 10,
        totalElements: total,
        totalPages: Math.max(1, Math.ceil(Math.min(total, 10000) / 10)),
        searchedAs: /[가-힣]/.test(url.searchParams.get('q') ?? '') ? state.papersSearchedAs : null,
      });
    }
    if (method === 'GET' && path === '/papers/scraps') return json(200, state.scraps);
    const paperAbstract = path.match(/^\/papers\/(\d+)\/abstract$/);
    if (method === 'GET' && paperAbstract) {
      const pmid = paperAbstract[1] ?? '';
      return json(200, { pmid, sections: state.abstracts[pmid] ?? [] });
    }
    const scrapPath = path.match(/^\/papers\/scraps\/(\d+)$/);
    if (method === 'PUT' && scrapPath) {
      const found = state.papers.find((p) => p.pmid === scrapPath[1]);
      if (!found) return json(404, { code: 'NOT_FOUND', message: '논문을 찾을 수 없어요.', fieldErrors: {} });
      const category = url.searchParams.get('category') as Paper['category'];
      const saved: Paper = { ...found, scrapped: true, category, scrappedAt: '2026-12-09T00:00:00Z' };
      if (!scrapped(found)) state.scraps = [saved, ...state.scraps];
      return json(200, saved);
    }
    if (method === 'DELETE' && scrapPath) {
      const before = state.scraps.length;
      state.scraps = state.scraps.filter((s) => s.pmid !== scrapPath[1]);
      return state.scraps.length < before
        ? json(204, null)
        : json(404, { code: 'NOT_FOUND', message: '스크랩한 논문을 찾을 수 없어요.', fieldErrors: {} });
    }
    if (method === 'GET' && path === '/nutrition/meal-plan') {
      if (!state.profile) return json(409, { code: 'PROFILE_REQUIRED', message: '식단표를 만들려면 설정에서 프로필을 저장해 주세요.' });
      return json(200, planFixture((url.searchParams.get('goal') ?? 'MAINTAIN') as Goal, Number(url.searchParams.get('variant') ?? 0)));
    }
    if (method === 'GET' && path === '/meals') return json(200, state.meals.filter((m) => m.date === date));
    if (method === 'GET' && path === '/workouts') return json(200, state.workouts.filter((w) => w.date === date));
    if (method === 'GET' && path === '/exercises') return json(200, state.exercises);
    if (method === 'GET' && path === '/foods') {
      const q = url.searchParams.get('q') ?? '';
      const favoritesOnly = url.searchParams.get('favorites') === 'true';
      const desc = url.searchParams.get('sort') === 'NAME_DESC';
      const items = state.foods
        .filter((f) => f.name.includes(q) && !state.hiddenFoods.has(f.id))
        .filter((f) => !favoritesOnly || state.favoriteFoods.has(f.id))
        .sort((a, b) => (desc ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name)))
        .map((f) => ({ ...f, favorite: state.favoriteFoods.has(f.id) }));
      return json(200, { items, page: 0, size: 20, totalElements: items.length });
    }
    if (method === 'GET' && path === '/foods/recent') {
      // 서버와 같은 규칙: 최근 기록부터 음식별로 묶고, 지운 음식은 뺀다
      const sorted = [...state.meals].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
      const latest = new Map<number, MealEntry>();
      const counts = new Map<number, number>();
      for (const m of sorted) {
        if (!latest.has(m.foodId)) latest.set(m.foodId, m);
        counts.set(m.foodId, (counts.get(m.foodId) ?? 0) + 1);
      }
      let rows = [...latest.values()].filter((m) => !state.hiddenFoods.has(m.foodId));
      if (url.searchParams.get('sort') === 'FREQUENT') {
        rows = rows.sort((a, b) => (counts.get(b.foodId) ?? 0) - (counts.get(a.foodId) ?? 0));
      }
      const recent = rows.flatMap((m) => {
        const food = state.foods.find((f) => f.id === m.foodId);
        return food
          ? [
              {
                food: { ...food, favorite: state.favoriteFoods.has(food.id) },
                lastGrams: m.grams,
                lastMealType: m.mealType,
                lastEatenOn: m.date,
                timesEaten: counts.get(m.foodId) ?? 0,
              },
            ]
          : [];
      });
      return json(200, recent);
    }
    const favorite = /^\/foods\/(\d+)\/favorite$/.exec(path);
    if ((method === 'PUT' || method === 'DELETE') && favorite) {
      const food = state.foods.find((f) => f.id === Number(favorite[1]));
      if (!food) return json(404, { code: 'NOT_FOUND', message: '음식을(를) 찾을 수 없습니다.', fieldErrors: {} });
      if (method === 'PUT') {
        state.favoriteFoods.add(food.id);
        state.hiddenFoods.delete(food.id);
      } else {
        state.favoriteFoods.delete(food.id);
      }
      return json(200, { ...food, favorite: method === 'PUT' });
    }
    if (method === 'GET' && path === '/foods/external') {
      if (state.externalDelayMs > 0) await new Promise((r) => setTimeout(r, state.externalDelayMs));
      const q = url.searchParams.get('q') ?? '';
      const maker = url.searchParams.get('maker') ?? '';
      const kind = url.searchParams.get('kind') ?? 'ALL';
      // 서버처럼 일반 음식 = 품목대표, 브랜드·외식 = 상용제품
      const inKind = (f: ExternalFood) =>
        kind === 'ALL' || (kind === 'BRAND' ? f.dbClassName === '상용제품' : f.dbClassName !== '상용제품');
      // 내 음식에서 지운 식품은 가져오지 않은 것으로 보인다
      const find = (name: string) =>
        state.external
          .filter((f) => inKind(f) && f.name.includes(name) && (f.makerName ?? '').includes(maker))
          .map((f) =>
            f.importedFoodId != null && state.hiddenFoods.has(f.importedFoodId) ? { ...f, importedFoodId: null } : f,
          );
      let items = find(q);
      // 서버(MfdsSpelling)처럼 결과가 없으면 표준 표기로 다시 찾는다(테스트용 일부)
      let searchedAs: string | null = null;
      const alt = q.replace('돈까스', '돈가스').replace('찌게', '찌개');
      if (items.length === 0 && alt !== q) {
        items = find(alt);
        if (items.length) searchedAs = alt;
      }
      return json(200, { items, page: 0, size: 20, totalElements: items.length, excluded: 0, searchedAs });
    }
    if (method === 'GET' && path.startsWith('/foods/barcode/')) {
      const code = path.slice('/foods/barcode/'.length);
      const hit = state.barcodes[code];
      return json(200, hit ?? { barcode: code, product: null, match: 'NOT_FOUND', items: [] });
    }
    if (method === 'POST' && path === '/foods') {
      const food: Food = {
        id: state.nextId++,
        ...body,
        sugarsG: body.sugarsG ?? null,
        sodiumMg: body.sodiumMg ?? null,
        saturatedFatG: body.saturatedFatG ?? null,
        source: 'USER',
        volumeBased: false,
      };
      state.foods.push(food);
      return json(201, food);
    }
    if (method === 'POST' && path === '/foods/import') {
      const ext = [...state.external, ...Object.values(state.barcodes).flatMap((b) => b.items)].find(
        (f) => f.externalCode === body.externalCode,
      );
      if (!ext) return json(409, { code: 'MFDS_SEARCH_EXPIRED', message: '검색 결과가 만료되었어요.', fieldErrors: {} });
      const existing = state.foods.find((f) => f.id === ext.importedFoodId);
      if (existing) {
        state.hiddenFoods.delete(existing.id);
        return json(200, existing);
      }
      const food: Food = {
        id: state.nextId++,
        name: ext.name,
        kcal: ext.kcal,
        carbsG: ext.carbsG,
        proteinG: ext.proteinG,
        fatG: ext.fatG,
        servingGrams: ext.servingGrams,
        source: 'MFDS',
        volumeBased: ext.volumeBased,
        sugarsG: ext.sugarsG,
        sodiumMg: ext.sodiumMg,
        saturatedFatG: ext.saturatedFatG,
      };
      state.foods.push(food);
      ext.importedFoodId = food.id;
      return json(200, food);
    }
    if (method === 'POST' && path === '/meals/copy') {
      const sources = (body.ids as number[]).map((id) => state.meals.find((m) => m.id === id));
      if (sources.some((m) => m == null)) {
        return json(404, { code: 'NOT_FOUND', message: '식단 기록을(를) 찾을 수 없습니다.', fieldErrors: {} });
      }
      const copies = sources.map((m) => ({
        ...m!,
        id: state.nextId++,
        date: body.date,
        mealType: body.mealType ?? m!.mealType,
      }));
      state.meals.push(...copies);
      return json(201, copies);
    }
    // 서버처럼 인분·개를 g으로 바꾼다
    const amountFor = (food: Food) => {
      if (body.unit === 'SERVING' || body.unit === 'PIECE') {
        const per = body.unit === 'SERVING' ? food.servingGrams : food.pieceGrams;
        if (per == null) return null;
        const grams = Math.round(body.quantity * per * 10) / 10;
        const unitLabel = body.unit === 'SERVING' ? '인분' : (food.pieceLabel ?? '개');
        return { grams, unit: body.unit as 'SERVING' | 'PIECE', quantity: body.quantity as number, unitGrams: per, unitLabel };
      }
      return { grams: body.grams as number, unit: 'G' as const, quantity: null, unitGrams: null, unitLabel: 'g' };
    };
    const noUnit = () =>
      json(400, { code: 'VALIDATION_ERROR', message: '입력값을 확인해 주세요.', fieldErrors: { unit: '1개 무게를 먼저 정해 주세요.' } });
    const piece = /^\/foods\/(\d+)\/piece$/.exec(path);
    if ((method === 'PUT' || method === 'DELETE') && piece) {
      const food = state.foods.find((f) => f.id === Number(piece[1]));
      if (!food) return json(404, { code: 'NOT_FOUND', message: '음식을(를) 찾을 수 없습니다.', fieldErrors: {} });
      food.pieceGrams = method === 'PUT' ? body.grams : null;
      food.pieceCustom = method === 'PUT';
      return json(200, food);
    }
    const putMeal = /^\/meals\/(\d+)$/.exec(path);
    if (method === 'PUT' && putMeal) {
      const i = state.meals.findIndex((m) => m.id === Number(putMeal[1]));
      const food = state.foods.find((f) => f.id === body.foodId);
      if (i < 0 || !food) return json(404, { code: 'NOT_FOUND', message: '식단 기록을(를) 찾을 수 없습니다.', fieldErrors: {} });
      const a = amountFor(food);
      if (!a) return noUnit();
      const r = a.grams / 100;
      const updated: MealEntry = {
        ...state.meals[i]!,
        ...a,
        date: body.date,
        mealType: body.mealType,
        foodId: food.id,
        foodNameSnapshot: food.name,
        calculatedKcal: food.kcal * r,
        carbsG: food.carbsG * r,
        proteinG: food.proteinG * r,
        fatG: food.fatG * r,
        sugarsG: food.sugarsG == null ? null : food.sugarsG * r,
        sodiumMg: food.sodiumMg == null ? null : food.sodiumMg * r,
        saturatedFatG: food.saturatedFatG == null ? null : food.saturatedFatG * r,
      };
      state.meals[i] = updated;
      return json(200, updated);
    }
    if (method === 'POST' && path === '/meals') {
      const food = state.foods.find((f) => f.id === body.foodId);
      if (!food) return json(404, { code: 'NOT_FOUND', message: '음식을(를) 찾을 수 없습니다.', fieldErrors: {} });
      const a = amountFor(food);
      if (!a) return noUnit();
      const r = a.grams / 100;
      const entry: MealEntry = {
        id: state.nextId++,
        ...a,
        date: body.date,
        mealType: body.mealType,
        foodId: food.id,
        foodNameSnapshot: food.name,
        kcalPer100Snapshot: food.kcal,
        carbsPer100Snapshot: food.carbsG,
        proteinPer100Snapshot: food.proteinG,
        fatPer100Snapshot: food.fatG,
        calculatedKcal: food.kcal * r,
        carbsG: food.carbsG * r,
        proteinG: food.proteinG * r,
        fatG: food.fatG * r,
        sugarsG: food.sugarsG == null ? null : food.sugarsG * r,
        sodiumMg: food.sodiumMg == null ? null : food.sodiumMg * r,
        saturatedFatG: food.saturatedFatG == null ? null : food.saturatedFatG * r,
      };
      state.meals.push(entry);
      return json(201, entry);
    }
    const delFood = /^\/foods\/(\d+)$/.exec(path);
    if (method === 'DELETE' && delFood) {
      const food = state.foods.find((f) => f.id === Number(delFood[1]));
      if (!food) return json(404, { code: 'NOT_FOUND', message: '음식을(를) 찾을 수 없습니다.', fieldErrors: {} });
      if (food.source === 'DEMO') {
        return json(409, { code: 'DEMO_FOOD', message: '기본 샘플 음식은 지울 수 없어요.', fieldErrors: {} });
      }
      state.hiddenFoods.add(food.id);
      return json(204, null);
    }
    const delMeal = /^\/meals\/(\d+)$/.exec(path);
    if (method === 'DELETE' && delMeal) {
      state.meals = state.meals.filter((m) => m.id !== Number(delMeal[1]));
      return json(204, null);
    }
    const workoutId = /^\/workouts\/(\d+)$/.exec(path);
    if ((method === 'POST' && path === '/workouts') || (method === 'PUT' && workoutId)) {
      if (!state.profile)
        return json(409, { code: 'PROFILE_REQUIRED', message: '운동 기록 전에 설정에서 프로필(체중)을 저장해 주세요.' });
      const ex = state.exercises.find((x) => x.id === body.exerciseId);
      if (!ex) return json(404, { code: 'NOT_FOUND', message: '운동을(를) 찾을 수 없습니다.', fieldErrors: {} });
      const prev = workoutId ? state.workouts.find((w) => w.id === Number(workoutId[1])) : undefined;
      const bw = prev?.weightKgSnapshot ?? state.profile.weightKg;
      const mode = body.mode === 'SETS' ? 'SETS' : 'TIME';
      // 시간 운동: 체감 강도 또는 속도(거리 ÷ 시간)로 MET를 정한다
      const basis = mode === 'SETS' ? null : body.distanceKm != null ? 'DISTANCE' : body.speedKmh != null ? 'SPEED' : 'LEVEL';
      const intensity = mode === 'SETS' || basis === 'LEVEL' ? (body.intensity ?? 'MODERATE') : null;
      const speed = basis === 'DISTANCE' ? Math.round(((body.distanceKm * 60) / body.minutes) * 100) / 100 : basis === 'SPEED' ? body.speedKmh : null;
      const km = basis === 'DISTANCE' ? body.distanceKm : basis === 'SPEED' ? Math.round(((body.speedKmh * body.minutes) / 60) * 100) / 100 : null;
      const met =
        mode === 'SETS' ? strengthMet(ex.met, intensity!) : speed != null ? metForSpeed(ex.speedMetCurve, speed) : intensity === 'LIGHT' ? ex.metLight! : intensity === 'VIGOROUS' ? ex.metVigorous! : ex.met;
      const side = mode === 'SETS' ? (body.weightSide ?? 'BOTH') : null;
      const duration = mode === 'SETS' ? Math.round(body.sets * setMinutes(movementsPerSet(side, body.reps)) * 100) / 100 : body.minutes;
      const entry: WorkoutEntry = {
        id: prev?.id ?? state.nextId++,
        date: body.date,
        exerciseId: ex.id,
        mode,
        minutes: mode === 'SETS' ? null : body.minutes,
        distanceKm: km,
        sets: mode === 'SETS' ? body.sets : null,
        reps: mode === 'SETS' ? body.reps : null,
        liftedKg: mode === 'SETS' ? body.liftedKg : null,
        volumeKg: mode === 'SETS' ? body.sets * body.reps * body.liftedKg * loadMultiplier(side) : null,
        weightSide: side,
        durationMinutes: duration,
        bodyPart: ex.bodyPart,
        nameSnapshot: ex.name,
        weightKgSnapshot: bw,
        metSnapshot: met,
        kcalPerKgKmSnapshot: null,
        intensityBasis: basis,
        intensity,
        speedKmh: speed,
        energySystem: ex.energySystem,
        calculatedKcal: ((met * 3.5 * bw) / 200) * duration,
      };
      state.workouts = [...state.workouts.filter((w) => w.id !== entry.id), entry];
      return json(workoutId ? 200 : 201, entry);
    }
    if (method === 'DELETE' && workoutId) {
      state.workouts = state.workouts.filter((w) => w.id !== Number(workoutId[1]));
      return json(204, null);
    }
    if (method === 'PUT' && path === '/profile') {
      state.profile = { id: 1, ...body, updatedAt: new Date().toISOString() } as Profile;
      return json(200, profileView());
    }

    // ---- 체성분 ----
    if (method === 'GET' && path === '/body-compositions') {
      const from = url.searchParams.get('from') ?? '';
      const to = url.searchParams.get('to') ?? '';
      const items = state.bodies
        .map(bodyView)
        .filter((b) => b.measuredOn >= from && b.measuredOn <= to)
        .sort((a, b) => a.measuredOn.localeCompare(b.measuredOn));
      return json(200, items);
    }
    const analysisId = /^\/body-compositions\/(\d+)\/analysis$/.exec(path);
    if (method === 'GET' && analysisId) {
      const fixture = state.bodies.find((x) => x.id === Number(analysisId[1]));
      if (!fixture) return json(404, { code: 'NOT_FOUND', message: '체성분 기록을(를) 찾을 수 없습니다.', fieldErrors: {} });
      return json(200, analysisFixture(bodyView(fixture), state.profile));
    }
    const bodyId = /^\/body-compositions\/(\d+)$/.exec(path);
    if ((method === 'POST' && path === '/body-compositions') || (method === 'PUT' && bodyId)) {
      const id = bodyId ? Number(bodyId[1]) : state.nextId++;
      if (state.bodies.some((b) => b.measuredOn === body.measuredOn && b.id !== id))
        return json(409, {
          code: 'DUPLICATE_DATE',
          message: '이 날짜에는 이미 기록이 있어요.',
          fieldErrors: { measuredOn: '이 날짜에는 이미 기록이 있어요.' },
        });
      const entry = bodyView({ id, ...body });
      state.bodies = [...state.bodies.filter((b) => b.id !== id), entry];
      return json(bodyId ? 200 : 201, entry);
    }
    if (method === 'DELETE' && bodyId) {
      state.bodies = state.bodies.filter((b) => b.id !== Number(bodyId[1]));
      return json(204, null);
    }
    return json(404, { code: 'NOT_FOUND', message: '없음', fieldErrors: {} });
  };

  document.cookie = 'XSRF-TOKEN=; max-age=0; path=/';
  const fetchMock = vi.fn(handler);
  vi.stubGlobal('fetch', fetchMock);
  return { state, fetchMock };
}
