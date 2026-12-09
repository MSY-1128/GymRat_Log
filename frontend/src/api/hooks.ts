import { keepPreviousData, type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type {
  BodyCompositionInput,
  Credentials,
  Food,
  FoodInput,
  FoodSort,
  Goal,
  MealInput,
  MealType,
  MfdsKind,
  Paper,
  PaperCategory,
  PaperPage,
  PaperSearch,
  ProfileInput,
  RecentSort,
  User,
  WorkoutInput,
} from './types';

export const keys = {
  me: ['me'] as const,
  profile: ['profile'] as const,
  foods: (q: string, page: number, favorites = false, sort: FoodSort = 'NAME', size = 10) =>
    ['foods', q, page, favorites, sort, size] as const,
  recentFoods: (sort: RecentSort, limit: number) => ['recent-foods', sort, limit] as const,
  externalFoods: (q: string, page: number, kind: MfdsKind, maker: string) =>
    ['external-foods', q, kind, maker, page] as const,
  barcode: (code: string) => ['barcode', code] as const,
  exercises: ['exercises'] as const,
  meals: (date: string) => ['meals', date] as const,
  workouts: (date: string) => ['workouts', date] as const,
  summary: (date: string) => ['summary', date] as const,
  stats: (from: string, to: string) => ['stats', from, to] as const,
  limits: (date: string) => ['limits', date] as const,
  macros: (date: string) => ['macros', date] as const,
  papers: (s: PaperSearch) => ['papers', s.category, s.q, s.page, s.sort, s.evidence, s.freeFullText] as const,
  paperAbstract: (pmid: string) => ['paper-abstract', pmid] as const,
  paperScraps: ['paper-scraps'] as const,
  mealPlan: (goal: string, variant: number) => ['meal-plan', goal, variant] as const,
  body: (from: string, to: string) => ['body', from, to] as const,
  bodyAnalysis: (id: number) => ['body-analysis', id] as const,
};

/** 로그인 사용자. 로그인하지 않았으면 data === null. */
export const useMe = () =>
  useQuery({ queryKey: keys.me, queryFn: api.me, staleTime: Infinity, retry: false });

/**
 * 로그인 사용자를 바꾸고 이전 사용자의 캐시(식단·운동 등)를 지운다.
 * qc.clear()는 화면이 구독 중인 me 쿼리까지 지워 화면이 바뀌지 않으므로, me는 값만 바꿔 화면에 알린다.
 */
export function resetSession(qc: QueryClient, user: User | null) {
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== keys.me[0] });
  qc.setQueryData(keys.me, user);
}

/** 로그인·가입 성공 시 새 사용자로 시작한다. */
function useStartSession() {
  const qc = useQueryClient();
  return (user: User) => resetSession(qc, user);
}

export function useLogin() {
  const start = useStartSession();
  return useMutation({ mutationFn: (input: Credentials) => api.login(input), onSuccess: start });
}

export function useSignup() {
  const start = useStartSession();
  return useMutation({ mutationFn: (input: Credentials) => api.signup(input), onSuccess: start });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.logout,
    // 서버 세션이 이미 끝났어도(401) 화면은 로그아웃 상태로 만든다
    onSettled: () => resetSession(qc, null),
  });
}

export const useProfile = () => useQuery({ queryKey: keys.profile, queryFn: api.getProfile });

export const useFoods = (
  q: string,
  page: number,
  opts: { favorites?: boolean; sort?: FoodSort; size?: number; enabled?: boolean } = {},
) =>
  useQuery({
    queryKey: keys.foods(q, page, opts.favorites ?? false, opts.sort ?? 'NAME', opts.size ?? 10),
    queryFn: () => api.searchFoods(q, page, opts.size ?? 10, { favorites: opts.favorites, sort: opts.sort }),
    placeholderData: keepPreviousData,
    enabled: opts.enabled ?? true,
  });

/** 최근에 기록한 음식(최근 순 또는 자주 먹은 순). */
export const useRecentFoods = (sort: RecentSort, limit = 20, enabled = true) =>
  useQuery({
    queryKey: keys.recentFoods(sort, limit),
    queryFn: () => api.recentFoods(limit, sort),
    placeholderData: keepPreviousData,
    enabled,
  });

/** 바코드 → 영양성분 후보. 버튼을 누를 때만 조회하고 자동 재시도하지 않는다(외부 API 한도 보호). */
export const useBarcodeLookup = (code: string) =>
  useQuery({
    queryKey: keys.barcode(code),
    queryFn: () => api.lookupBarcode(code),
    enabled: code !== '',
    staleTime: 10 * 60_000,
    retry: false,
  });

