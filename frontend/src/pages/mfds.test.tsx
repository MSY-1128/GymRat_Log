import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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

async function openMfds(user: ReturnType<typeof userEvent.setup>) {
  renderWithProviders(<App />, `/meals?date=${DAY}`);
  await user.click(await screen.findByText('식약처 식품영양성분DB에서 찾기'));
  return screen.getByRole('search', { name: '식약처 식품영양성분DB 검색' });
}

describe('식약처 DB 연동', () => {
  it('searches only on submit, imports by code only, then selects the food in servings', async () => {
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
    const form = await openMfds(user);

    await user.type(within(form).getByLabelText('식약처 DB 검색어'), '현미밥');
    // 입력만으로는 외부 API를 호출하지 않는다(트래픽 한도 보호)
    expect(state.calls.some((c) => c.path === '/foods/external')).toBe(false);
    await user.click(within(form).getByRole('button', { name: '검색' }));

    const results = await screen.findByRole('list', { name: '식약처 DB 검색 결과' });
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
        grams: 250,
      }),
    );
  });

  it('deletes an imported food from the MFDS results and lets it be picked again', async () => {
    const { state } = createFakeServer();
    state.external = [ext({})];
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const user = userEvent.setup();
    const form = await openMfds(user);
    await user.type(within(form).getByLabelText('식약처 DB 검색어'), '현미밥');
    await user.click(within(form).getByRole('button', { name: '검색' }));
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
    const form = await openMfds(user);
    const externalCalls = () => state.calls.filter((c) => c.path === '/foods/external');

    // 빈 칸에서 Enter는 아무것도 하지 않는다
    await user.type(within(form).getByLabelText('식약처 DB 검색어'), '{Enter}');
    expect(externalCalls()).toHaveLength(0);

    await user.type(within(form).getByLabelText('식약처 DB 검색어'), '현미밥{Enter}');
    expect(await screen.findByRole('list', { name: '식약처 DB 검색 결과' })).toBeInTheDocument();
    expect(externalCalls()).toHaveLength(1);

    // 한글 조합 중 Enter: 조합이 끝난 뒤 마지막 글자까지 넣어 찾는다
    const maker = within(form).getByLabelText('브랜드 (선택)');
    fireEvent.change(maker, { target: { value: '농시' } });
    fireEvent.keyDown(maker, { key: 'Enter', isComposing: true });
    expect(externalCalls()).toHaveLength(1);
    fireEvent.change(maker, { target: { value: '농심' } });
    fireEvent.compositionEnd(maker);
    await waitFor(() => expect(externalCalls()).toHaveLength(2));

    // 위쪽 음식 검색 칸의 Enter는 식단을 제출하지 않고 바로 찾는다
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
    const form = await openMfds(user);

    await user.type(within(form).getByLabelText('식약처 DB 검색어'), '콜라');
    await user.click(within(form).getByRole('button', { name: '검색' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('MFDS_SERVICE_KEY');
    // 자동 재시도하지 않는다
    expect(state.calls.filter((c) => c.path === '/foods/external')).toHaveLength(1);
  });

  it('suggests another scope when nothing is found', async () => {
    createFakeServer();
    const user = userEvent.setup();
    const form = await openMfds(user);

    await user.type(within(form).getByLabelText('식약처 DB 검색어'), '없는음식');
    await user.click(within(form).getByRole('button', { name: '검색' }));

    expect(await screen.findByText("'없는음식' 검색 결과가 없어요. 검색 범위를 바꿔 보세요.")).toBeInTheDocument();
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
    const form = await openMfds(user);

    // 검색어 없이 브랜드만 입력해도 검색할 수 있다
    await user.type(within(form).getByLabelText('브랜드 (선택)'), '맥도날드');
    await user.click(within(form).getByRole('button', { name: '검색' }));

    const results = await screen.findByRole('list', { name: '식약처 DB 검색 결과' });
    expect(within(results).getByText('외식')).toBeInTheDocument();
    const call = state.calls.find((c) => c.path === '/foods/external');
    // 일반 식품에는 업체명이 없으므로 브랜드·외식 범위로 바꿔 찾는다
    expect(within(form).getByLabelText('브랜드·외식 메뉴')).toBeChecked();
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
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    await user.click(await screen.findByText('식약처 식품영양성분DB에서 찾기'));
    await user.click(screen.getByRole('radio', { name: '바코드' }));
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
    renderWithProviders(<App />, `/meals?date=${DAY}`);
    await user.click(await screen.findByText('식약처 식품영양성분DB에서 찾기'));
    await user.click(screen.getByRole('radio', { name: '바코드' }));
    const form = screen.getByRole('search', { name: '바코드로 찾기' });

    await user.type(within(form).getByLabelText('바코드 번호'), '0000000000000');
    await user.click(within(form).getByRole('button', { name: '조회' }));

    expect(await screen.findByText('이 바코드로 등록된 제품을 찾지 못했어요. 숫자를 다시 확인해 주세요.')).toBeInTheDocument();
  });
});
