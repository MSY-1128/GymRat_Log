import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { MealEntry, Profile } from '../api/types';
import { createFakeServer, renderWithProviders } from '../test/utils';

const DAY = '2026-03-10';

const meal = (over: Partial<MealEntry>): MealEntry => ({
  id: 7, date: DAY, mealType: 'SNACK', foodId: 1, grams: 100, foodNameSnapshot: '현미밥',
  kcalPer100Snapshot: 150, carbsPer100Snapshot: 32, proteinPer100Snapshot: 3, fatPer100Snapshot: 1,
  calculatedKcal: 150, carbsG: 32, proteinG: 3, fatG: 1, sugarsG: null, sodiumMg: null, saturatedFatG: null,
  ...over,
});

const PROFILE = {
  id: 1, age: 30, sexForFormula: 'MALE', heightCm: 175, weightKg: 70, activityFactor: 1.2, goal: 'MAINTAIN',
  dailyTargetKcal: 2000, bmrMethod: 'FORMULA', proteinGPerKgLean: null, macroMode: 'RATIO', fatPct: 25,
  carbsTargetG: null, fatTargetG: null, updatedAt: '2026-03-01T00:00:00Z',
} as unknown as Profile;

/** 음식 추가 창을 연다(최근 기록이 없으면 전체 탭으로 시작). */
async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: '음식 추가' }));
  return screen.findByRole('dialog', { name: '음식 추가' });
}