/**
 * 식약처 DB 검색. 외부 API 트래픽(개발계정 일일 한도)을 아끼기 위해 검색 버튼으로만 조회하고,
 * 결과는 10분 캐시하며 실패해도 자동 재시도하지 않는다.
 */
export const useExternalFoods = (q: string, page: number, kind: MfdsKind, maker = '') =>
  useQuery({
    queryKey: keys.externalFoods(q, page, kind, maker),
    queryFn: () => api.searchExternalFoods(q, page, kind, maker),
    enabled: q !== '' || maker !== '',
    staleTime: 10 * 60_000,
    retry: false,
    placeholderData: keepPreviousData,
  });

export const useExercises = () =>
  useQuery({ queryKey: keys.exercises, queryFn: api.getExercises, staleTime: 5 * 60_000 });

export const useMeals = (date: string) => useQuery({ queryKey: keys.meals(date), queryFn: () => api.getMeals(date) });

export const useWorkouts = (date: string) =>
  useQuery({ queryKey: keys.workouts(date), queryFn: () => api.getWorkouts(date) });

export const useSummary = (date: string) =>
  useQuery({ queryKey: keys.summary(date), queryFn: () => api.getSummary(date) });

export const useStats = (from: string, to: string) =>
  useQuery({ queryKey: keys.stats(from, to), queryFn: () => api.getStats(from, to) });

/** 하루 당류·나트륨·포화지방과 상한·최근 7일 평균 비교. 식단을 바꾸면 'limits'를 무효화한다. */
export const useLimitGuide = (date: string) =>
  useQuery({ queryKey: keys.limits(date), queryFn: () => api.getLimitGuide(date) });

/** 목표별 식단표. 프로필이 바뀌면 다시 계산한다. */
export const useMealPlan = (goal: Goal, variant: number, enabled = true) =>
  useQuery({
    queryKey: keys.mealPlan(goal, variant),
    queryFn: () => api.getMealPlan(goal, variant),
    enabled,
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useBodyCompositions = (from: string, to: string) =>
  useQuery({
    queryKey: keys.body(from, to),
    queryFn: () => api.getBodyCompositions(from, to),
    placeholderData: keepPreviousData,
  });

/** 저장 성공 후 관련 Query(목록·요약·차트)를 무효화한다. */
function useInvalidate() {
  const qc = useQueryClient();
  return (...prefixes: string[]) =>
    Promise.all(prefixes.map((p) => qc.invalidateQueries({ queryKey: [p] })));
}

export function useSaveProfile() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: ProfileInput) => api.saveProfile(input),
    onSuccess: () => invalidate('profile', 'summary', 'stats', 'limits', 'macros', 'meal-plan', 'body-analysis'),
  });
}

/** 체성분이 바뀌면 프로필의 BMR·제지방량·단백질 목표도 다시 계산된다. */
/** 측정 1건의 정형화된 분석. 프로필(성별·나이·키)이 바뀌면 다시 계산한다. */
export const useBodyAnalysis = (id: number | null) =>
  useQuery({ queryKey: keys.bodyAnalysis(id ?? 0), queryFn: () => api.getBodyAnalysis(id!), enabled: id != null });

export function useSaveBodyComposition() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, input }: { id?: number; input: BodyCompositionInput }) =>
      id == null ? api.createBodyComposition(input) : api.updateBodyComposition(id, input),
    onSuccess: () => invalidate('body', 'body-analysis', 'profile', 'limits', 'macros', 'meal-plan'),
  });
}

export function useDeleteBodyComposition() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => api.deleteBodyComposition(id),
    onSuccess: () => invalidate('body', 'body-analysis', 'profile', 'limits', 'macros', 'meal-plan'),
  });
}

export function useCreateFood() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: FoodInput) => api.createFood(input),
    onSuccess: () => invalidate('foods'),
  });
}

/** 식약처에서 가져온 음식을 내 음식에서 지운다(지난 식단 기록은 그대로). 검색 결과는 다시 '가져와서 선택'으로. */
export function useDeleteFood() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => api.deleteFood(id),
    // 식약처 검색 결과를 다시 받는 데(외부 API) 시간이 걸리므로 기다리지 않는다. 화면 반응은 바로
    onSuccess: () => {
      void invalidate('foods', 'external-foods', 'barcode');
    },
  });
}

