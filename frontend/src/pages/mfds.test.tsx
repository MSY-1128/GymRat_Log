import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { ExternalFood } from '../api/types';
import { createFakeServer, renderWithProviders } from '../test/utils';

const DAY = '2026-11-21';

const ext = (over: Partial<ExternalFood>): ExternalFood => ({
  externalCode: 'D101-050000000-0001',
  name: '현미밥',
  makerName: null,
  dbGroupName: '음식',
  dbClassName: '품목대표',
  restaurant: false,
  category: '밥류',
  kcal: 172,
  carbsG: 38.9,
  proteinG: 3.1,
  fatG: 0.47,
  sugarsG: 0,
  sodiumMg: 2,
  saturatedFatG: 0.18,
  servingGrams: 230,
  basisLabel: '100g',
  volumeBased: false,
  missingNutrients: [],
  importedFoodId: null,
  ...over,
});

/** 음식 추가 창을 열고 식약처 DB 탭으로 간다. */
async function openMfds(user: ReturnType<typeof userEvent.setup>) {
  renderWithProviders(<App />, `/meals?date=${DAY}`);
  await user.click(await screen.findByRole('button', { name: '음식 추가' }));
  await user.click(await screen.findByRole('tab', { name: '식약처 DB' }));
  return screen.getByRole('search', { name: '식약처 식품영양성분DB 검색' });
}