describe('TodayPage', () => {
  it('shows an error with retry and recovers after retry', async () => {
    const { state } = createFakeServer();
    state.failures.set('GET /summary', {
      count: 1,
      status: 500,
      body: { code: 'INTERNAL_ERROR', message: '일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' },
    });
    state.meals.push(meal({ id: 1, mealType: 'LUNCH', grams: 200, calculatedKcal: 300, carbsG: 64, proteinG: 6, fatG: 2 }));

    renderWithProviders(<App />, `/?date=${DAY}`);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('일시적인 오류가 발생했습니다');
    await userEvent.click(within(alert).getByRole('button', { name: '다시 시도' }));

    expect(await screen.findByTestId('consumed-kcal')).toHaveTextContent('300');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // 목표 미설정이면 남은 칼로리는 '미설정'
    expect(screen.getByText('미설정')).toBeInTheDocument();
    // 같은 화면에 끼니별 다이어리가 이어진다
    expect(await within(screen.getByTestId('meal-group-LUNCH')).findByText('현미밥')).toBeInTheDocument();
  });

  it('shows a network error message when the backend is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    renderWithProviders(<App />, `/?date=${DAY}`);
    const alerts = await screen.findAllByRole('alert');
    expect(alerts[0]).toHaveTextContent('서버에 연결할 수 없습니다');
  });

  it('shows three rings and target bars for energy, protein, carbs and fat', async () => {
    const { state } = createFakeServer();
    state.profile = PROFILE;
    state.meals.push(
      meal({ id: 1, mealType: 'LUNCH', grams: 200, calculatedKcal: 300, carbsG: 64, proteinG: 6, fatG: 2 }),
      meal({ id: 2, mealType: 'DINNER', foodId: 2, foodNameSnapshot: '닭가슴살', grams: 300, calculatedKcal: 2400, carbsG: 0, proteinG: 93, fatG: 10.8 }),
    );
    const user = userEvent.setup();
    renderWithProviders(<App />, `/?date=${DAY}`);

    // 섭취 · 소모 추정 · 남음
    expect(await screen.findByTestId('consumed-kcal')).toHaveTextContent('2,700');
    expect(screen.getByTestId('burned-kcal')).toBeInTheDocument();
    expect(screen.getByTestId('remaining-kcal')).toHaveTextContent('-700');
    expect(screen.getByRole('meter', { name: '목표 대비 섭취' })).toHaveAttribute('aria-valuemax', '2000');

    // 목표: 단백질 70kg × 1.6 = 112g, 지방 2000 × 25% ÷ 9 = 56g, 탄수화물 (2000 − 448 − 504) ÷ 4 = 262g
    const bars = screen.getByTestId('target-bars');
    expect(within(bars).getByRole('meter', { name: '단백질 목표 대비 섭취' })).toHaveAttribute('aria-valuemax', '112');
    expect(within(bars).getByRole('meter', { name: '지방 목표 대비 섭취' })).toHaveAttribute('aria-valuemax', '56');
    expect(within(bars).getByRole('meter', { name: '탄수화물 목표 대비 섭취' })).toHaveAttribute('aria-valuemax', '262');
    expect(within(bars).getByText(/체중 1kg당 1.6g/)).toBeInTheDocument();
    // 에너지 초과: ▲ + '초과' 문구로도 알린다
    await user.click(within(bars).getByRole('button', { name: '남음' }));
    expect(within(bars).getByRole('button', { name: '남음' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(bars).getByText(/kcal 초과/)).toBeInTheDocument();
    expect(within(bars).getAllByText(/g 남음/).length).toBeGreaterThan(0);

    // 이름을 누르면 그 영양소를 가장 많이 준 음식
    await user.click(within(bars).getByRole('button', { name: /단백질/ }));
    const top = within(bars).getByRole('list', { name: '단백질 많이 준 음식' });
    expect(within(top).getAllByRole('listitem')[0]).toHaveTextContent('닭가슴살');

    // 운동 그룹도 같은 다이어리에
    expect(screen.getByTestId('diary-workouts')).toHaveTextContent('기록 없음');
  });

  it('switches the third ring to balance mode from the display settings', async () => {
    const { state } = createFakeServer();
    state.profile = PROFILE;
    const user = userEvent.setup();
    renderWithProviders(<App />, `/settings?date=${DAY}`);
    const display = await screen.findByRole('region', { name: '화면 표시' });
    await user.click(within(display).getByRole('radio', { name: /밸런스/ }));
    await user.click(within(display).getByRole('switch', { name: /에너지 요약/ }));
    expect(within(display).getByRole('switch', { name: /에너지 요약/ })).toHaveAttribute('aria-checked', 'false');
    // 설정은 이 브라우저에 저장된다
    expect(JSON.parse(localStorage.getItem('fitlog.display') ?? '{}')).toMatchObject({ ringMode: 'BALANCE', showEnergy: false });

    await user.click(within(display).getByRole('switch', { name: /에너지 요약/ }));
    await user.click(screen.getByRole('link', { name: '오늘' }));
    expect(await screen.findByTestId('balance-kcal')).toBeInTheDocument();
    expect(screen.getByText(/밸런스 = 소모 추정 − 섭취/)).toBeInTheDocument();
  });

  it('saves fixed carbohydrate and fat targets', async () => {
    const { state } = createFakeServer();
    state.profile = PROFILE;
    const user = userEvent.setup();
    renderWithProviders(<App />, `/settings?date=${DAY}`);
    const form = await screen.findByRole('form', { name: '프로필' });
    await user.click(within(form).getByRole('radio', { name: '고정 g' }));
    await user.click(within(form).getByRole('button', { name: '프로필 저장' }));
    expect(within(form).getByText('0~1500 사이 정수로 입력해 주세요.')).toBeInTheDocument();

    await user.type(within(form).getByLabelText('탄수화물 목표 (g)'), '250');
    await user.type(within(form).getByLabelText('지방 목표 (g)'), '60');
    await user.click(within(form).getByRole('button', { name: '프로필 저장' }));
    await waitFor(() =>
      expect(state.calls.find((c) => c.method === 'PUT' && c.path === '/profile')?.body).toMatchObject({
        macroMode: 'FIXED',
        carbsTargetG: 250,
        fatTargetG: 60,
      }),
    );
    expect(await screen.findByTestId('carbs-target')).toHaveTextContent('250 g');
    expect(screen.getByTestId('fat-target')).toHaveTextContent('60 g');
  });
});

describe('MealsPage', () => {
  beforeEach(() => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('adds a meal from the dialog and refreshes the list and totals', async () => {
    const { state } = createFakeServer();
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);

    expect(await screen.findByRole('button', { name: '아침 식단 추가하기' })).toHaveTextContent('+ 아침 기록하기');
    expect(await screen.findByTestId('meal-total')).toHaveTextContent('합계 0 kcal');

    const dialog = await openDialog(user);
    // 최근 기록이 없으면 전체 탭
    expect(await within(dialog).findByRole('tab', { name: '전체' })).toHaveAttribute('aria-selected', 'true');
    await user.click(await within(dialog).findByRole('radio', { name: /닭가슴살/ }));
    const mealTypes = within(dialog).getByRole('group', { name: '식사 구분' });
    await user.click(within(mealTypes).getByRole('radio', { name: '저녁' }));
    const grams = within(dialog).getByLabelText('섭취량 (g)');
    await user.clear(grams);
    await user.type(grams, '150');
    // 고른 양 기준 미리보기
    expect(within(dialog).getByTestId('add-preview')).toHaveTextContent('248 kcal');
    await user.click(within(dialog).getByRole('button', { name: '식단 추가' }));

    // 서버로 보낸 값(클라이언트 계산값은 보내지 않음)
    await waitFor(() =>
      expect(state.calls.find((c) => c.method === 'POST' && c.path === '/meals')?.body).toEqual({
        date: DAY,
        mealType: 'DINNER',
        foodId: 2,
        grams: 150,
      }),
    );
    const list = await within(await screen.findByTestId('meal-group-DINNER')).findByRole('list');
    expect(within(list).getByText('닭가슴살')).toBeInTheDocument();
    expect(within(list).getByText('248 kcal')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('meal-total')).toHaveTextContent('합계 248 kcal'));
    expect(screen.getByText('식단을 추가했어요.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('converts servings to grams only for foods with servingGrams', async () => {
    const { state } = createFakeServer();
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    const dialog = await openDialog(user);

    await user.click(await within(dialog).findByRole('radio', { name: /닭가슴살/ }));
    // 1인분 정보가 없으면 인분 단위가 없다
    expect(within(dialog).queryByRole('option', { name: /인분/ })).not.toBeInTheDocument();

    // 1인분 중량이 있으면 1인분으로 고른다
    await user.click(within(dialog).getByRole('radio', { name: /현미밥/ }));
    expect(within(dialog).getByLabelText('단위')).toHaveValue('serving');
    const amount = within(dialog).getByLabelText('섭취량 (인분)');
    await user.clear(amount);
    await user.type(amount, '1.5');
    await user.click(within(dialog).getByRole('button', { name: '식단 추가' }));

    await waitFor(() =>
      expect(state.calls.find((c) => c.method === 'POST' && c.path === '/meals')?.body).toMatchObject({
        foodId: 1,
        unit: 'SERVING',
        quantity: 1.5,
      }),
    );
    // g 변환은 서버가 한다(1.5 × 210g)
    await waitFor(() => expect(state.meals.at(-1)?.grams).toBe(315));
  });

  it('shows server field errors and client validation without calling the API', async () => {
    const { state } = createFakeServer();
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    const dialog = await openDialog(user);

    // 음식을 고르기 전에는 아래 영역이 한 줄로 접혀 있어 제출할 수 없다
    expect(within(dialog).queryByRole('button', { name: '식단 추가' })).not.toBeInTheDocument();
    expect(within(dialog).getByText(/음식을 골라 주세요/)).toHaveTextContent(/에 추가돼요/);
    expect(state.calls.some((c) => c.method === 'POST')).toBe(false);

    state.failures.set('POST /meals', {
      count: 1,
      status: 400,
      body: { code: 'VALIDATION_ERROR', message: '입력값을 확인해 주세요.', fieldErrors: { grams: '5000 이하여야 합니다.' } },
    });
    await user.click(await within(dialog).findByRole('radio', { name: /닭가슴살/ }));
    await user.click(within(dialog).getByRole('button', { name: '식단 추가' }));
    expect(await within(dialog).findByText('5000 이하여야 합니다.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('섭취량 (g)')).toHaveAttribute('aria-invalid', 'true');

    // 닫기 → 연 버튼으로 포커스가 돌아온다
    await user.click(within(dialog).getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '음식 추가' })).toHaveFocus();
  });

  it('groups records by meal and adds to a meal from its group', async () => {
    const { state } = createFakeServer();
    state.meals.push(meal({}));
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);

    // 네 끼니가 모두 보이고, 기록이 있는 끼니엔 소계가 붙는다
    expect(await screen.findByTestId('meal-group-SNACK')).toHaveTextContent('150 kcal');
    expect(screen.getByTestId('meal-group-BREAKFAST')).toHaveTextContent('기록 없음');

    await user.click(screen.getByRole('button', { name: '아침 식단 추가하기' }));
    const dialog = await screen.findByRole('dialog', { name: '음식 추가' });
    expect(within(dialog).getByText(/음식을 골라 주세요/)).toHaveTextContent('아침에 추가돼요');

    await user.click(within(dialog).getByRole('tab', { name: '전체' }));
    await user.click(await within(dialog).findByRole('radio', { name: /닭가슴살/ }));
    const mealTypes = within(dialog).getByRole('group', { name: '식사 구분' });
    expect(within(mealTypes).getByRole('radio', { name: '아침' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: '식단 추가' }));
    await waitFor(() =>
      expect(state.calls.find((c) => c.method === 'POST' && c.path === '/meals')?.body).toMatchObject({
        mealType: 'BREAKFAST',
      }),
    );
    expect(await within(screen.getByTestId('meal-group-BREAKFAST')).findByText('닭가슴살')).toBeInTheDocument();
  });

  it('shows recent foods first and adds one with the keyboard only', async () => {
    const { state } = createFakeServer();
    state.meals.push(meal({ date: '2026-03-09', grams: 180 }));
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    const dialog = await openDialog(user);

    // 검색 전: 최근 탭 + 지난번 양
    expect(within(dialog).getByRole('tab', { name: '최근' })).toHaveAttribute('aria-selected', 'true');
    expect(await within(dialog).findByRole('radio', { name: /현미밥.*지난번 180g/ })).toBeInTheDocument();
    expect(within(dialog).getByLabelText('음식 검색')).toHaveFocus();

    // 검색어 → Tab(첫 결과 + 양 칸) → Enter(추가)
    await user.type(within(dialog).getByLabelText('음식 검색'), '현미');
    await user.keyboard('{Tab}');
    expect(within(dialog).getByRole('radio', { name: /현미밥/ })).toBeChecked();
    const amount = within(dialog).getByLabelText('섭취량 (g)');
    await waitFor(() => expect(amount).toHaveFocus());
    expect(amount).toHaveValue(180);
    await user.keyboard('{Enter}');
    await waitFor(() =>
      expect(state.calls.find((c) => c.method === 'POST' && c.path === '/meals')?.body).toMatchObject({
        foodId: 1,
        grams: 180,
        date: DAY,
      }),
    );
  });

  it('stars a food and shows it in the favorites tab', async () => {
    const { state } = createFakeServer();
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    const dialog = await openDialog(user);

    await user.click(await within(dialog).findByRole('button', { name: '닭가슴살 즐겨찾기' }));
    await waitFor(() => expect(state.calls.some((c) => c.method === 'PUT' && c.path === '/foods/2/favorite')).toBe(true));
    expect(await within(dialog).findByRole('button', { name: '닭가슴살 즐겨찾기' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(within(dialog).getByRole('tab', { name: '즐겨찾기' }));
    expect(await within(dialog).findByRole('radio', { name: /닭가슴살/ })).toBeInTheDocument();
    expect(within(dialog).queryByRole('radio', { name: /현미밥/ })).not.toBeInTheDocument();
  });

  it('keeps the dialog open with continuous add', async () => {
    const { state } = createFakeServer();
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    const dialog = await openDialog(user);
    await user.click(await within(dialog).findByRole('radio', { name: /닭가슴살/ }));
    await user.click(within(dialog).getByRole('checkbox', { name: '계속 추가' }));
    await user.click(within(dialog).getByRole('button', { name: '식단 추가' }));
    expect(await within(dialog).findByText(/'닭가슴살' 100g을 추가했어요/)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    // 아래 영역이 다시 한 줄로 접힌다
    expect(within(dialog).getByText(/에 추가돼요/)).toBeInTheDocument();
    expect(state.calls.filter((c) => c.method === 'POST' && c.path === '/meals')).toHaveLength(1);
  });

  it('edits the amount inline and moves a record to another meal', async () => {
    const { state } = createFakeServer();
    state.meals.push(meal({}));
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);

    await user.click(await screen.findByRole('button', { name: '현미밥 양 100g 수정' }));
    const input = screen.getByLabelText('현미밥 섭취량 (g)');
    await user.clear(input);
    await user.type(input, '200{Enter}');
    await waitFor(() =>
      expect(state.calls.find((c) => c.method === 'PUT' && c.path === '/meals/7')?.body).toMatchObject({ grams: 200 }),
    );
    expect(await screen.findByText("'현미밥' 양을 200g으로 바꿨어요.")).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '현미밥 메뉴' }));
    await user.click(screen.getByRole('menuitem', { name: '점심(으)로 옮기기' }));
    expect(await within(screen.getByTestId('meal-group-LUNCH')).findByText('현미밥')).toBeInTheDocument();
    expect(screen.getByTestId('meal-group-SNACK')).toHaveTextContent('기록 없음');
  });

  it('records pieces (김밥 6알) and lets me change the weight of one piece', async () => {
    const { state } = createFakeServer();
    state.foods.push({
      id: 50, name: '김밥', kcal: 150, carbsG: 25, proteinG: 5, fatG: 3, servingGrams: null, source: 'DEMO',
      volumeBased: false, sugarsG: null, sodiumMg: null, saturatedFatG: null, pieceGrams: 23, pieceLabel: '알',
      pieceCustom: false,
    });
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole('tab', { name: '전체' }));
    await user.click(await within(dialog).findByRole('radio', { name: /김밥/ }));

    // 1개 무게를 아는 음식은 개수로 시작한다
    expect(within(dialog).getByLabelText('단위')).toHaveValue('piece');
    expect(within(dialog).getByRole('option', { name: '알 (23g)' })).toBeInTheDocument();
    const count = within(dialog).getByLabelText('섭취량 (알)');
    await user.clear(count);
    await user.type(count, '6');
    expect(within(dialog).getByTestId('add-preview')).toHaveTextContent('= 138g');
    expect(within(dialog).getByTestId('add-preview')).toHaveTextContent('207 kcal');
    await user.click(within(dialog).getByRole('button', { name: '식단 추가' }));

    // 개수로 보내고 g 변환은 서버가 한다
    await waitFor(() =>
      expect(state.calls.find((c) => c.method === 'POST' && c.path === '/meals')?.body).toEqual({
        date: DAY, mealType: expect.any(String), foodId: 50, unit: 'PIECE', quantity: 6,
      }),
    );
    expect(await screen.findByRole('button', { name: '김밥 양 6알 (138g) 수정' })).toBeInTheDocument();

    // 1알 무게를 고치면 음식에 먼저 저장하고 기록한다
    const again = await openDialog(user);
    await user.click(within(again).getByRole('tab', { name: '전체' }));
    await user.click(await within(again).findByRole('radio', { name: /김밥/ }));
    const weight = within(again).getByLabelText('1알 무게 (g)');
    await user.clear(weight);
    await user.type(weight, '30');
    await user.click(within(again).getByRole('button', { name: '식단 추가' }));
    await waitFor(() =>
      expect(state.calls.find((c) => c.method === 'PUT' && c.path === '/foods/50/piece')?.body).toEqual({ grams: 30 }),
    );
    expect(await screen.findByRole('button', { name: '김밥 양 1알 (30g) 수정' })).toBeInTheDocument();
  });

  it('hides the kcal total when the meal list fails to load', async () => {
    const { state } = createFakeServer();
    state.failures.set('GET /meals', { count: 99, status: 503, body: { code: 'UNAVAILABLE', message: '잠시 후' } });
    renderWithProviders(<App />, `/meals?date=${DAY}`);

    expect(await screen.findByRole('button', { name: '다시 시도' })).toBeInTheDocument();
    // 합계 API는 성공해도 목록이 없으면 "합계 0 kcal"를 보이지 않는다
    await waitFor(() => expect(state.calls.some((c) => c.path === '/summary')).toBe(true));
    expect(screen.queryByTestId('meal-total')).not.toBeInTheDocument();
  });

  it('deletes a meal without a confirm dialog and undoes it from the toast', async () => {
    const { state } = createFakeServer();
    state.meals.push(meal({}));
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);

    await user.click(await screen.findByRole('button', { name: '현미밥 메뉴' }));
    await user.click(screen.getByRole('menuitem', { name: '삭제' }));
    expect(window.confirm).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: '간식 식단 추가하기' })).toHaveTextContent('+ 간식 기록하기');
    await waitFor(() => expect(screen.getByTestId('meal-total')).toHaveTextContent('합계 0 kcal'));
    expect(screen.getByText('식단 기록을 삭제했어요.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '되돌리기' }));
    await waitFor(() =>
      expect(state.calls.find((c) => c.method === 'POST' && c.path === '/meals')?.body).toEqual({
        date: DAY,
        mealType: 'SNACK',
        foodId: 1,
        grams: 100,
      }),
    );
    expect(await within(screen.getByTestId('meal-group-SNACK')).findByText('현미밥')).toBeInTheDocument();
  });

  it('copies selected records to another day and copies yesterday’s meal', async () => {
    const { state } = createFakeServer();
    state.meals.push(
      meal({}),
      meal({ id: 8, date: '2026-03-09', mealType: 'BREAKFAST', foodId: 2, foodNameSnapshot: '닭가슴살' }),
    );
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);

    // 어제 아침 복사
    await user.click(await screen.findByRole('button', { name: '어제 아침 복사' }));
    await waitFor(() =>
      expect(state.calls.find((c) => c.method === 'POST' && c.path === '/meals/copy')?.body).toEqual({
        ids: [8],
        date: DAY,
        mealType: 'BREAKFAST',
      }),
    );
    expect(await within(screen.getByTestId('meal-group-BREAKFAST')).findByText('닭가슴살')).toBeInTheDocument();

    // 골라서 다른 날로 복사
    await user.click(screen.getByRole('checkbox', { name: '현미밥 선택' }));
    const bar = screen.getByRole('region', { name: '선택한 기록' });
    expect(bar).toHaveTextContent('1개 선택');
    await user.click(within(bar).getByRole('button', { name: '다른 날로 복사' }));
    const to = within(bar).getByLabelText('복사할 날짜');
    fireEvent.change(to, { target: { value: '2026-03-12' } });
    await user.click(within(bar).getByRole('button', { name: '이 날로 복사' }));
    await waitFor(() =>
      expect(state.calls.filter((c) => c.path === '/meals/copy')[1]?.body).toEqual({
        ids: [7],
        date: '2026-03-12',
        mealType: null,
      }),
    );
    expect(await screen.findByText('기록 1개를 3/12로 복사했어요.')).toBeInTheDocument();
  });
});

describe('WorkoutsPage', () => {
  it('asks for a profile before recording workouts', async () => {
    createFakeServer();
    renderWithProviders(<App />, `/workouts?date=${DAY}`);
    const notice = await screen.findByText(/먼저/);
    expect(notice).toHaveTextContent('설정에서 프로필을 저장해 주세요');
    expect(within(notice).getByRole('link', { name: '설정' })).toHaveAttribute('href', `/settings?date=${DAY}`);
    expect(screen.queryByRole('button', { name: '운동 추가' })).not.toBeInTheDocument();
  });
});

describe('Date navigation', () => {
  it('moves to the previous day and refetches that day', async () => {
    const { fetchMock } = createFakeServer();
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    await screen.findByRole('button', { name: '아침 식단 추가하기' });
    await user.click(screen.getByRole('button', { name: '이전 날짜' }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.map((c) => String(c[0]))).toContain('/api/v1/meals?date=2026-03-09'),
    );
    expect(screen.getByLabelText('날짜 선택')).toHaveValue('2026-03-09');
  });
});