export function useImportFood() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (externalCode: string) => api.importFood(externalCode),
    // 검색 결과의 '이미 가져옴' 표시와 내 음식 목록을 갱신한다. 식약처 검색을 다시 받는 데(외부 API)
    // 시간이 걸리므로 기다리지 않는다: 기다리면 그동안 음식이 선택되지 않고 버튼이 멈춰 보인다
    onSuccess: () => {
      void invalidate('foods', 'external-foods', 'barcode');
    },
  });
}

export function useSaveMeal() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, input }: { id?: number; input: MealInput }) =>
      id == null ? api.createMeal(input) : api.updateMeal(id, input),
    onSuccess: () => invalidate('meals', 'summary', 'stats', 'limits', 'macros', 'recent-foods'),
  });
}

export function useDeleteMeal() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => api.deleteMeal(id),
    onSuccess: () => invalidate('meals', 'summary', 'stats', 'limits', 'macros', 'recent-foods'),
  });
}

export function useSaveWorkout() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, input }: { id?: number; input: WorkoutInput }) =>
      id == null ? api.createWorkout(input) : api.updateWorkout(id, input),
    onSuccess: () => invalidate('workouts', 'summary', 'stats', 'limits'),
  });
}

export function useDeleteWorkout() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => api.deleteWorkout(id),
    onSuccess: () => invalidate('workouts', 'summary', 'stats', 'limits'),
  });
}

/** 즐겨찾기(★) 켜기·끄기. 목록 모양이 바뀌므로 음식 목록과 최근 음식을 다시 불러온다. */
export function useToggleFavorite() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ food, on }: { food: Pick<Food, 'id'>; on: boolean }) => api.setFavorite(food.id, on),
    onSuccess: () => invalidate('foods', 'recent-foods'),
  });
}

/** 음식별 1개 무게(g) 정하기. null이면 기본값으로 되돌린다. */
export function useSetPieceGrams() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, grams }: { id: number; grams: number | null }) => api.setPieceGrams(id, grams),
    onSuccess: () => {
      void invalidate('foods', 'recent-foods');
    },
  });
}

/** 고른 기록을 다른 날짜(·끼니)로 복사. mealType이 null이면 원래 끼니. */
export function useCopyMeals() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ ids, date, mealType }: { ids: number[]; date: string; mealType: MealType | null }) =>
      api.copyMeals(ids, date, mealType),
    onSuccess: () => invalidate('meals', 'summary', 'stats', 'limits', 'macros', 'recent-foods'),
  });
}

/** 하루 탄수화물·단백질·지방과 목표·최근 7일 평균 비교. 식단·프로필을 바꾸면 'macros'를 무효화한다. */
export const useMacroGuide = (date: string) =>
  useQuery({ queryKey: keys.macros(date), queryFn: () => api.getMacroGuide(date) });

/** PubMed 분야별 논문. 요청 수 제한(초당 3건)이 있어 자동 재시도하지 않는다. */
export const usePapers = (search: PaperSearch, enabled = true) =>
  useQuery({
    queryKey: keys.papers(search),
    queryFn: () => api.searchPapers(search),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    retry: false,
  });

/** 초록은 바뀌지 않으므로 한 번 받으면 다시 받지 않는다. */
export const usePaperAbstract = (pmid: string, enabled: boolean) =>
  useQuery({
    queryKey: keys.paperAbstract(pmid),
    queryFn: () => api.getPaperAbstract(pmid),
    enabled,
    staleTime: Infinity,
    retry: false,
  });

export const usePaperScraps = (enabled = true) =>
  useQuery({ queryKey: keys.paperScraps, queryFn: api.getPaperScraps, enabled });

/** 스크랩 켜기/끄기. 검색 결과의 표시(☆/★)는 다시 받지 않고 바로 바꾼다. */
export function useToggleScrap() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ paper, category }: { paper: Paper; category: PaperCategory | null }) =>
      paper.scrapped ? api.unscrapPaper(paper.pmid) : api.scrapPaper(paper.pmid, category),
    onSuccess: (_data, { paper }) => {
      const scrapped = !paper.scrapped;
      qc.setQueriesData<PaperPage>({ queryKey: ['papers'] }, (old) =>
        old
          ? { ...old, items: old.items.map((p) => (p.pmid === paper.pmid ? { ...p, scrapped } : p)) }
          : old,
      );
      return qc.invalidateQueries({ queryKey: keys.paperScraps });
    },
  });
}