describe('식약처 DB 연동', () => {
  it('searches as soon as typing stops, imports by code only, then selects the food in servings', async () => {
    const { state } = createFakeServer();
    state.external = [
      ext({}),
      ext({
        externalCode: 'D401-050000000-0001',
        name: '순 현미밥',
        kcal: 129,
        servingGrams: 250,
        basisLabel: '100mL',
        volumeBased: true,
      }),
      ext({ externalCode: 'D202-1', name: '현미밥 마카롱', missingNutrients: ['carbsG', 'fatG'], servingGrams: null }),
    ];
    const user = userEvent.setup();
    await openMfds(user);

    // 검색 버튼 없이 입력을 멈추면 찾는다(글자마다 부르지 않고 한 번만)
    await user.type(screen.getByLabelText('음식 검색'), '현미밥');
    const results = await screen.findByRole('list', { name: '식약처 DB 검색 결과' }, { timeout: 3000 });
    expect(state.calls.filter((c) => c.path === '/foods/external')).toHaveLength(1);
    expect(screen.getByText('3건')).toBeInTheDocument();
    expect(within(results).getByText('원본은 100mL 기준 · 1mL ≈ 1g으로 계산해요')).toBeInTheDocument();
    expect(within(results).getByText('탄수화물·지방 정보 없음(0으로 계산)')).toBeInTheDocument();
    expect(state.calls.find((c) => c.path === '/foods/external')).toBeDefined();

    await user.click(within(results).getByRole('button', { name: '순 현미밥 가져와서 선택' }));

    // 영양값은 보내지 않고 식품코드만 보낸다
    await waitFor(() =>
      expect(state.calls.find((c) => c.method === 'POST' && c.path === '/foods/import')?.body).toEqual({
        externalCode: 'D401-050000000-0001',
      }),
    );
    expect(await screen.findByText("'순 현미밥'을(를) 내 음식에 추가하고 선택했어요.")).toBeInTheDocument();
    expect(screen.getByText('순 현미밥', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByLabelText('섭취량 (인분)')).toHaveValue(1);
    expect(screen.getByText(/1mL ≈ 1g으로 계산해요\.$/)).toBeInTheDocument();
    // 이미 가져온 항목은 '선택'으로 바뀐다
    expect(await within(results).findByRole('button', { name: '순 현미밥 선택' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '식단 추가' }));
    await waitFor(() =>
      expect(state.calls.find((c) => c.method === 'POST' && c.path === '/meals')?.body).toMatchObject({
        foodId: state.foods.find((f) => f.source === 'MFDS')?.id,
        unit: 'SERVING',
        quantity: 1,
      }),
    );
  });

  it('deletes an imported food from the MFDS results and lets it be picked again', async () => {
    const { state } = createFakeServer();
    state.external = [ext({})];
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const user = userEvent.setup();
    await openMfds(user);
    await user.type(screen.getByLabelText('음식 검색'), '현미밥');
    await user.click(screen.getByRole('button', { name: '검색' }));
    const results = await screen.findByRole('list', { name: '식약처 DB 검색 결과' });
    await user.click(within(results).getByRole('button', { name: '현미밥 가져와서 선택' }));
    expect(await screen.findByText('현미밥', { selector: 'strong' })).toBeInTheDocument();
    const imported = state.foods.find((f) => f.source === 'MFDS')!;

    // 가져오기 전에는 삭제 버튼이 없고, 가져온 뒤 검색 결과에 생긴다. 위쪽 음식 검색 목록에는 없다
    const del = await within(results).findByRole('button', { name: '현미밥 내 음식에서 삭제' });
    expect(screen.getAllByRole('button', { name: /내 음식에서 삭제/ })).toHaveLength(1);

    await user.click(del);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('다시 가져와서 선택할 수 있어요.'));
    expect(await screen.findByText("'현미밥'을(를) 내 음식에서 삭제했어요.")).toBeInTheDocument();
    expect(state.calls.some((c) => c.method === 'DELETE' && c.path === `/foods/${imported.id}`)).toBe(true);
    // 선택이 풀리고, 결과는 다시 '가져와서 선택'으로 돌아간다
    expect(screen.queryByText('현미밥', { selector: 'strong' })).not.toBeInTheDocument();
    const again = await within(results).findByRole('button', { name: '현미밥 가져와서 선택' });
    expect(within(results).queryByRole('button', { name: '현미밥 내 음식에서 삭제' })).not.toBeInTheDocument();

    // 다시 고르면 다시 선택된다
    await user.click(again);
    expect(await screen.findByText('현미밥', { selector: 'strong' })).toBeInTheDocument();
    expect(await within(results).findByRole('button', { name: '현미밥 내 음식에서 삭제' })).toBeInTheDocument();
    confirm.mockRestore();
  });

  it('searches with the Enter key, also after Korean composition, without submitting the meal form', async () => {
    const { state } = createFakeServer();
    state.external = [ext({})];
    const user = userEvent.setup();
    await openMfds(user);
    const externalCalls = () => state.calls.filter((c) => c.path === '/foods/external');

    // 빈 칸에서 Enter는 아무것도 하지 않는다
    await user.type(screen.getByLabelText('음식 검색'), '{Enter}');
    expect(externalCalls()).toHaveLength(0);

    await user.type(screen.getByLabelText('음식 검색'), '현미밥{Enter}');
    expect(await screen.findByRole('list', { name: '식약처 DB 검색 결과' })).toBeInTheDocument();
    expect(externalCalls()).toHaveLength(1);

    // 한글 조합 중 Enter: 조합이 끝난 뒤 마지막 글자까지 넣어 찾는다
    await user.click(screen.getByRole('button', { name: '+ 브랜드' }));
    const maker = screen.getByLabelText('브랜드');
    fireEvent.change(maker, { target: { value: '농시' } });
    fireEvent.keyDown(maker, { key: 'Enter', isComposing: true });
    expect(externalCalls()).toHaveLength(1);
    fireEvent.change(maker, { target: { value: '농심' } });
    fireEvent.compositionEnd(maker);
    await waitFor(() => expect(externalCalls()).toHaveLength(2));

    // 위쪽 음식 검색 칸의 Enter는 식단을 제출하지 않고 바로 찾는다
    await user.click(screen.getByRole('tab', { name: '전체' }));
    await user.clear(screen.getByLabelText('음식 검색'));
    await user.type(screen.getByLabelText('음식 검색'), '닭가슴{Enter}');
    expect(screen.queryByText('음식을 선택해 주세요.')).not.toBeInTheDocument();
    expect(state.calls.some((c) => c.method === 'POST' && c.path === '/meals')).toBe(false);
    await waitFor(() => expect(screen.queryByRole('radio', { name: /현미밥/ })).not.toBeInTheDocument());
    expect(screen.getByRole('radio', { name: /닭가슴살/ })).toBeInTheDocument();
  });

  it('shows the server message when the key is not configured', async () => {
    const { state } = createFakeServer();
    state.failures.set('GET /foods/external', {
      count: 1,
      status: 503,
      body: {
        code: 'MFDS_NOT_CONFIGURED',
        message: '식약처 DB 연동 키가 설정되지 않았어요. .env의 MFDS_SERVICE_KEY를 확인해 주세요.',
        fieldErrors: {},
      },
    });
    const user = userEvent.setup();
    await openMfds(user);

    await user.type(screen.getByLabelText('음식 검색'), '콜라');
    await user.click(screen.getByRole('button', { name: '검색' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('MFDS_SERVICE_KEY');
    // 자동 재시도하지 않는다
    expect(state.calls.filter((c) => c.path === '/foods/external')).toHaveLength(1);
  });

  it('suggests another scope when nothing is found', async () => {
    createFakeServer();
    const user = userEvent.setup();
    await openMfds(user);

    await user.type(screen.getByLabelText('음식 검색'), '없는음식{Enter}');

    expect(
      await screen.findByText("'없는음식' 검색 결과가 없어요. 띄어쓰기를 바꾸거나 더 짧은 이름으로 찾아보세요."),
    ).toBeInTheDocument();
  });

  it('widens a generic search to brand products by itself when nothing is found', async () => {
    const { state } = createFakeServer();
    state.external = [ext({ externalCode: 'P1', name: '신라면', makerName: '농심', dbClassName: '상용제품', kcal: 440 })];
    const user = userEvent.setup();
    await openMfds(user);
    await user.type(screen.getByLabelText('음식 검색'), '신라면{Enter}');

    const results = await screen.findByRole('list', { name: '식약처 DB 검색 결과' });
    expect(within(results).getByText('신라면')).toBeInTheDocument();
    expect(screen.getByTestId('widened')).toHaveTextContent('일반 음식에 없어 브랜드 상품까지 넓혀 찾았어요.');
    expect(screen.getByRole('radio', { name: '일반 음식' })).toBeChecked();
    expect(state.calls.filter((c) => c.path === '/foods/external').map((c) => c.params?.kind)).toEqual(['GENERIC', 'ALL']);
  });

  it('finds restaurant menus by brand and marks them as 외식', async () => {
    const { state } = createFakeServer();
    state.external = [
      ext({
        externalCode: 'D202-091000000-0056',
        name: '버거_빅맥 버거 (맥도날드)',
        makerName: '맥도날드',
        dbClassName: '상용제품',
        restaurant: true,
        kcal: 245,
      }),
    ];
    const user = userEvent.setup();
    await openMfds(user);

    // 검색어 없이 브랜드만 입력해도(Enter 없이) 찾는다
    await user.click(screen.getByRole('button', { name: '+ 브랜드' }));
    await user.type(screen.getByLabelText('브랜드'), '맥도날드');

    const results = await screen.findByRole('list', { name: '식약처 DB 검색 결과' }, { timeout: 3000 });
    expect(within(results).getByText('외식')).toBeInTheDocument();
    const call = state.calls.find((c) => c.path === '/foods/external');
    // 일반 식품에는 업체명이 없으므로 브랜드·외식 범위로 바꿔 찾는다
    expect(screen.getByRole('radio', { name: '브랜드·외식' })).toBeChecked();
    expect(call).toBeDefined();
  });

  it('looks up a barcode and imports the linked nutrition', async () => {
    const { state } = createFakeServer();
    state.barcodes['8801043014809'] = {
      barcode: '8801043014809',
      product: {
        barcode: '8801043014809',
        productName: '신라면건면사발',
        makerName: '(주)농심',
        category: '유탕면',
        reportNo: '2007014900270',
        reportNos: ['2007014900270'],
        source: 'C005',
      },
      match: 'REPORT_NO',
      items: [
        ext({
          externalCode: 'P108-001000300-0738',
          name: '신라면건면사발 ((주)농심)',
          dbGroupName: '가공식품',
          dbClassName: '상용제품',
          kcal: 330,
          servingGrams: 77,
        }),
      ],
    };
    const user = userEvent.setup();
    await openMfds(user);
    await user.click(screen.getByRole('button', { name: '바코드' }));
    const form = screen.getByRole('search', { name: '바코드로 찾기' });

    // 형식이 틀리면 서버를 부르지 않는다
    await user.type(within(form).getByLabelText('바코드 번호'), '12ab');
    await user.click(within(form).getByRole('button', { name: '조회' }));
    expect(within(form).getByText('바코드는 숫자 8~14자리로 입력해 주세요.')).toBeInTheDocument();
    expect(state.calls.some((c) => c.path.startsWith('/foods/barcode/'))).toBe(false);

    await user.clear(within(form).getByLabelText('바코드 번호'));
    await user.type(within(form).getByLabelText('바코드 번호'), '880-1043-014809');
    await user.click(within(form).getByRole('button', { name: '조회' }));

    expect(await screen.findByText('신라면건면사발')).toBeInTheDocument();
    expect(screen.getByText('품목제조보고번호로 연결된 영양정보예요.')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: '바코드 영양정보 후보' });
    await user.click(within(list).getByRole('button', { name: '신라면건면사발 ((주)농심) 가져와서 선택' }));

    await waitFor(() =>
      expect(state.calls.find((c) => c.method === 'POST' && c.path === '/foods/import')?.body).toEqual({
        externalCode: 'P108-001000300-0738',
      }),
    );
    expect(await screen.findByText("'신라면건면사발 ((주)농심)'을(를) 내 음식에 추가하고 선택했어요.")).toBeInTheDocument();
  });

  it('explains when a barcode is not registered', async () => {
    createFakeServer();
    const user = userEvent.setup();
    await openMfds(user);
    await user.click(screen.getByRole('button', { name: '바코드' }));
    const form = screen.getByRole('search', { name: '바코드로 찾기' });

    await user.type(within(form).getByLabelText('바코드 번호'), '0000000000000');
    await user.click(within(form).getByRole('button', { name: '조회' }));

    expect(await screen.findByText('이 바코드로 등록된 제품을 찾지 못했어요. 숫자를 다시 확인해 주세요.')).toBeInTheDocument();
  });
});

describe('가게 메뉴 대략값', () => {
  it('retries with the standard spelling and says so', async () => {
    const { state } = createFakeServer();
    state.external = [ext({ externalCode: 'D111-1', name: '돈가스', category: '튀김류', kcal: 280, servingGrams: 200 })];
    const user = userEvent.setup();
    await openMfds(user);
    await user.type(screen.getByLabelText('음식 검색'), '돈까스{Enter}');
    expect(await screen.findByTestId('searched-as')).toHaveTextContent("'돈까스' 결과가 없어 비슷한 '돈가스'(으)로 찾았어요.");
    expect(within(screen.getByRole('list', { name: '식약처 DB 검색 결과' })).getByText('돈가스')).toBeInTheDocument();
  });

  it('shows the median as the representative value and the rest on demand', async () => {
    const { state } = createFakeServer();
    state.external = [
      ext({ externalCode: 'K1', name: '김치찌개', category: '찌개 및 전골류', kcal: 19, servingGrams: 200 }),
      ext({ externalCode: 'K2', name: '김치찌개', category: '찌개 및 전골류', kcal: 61, servingGrams: 400 }),
      ext({ externalCode: 'K3', name: '김치찌개', category: '찌개 및 전골류', kcal: 35, servingGrams: 300 }),
    ];
    const user = userEvent.setup();
    await openMfds(user);
    await user.type(screen.getByLabelText('음식 검색'), '김치찌개{Enter}');
    const results = await screen.findByRole('list', { name: '식약처 DB 검색 결과' });

    // 대표값 = 100g 열량 가운데(35kcal) 하나만 먼저 보인다
    const reps = within(results).getAllByText('대표값');
    expect(reps).toHaveLength(1);
    expect(within(results).getByText(/같은 이름 3건 중 100g 열량이 가운데인 값/)).toBeInTheDocument();
    expect(reps[0]!.closest('li')).toHaveTextContent('35 kcal/100g');
    expect(reps[0]!.closest('li')).toBeVisible();
    const others = within(results).getByRole('list', { name: '김치찌개 다른 값', hidden: true });
    expect(others.closest('li')).not.toBeVisible();

    await user.click(within(results).getByRole('button', { name: '다른 값 2개 보기' }));
    expect(within(results).getByRole('list', { name: '김치찌개 다른 값' })).toBeVisible();
    expect(within(results).getByRole('list', { name: '김치찌개 다른 값' })).toHaveTextContent('19 kcal/100g');
    expect(within(results).getByRole('button', { name: '다른 값 접기' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('starts with a restaurant portion when the source serving is much smaller', async () => {
    const { state } = createFakeServer();
    state.external = [ext({ externalCode: 'J1', name: '제육볶음', category: '볶음류', kcal: 151, servingGrams: 100 })];
    const user = userEvent.setup();
    await openMfds(user);
    await user.type(screen.getByLabelText('음식 검색'), '제육볶음{Enter}');
    const results = await screen.findByRole('list', { name: '식약처 DB 검색 결과' });
    expect(within(results).getByText(/식당 1인분 ≈ 250g\(대략값\) · 약 378 kcal/)).toBeInTheDocument();

    await user.click(within(results).getByRole('button', { name: '제육볶음 가져와서 선택' }));
    const dialog = screen.getByRole('dialog', { name: '음식 추가' });
    await waitFor(() => expect(within(dialog).getByLabelText('섭취량 (g)')).toHaveValue(250));
    expect(within(dialog).getByTestId('add-preview')).toHaveTextContent('식당 1인분 대략값으로 넣었어요');
  });
});

describe('음식 추가 창 닫힘', () => {
  it('does not close on a stray click and clears the search with Esc instead of closing', async () => {
    createFakeServer();
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    await user.click(await screen.findByRole('button', { name: '음식 추가' }));
    const dialog = await screen.findByRole('dialog', { name: '음식 추가' });

    // 열려 있는 동안 뒤 페이지 스크롤 잠금
    expect(document.documentElement).toHaveAttribute('data-scroll-lock');

    // 창 자체(배경 포함)를 눌러도 닫히지 않는다
    await user.click(dialog);
    expect(screen.getByRole('dialog', { name: '음식 추가' })).toBeInTheDocument();

    // 검색어가 있을 때 Esc는 검색어만 지운다
    const search = within(dialog).getByLabelText('음식 검색');
    await user.type(search, '닭가슴');
    await user.keyboard('{Escape}');
    expect(search).toHaveValue('');
    expect(screen.getByRole('dialog', { name: '음식 추가' })).toBeInTheDocument();

    // 닫기는 × 버튼으로
    await user.click(within(dialog).getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.documentElement).not.toHaveAttribute('data-scroll-lock');
  });
});

describe('뒤로 가기', () => {
  it('closes the sheet on back (popstate) instead of leaving the page', async () => {
    createFakeServer();
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    await user.click(await screen.findByRole('button', { name: '음식 추가' }));
    await screen.findByRole('dialog', { name: '음식 추가' });

    // 열면 방문 기록이 하나 생긴다
    await waitFor(() => expect(window.history.state?.fitlogSheet).toBeTruthy());
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // 같은 화면에 머문다
    expect(screen.getByRole('heading', { name: '식단', level: 1 })).toBeInTheDocument();
  });
});

describe('느린 식약처 응답', () => {
  it('selects the imported food right away without waiting for the search to refresh', async () => {
    const { state } = createFakeServer();
    state.external = [ext({})];
    const user = userEvent.setup();
    await openMfds(user);
    await user.type(screen.getByLabelText('음식 검색'), '현미밥{Enter}');
    const results = await screen.findByRole('list', { name: '식약처 DB 검색 결과' });
    // 가져온 뒤 검색 결과를 다시 받는 요청이 오래 걸려도
    state.externalDelayMs = 4000;
    await user.click(within(results).getByRole('button', { name: '현미밥 가져와서 선택' }));
    // 음식은 바로 선택된다(기본 findBy 대기 1초 안)
    expect(await screen.findByText('현미밥', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText("'현미밥'을(를) 내 음식에 추가하고 선택했어요.")).toBeInTheDocument();
  });
});

describe('검색 버튼·Enter', () => {
  it('searches my foods right away with the 검색 button and with Enter', async () => {
    const { state } = createFakeServer();
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    await user.click(await screen.findByRole('button', { name: '음식 추가' }));
    const dialog = await screen.findByRole('dialog', { name: '음식 추가' });
    await user.click(within(dialog).getByRole('tab', { name: '전체' }));
    expect(await within(dialog).findByRole('radio', { name: /현미밥/ })).toBeInTheDocument();

    // 검색 버튼: 입력 대기 없이 바로 조회
    const search = within(dialog).getByLabelText('음식 검색');
    expect(within(dialog).getByRole('button', { name: '검색' })).toBeDisabled();
    await user.type(search, '닭가');
    await user.click(within(dialog).getByRole('button', { name: '검색' }));
    await waitFor(() => expect(state.calls.some((c) => c.path === '/foods' && c.body === undefined)).toBe(true));
    await waitFor(() => expect(within(dialog).queryByRole('radio', { name: /현미밥/ })).not.toBeInTheDocument());
    expect(within(dialog).getByRole('radio', { name: /닭가슴살/ })).toBeInTheDocument();

    // Enter도 같다
    await user.clear(search);
    await user.type(search, '현미{Enter}');
    expect(await within(dialog).findByRole('radio', { name: /현미밥/ })).toBeInTheDocument();
    expect(within(dialog).queryByRole('radio', { name: /닭가슴살/ })).not.toBeInTheDocument();
    // 식단은 추가되지 않는다
    expect(state.calls.some((c) => c.method === 'POST' && c.path === '/meals')).toBe(false);
  });

  it('uses the top search box for the 식약처 DB tab: searches right away, and with Enter or the 검색 button', async () => {
    const { state } = createFakeServer();
    state.external = [ext({})];
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    await user.click(await screen.findByRole('button', { name: '음식 추가' }));
    const dialog = await screen.findByRole('dialog', { name: '음식 추가' });
    const top = within(dialog).getByLabelText('음식 검색');
    await user.type(top, '현미밥');
    await user.click(within(dialog).getByRole('tab', { name: '식약처 DB' }));

    // 탭으로 옮기면 채워진 검색어로 검색 버튼 없이 바로 찾는다
    const form = within(dialog).getByRole('search', { name: '식약처 식품영양성분DB 검색' });
    expect(screen.getByLabelText('음식 검색')).toHaveValue('현미밥');
    // 탭 안에는 검색어 칸이 따로 없다(브랜드 칸도 열기 전엔 없음)
    expect(within(form).queryAllByRole('searchbox')).toHaveLength(0);
    expect(await within(dialog).findByRole('list', { name: '식약처 DB 검색 결과' }, { timeout: 3000 })).toBeInTheDocument();
    expect(state.calls.filter((c) => c.path === '/foods/external')).toHaveLength(1);

    // 위쪽 검색 버튼: 입력 대기 없이 바로(다른 검색어)
    state.external = [ext({}), ext({ externalCode: 'D2', name: '보리밥' })];
    await user.clear(top);
    await user.type(top, '보리밥');
    await user.click(within(dialog).getAllByRole('button', { name: '검색' })[0]!);
    await waitFor(() => expect(state.calls.filter((c) => c.path === '/foods/external')).toHaveLength(2));
    expect(screen.getByLabelText('음식 검색')).toHaveValue('보리밥');
    expect(await within(dialog).findByRole('button', { name: '보리밥 가져와서 선택' })).toBeInTheDocument();
  });

  it('moves to the 식약처 DB tab and searches by itself when my foods have no match', async () => {
    const { state } = createFakeServer();
    state.external = [ext({ externalCode: 'E1', name: '달걀프라이', kcal: 196 })];
    const user = userEvent.setup();
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    await user.click(await screen.findByRole('button', { name: '음식 추가' }));
    const dialog = await screen.findByRole('dialog', { name: '음식 추가' });
    await user.click(within(dialog).getByRole('tab', { name: '전체' }));

    // 검색 버튼·범위 선택 없이: 내 음식에 없으면 바로 식약처 DB 결과가 나온다
    await user.type(within(dialog).getByLabelText('음식 검색'), '달걀프라이{Enter}');
    expect(await within(dialog).findByRole('button', { name: '달걀프라이 가져와서 선택' })).toBeInTheDocument();
    expect(within(dialog).getByRole('tab', { name: '식약처 DB' })).toHaveAttribute('aria-selected', 'true');
    expect(within(dialog).getByTestId('auto-mfds')).toHaveTextContent("내 음식에 '달걀프라이'이(가) 없어 식약처 DB에서 바로 찾았어요.");
    expect(state.calls.filter((c) => c.path === '/foods/external')).toHaveLength(1);

    // 같은 검색어로 전체 탭에 돌아가면 다시 넘기지 않는다
    await user.click(within(dialog).getByRole('tab', { name: '전체' }));
    expect(await within(dialog).findByText(/내 음식에 없어요/)).toBeInTheDocument();
    expect(within(dialog).getByRole('tab', { name: '전체' })).toHaveAttribute('aria-selected', 'true');
  });
});
