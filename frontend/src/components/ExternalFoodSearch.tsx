import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError } from '../api/client';
import { useBarcodeLookup, useDeleteFood, useExternalFoods, useImportFood } from '../api/hooks';
import type { BarcodeLookup, ExternalFood, Food, MfdsKind } from '../api/types';
import { submitOnEnter } from '../lib/enterKey';
import { formatAmount, formatGram, formatKcal } from '../lib/format';
import { groupByName, restaurantPortion, type MenuGroup } from '../lib/mfdsMenu';
import ui from '../styles/ui.module.css';
import { Empty, ErrorState, errorMessage, Loading } from './QueryState';
import styles from './ExternalFoodSearch.module.css';

interface Props {
  /** restaurantGrams: 원본 1인분이 식당 양보다 많이 작을 때 제안하는 식당 1인분(대략값, g) */
  onImported: (food: Food, restaurantGrams: number | null) => void;
  /** 가져온 음식을 지웠을 때(선택돼 있었다면 풀기 위해) */
  onRemoved?: (foodId: number) => void;
  /**
   * 바깥 검색칸(음식 추가 창 위쪽)에서 넘겨받은 검색어. text는 처음 칸에 채워 두고,
   * nonce가 바뀔 때마다(바깥에서 Enter·검색 버튼) 그 검색어로 바로 찾는다.
   */
  query?: { text: string; nonce: number };
}

type Mode = 'name' | 'barcode';

const KINDS: { value: MfdsKind; label: string }[] = [
  { value: 'GENERIC', label: '일반 식품·음식' },
  { value: 'BRAND', label: '브랜드·외식 메뉴' },
  { value: 'ALL', label: '전체' },
];

const NUTRIENT_LABEL = { carbsG: '탄수화물', proteinG: '단백질', fatG: '지방' } as const;
const MAX_QUERY = 50;
const MAX_MAKER = 30;
const BARCODE = /^\d{8,14}$/;

const MATCH_NOTE: Record<BarcodeLookup['match'], string> = {
  REPORT_NO: '품목제조보고번호로 연결된 영양정보예요.',
  NAME: '제품명으로 찾은 후보예요. 같은 제품인지 확인하고 골라 주세요.',
  NO_NUTRITION: '제품은 찾았지만 식약처 영양성분DB에 없어요. 이름 검색이나 직접 입력을 이용해 주세요.',
  NOT_FOUND: '이 바코드로 등록된 제품을 찾지 못했어요. 숫자를 다시 확인해 주세요.',
};

/** 식약처 식품영양성분DB(이름·브랜드) 또는 바코드(식품안전나라)로 찾아 내 음식으로 가져와 바로 선택. */
export function ExternalFoodSearch({ onImported, onRemoved, query }: Props) {
  const [mode, setMode] = useState<Mode>('name');
  // 바깥에서 검색하면 이름 검색으로
  const nonce = query?.nonce ?? 0;
  useEffect(() => {
    if (nonce > 0) setMode('name');
  }, [nonce]);
  const [status, setStatus] = useState('');
  const [importError, setImportError] = useState('');
  const importFood = useImportFood();
  const deleteFood = useDeleteFood();
  const id = useId();

  /** 가져온 음식을 내 음식에서 지운다. 결과는 다시 '가져와서 선택'으로 돌아가 언제든 다시 고를 수 있다. */
  const remove = (item: ExternalFood) => {
    const foodId = item.importedFoodId;
    if (foodId == null) return;
    if (!window.confirm(`'${item.name}'을(를) 내 음식에서 삭제할까요?\n지난 식단 기록은 그대로 남고, 다시 가져와서 선택할 수 있어요.`)) {
      return;
    }
    setStatus('');
    setImportError('');
    deleteFood.mutate(foodId, {
      onSuccess: () => {
        setStatus(`'${item.name}'을(를) 내 음식에서 삭제했어요.`);
        onRemoved?.(foodId);
      },
      onError: (err) => setImportError(errorMessage(err)),
    });
  };

  const pick = (item: ExternalFood, refetch: () => unknown) => {
    setStatus('');
    setImportError('');
    importFood.mutate(item.externalCode, {
      onSuccess: (food) => {
        setStatus(`'${food.name}'을(를) 내 음식에 추가하고 선택했어요.`);
        onImported(food, restaurantPortion(item));
      },
      onError: (err) => {
        setImportError(errorMessage(err));
        // 서버 보관 기간이 지난 검색 결과는 다시 조회한다
        if (err instanceof ApiError && err.code === 'MFDS_SEARCH_EXPIRED') void refetch();
      },
    });
  };

  const busy = importFood.isPending || deleteFood.isPending;

  const reset = () => {
    setStatus('');
    setImportError('');
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.modes} role="radiogroup" aria-label="찾는 방법">
        {(
          [
            ['name', '이름·브랜드'],
            ['barcode', '바코드'],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className={styles.mode}>
            <input
              type="radio"
              name={id + '-mode'}
              value={value}
              checked={mode === value}
              onChange={() => {
                setMode(value);
                reset();
              }}
            />
            {label}
          </label>
        ))}
      </div>

      {mode === 'name' ? (
        <NameSearch onPick={pick} onRemove={remove} onSubmit={reset} busy={busy} query={query} />
      ) : (
        <BarcodeSearch onPick={pick} onRemove={remove} onSubmit={reset} busy={busy} />
      )}

      {importError && (
        <p className={ui.formError} role="alert">
          {importError}
        </p>
      )}
      <p className={ui.status} role="status">
        {status}
      </p>
      <p className={styles.source}>
        출처: 식품의약품안전처 식품영양성분DB(공공데이터포털)
        {mode === 'barcode' && ' · 바코드 제품정보는 식품안전나라'}. 값은 참고용 추정치예요.
      </p>
    </div>
  );
}

interface SearchProps {
  onPick: (item: ExternalFood, refetch: () => unknown) => void;
  onRemove: (item: ExternalFood) => void;
  onSubmit: () => void;
  busy: boolean;
  query?: Props['query'];
}

function NameSearch({ onPick, onRemove, onSubmit, busy, query }: SearchProps) {
  const [text, setText] = useState(query?.text ?? '');
  const [maker, setMaker] = useState('');
  const [kind, setKind] = useState<MfdsKind>('GENERIC');
  const [search, setSearch] = useState({ q: '', maker: '', kind: 'GENERIC' as MfdsKind, page: 0 });
  const result = useExternalFoods(search.q, search.page, search.kind, search.maker);
  const id = useId();
  const active = search.q !== '' || search.maker !== '';

  // 바깥 검색칸에서 Enter·검색 버튼: 그 검색어로 바로 찾는다(브랜드·범위는 지금 고른 값 그대로)
  const outerNonce = query?.nonce ?? 0;
  const outerText = query?.text ?? '';
  useEffect(() => {
    if (outerNonce === 0) return;
    const q = outerText.trim();
    if (q === '') return;
    setText(q);
    onSubmit();
    const m = maker.trim();
    const k = m && kind === 'GENERIC' ? 'BRAND' : kind;
    setKind(k);
    setSearch({ q, maker: m, kind: k, page: 0 });
    // 검색어·범위가 바뀔 때가 아니라 바깥에서 검색할 때(nonce)만 실행한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outerNonce]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    // Enter로도 제출되므로 빈 검색은 무시한다(검색 버튼은 이때 비활성)
    if (text.trim() === '' && maker.trim() === '') return;
    onSubmit();
    const m = maker.trim();
    // 일반 식품(품목대표)에는 업체명이 없으므로 브랜드를 넣으면 브랜드·외식 범위로 찾는다
    const k = m && kind === 'GENERIC' ? 'BRAND' : kind;
    setKind(k);
    setSearch({ q: text.trim(), maker: m, kind: k, page: 0 });
  };

  const data = result.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.totalElements / data.size)) : 1;
  const label = [search.q && `'${search.q}'`, search.maker && `브랜드 '${search.maker}'`].filter(Boolean).join(' · ');

  return (
    <>
      <form className={ui.form} onSubmit={submit} role="search" aria-label="식약처 식품영양성분DB 검색">
        <div className={styles.searchRow}>
          <div className={ui.field}>
            <label htmlFor={id}>식약처 DB 검색어</label>
            <input
              id={id}
              type="search"
              className={ui.input}
              placeholder="예: 현미밥, 불고기버거"
              value={text}
              maxLength={MAX_QUERY}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={submitOnEnter}
              enterKeyHint="search"
            />
          </div>
          <div className={ui.field}>
            <label htmlFor={id + '-maker'}>브랜드 (선택)</label>
            <input
              id={id + '-maker'}
              type="search"
              className={ui.input}
              placeholder="예: 맥도날드, 농심"
              value={maker}
              maxLength={MAX_MAKER}
              onChange={(e) => setMaker(e.target.value)}
              onKeyDown={submitOnEnter}
              enterKeyHint="search"
            />
          </div>
          <button type="submit" className={ui.secondary} disabled={text.trim() === '' && maker.trim() === ''}>
            검색
          </button>
        </div>
        <fieldset className={ui.fieldset}>
          <legend>검색 범위</legend>
          <div className={ui.choices}>
            {KINDS.map((k) => (
              <label key={k.value} className={ui.choice}>
                <input
                  type="radio"
                  name={id + '-kind'}
                  value={k.value}
                  checked={kind === k.value}
                  onChange={() => {
                    setKind(k.value);
                    if (active) setSearch({ ...search, kind: k.value, page: 0 });
                  }}
                />
                {k.label}
              </label>
            ))}
          </div>
        </fieldset>
      </form>

      {/* 새 검색(첫 페이지)은 이전 결과를 남기지 않고 불러오는 중으로 보여 준다. 이전 결과에 새 검색어 안내가 붙지 않게 */}
      {!active ? null : result.isPending || (result.isPlaceholderData && search.page === 0) ? (
        <Loading label="식약처 DB에서 찾는 중…" />
      ) : result.isError ? (
        <ErrorState error={result.error} onRetry={() => result.refetch()} />
      ) : result.data.items.length === 0 ? (
        <Empty>
          {`${label} 검색 결과가 없어요.`}
          {search.kind !== 'ALL' && ' 검색 범위를 바꿔 보세요.'}
        </Empty>
      ) : (
        <>
          {result.data.searchedAs && !result.isPlaceholderData && (
            <p className={styles.matchNote} data-testid="searched-as">
              {`'${search.q}' 결과가 없어 '${result.data.searchedAs}'(으)로 찾았어요.`}
            </p>
          )}
          <p className={ui.hint} aria-live="polite">
            {`전체 ${result.data.totalElements.toLocaleString('ko-KR')}건`}
            {search.q && ' · 이름이 가까운 순으로 정렬(페이지 안에서)'}
            {result.data.excluded > 0 && ` · 영양 정보가 부족한 ${result.data.excluded}건 제외`}
          </p>
          <div className={result.isPlaceholderData ? styles.stale : undefined} aria-busy={result.isFetching || undefined}>
          <ResultList
            label="식약처 DB 검색 결과"
            items={result.data.items}
            busy={busy}
            onRemove={onRemove}
            onPick={(f) => onPick(f, () => result.refetch())}
          />
          </div>
          {totalPages > 1 && (
            <div className={styles.pager}>
              <button
                type="button"
                className={`${ui.secondary} ${ui.small}`}
                onClick={() => setSearch((s) => ({ ...s, page: Math.max(0, s.page - 1) }))}
                disabled={search.page === 0 || result.isFetching}
              >
                이전
              </button>
              <span className={ui.muted}>
                {search.page + 1} / {totalPages.toLocaleString('ko-KR')}
              </span>
              <button
                type="button"
                className={`${ui.secondary} ${ui.small}`}
                // 바꿔 찾은 표기가 있으면 다음 페이지도 그 표기로
                onClick={() => setSearch((s) => ({ ...s, q: result.data.searchedAs ?? s.q, page: s.page + 1 }))}
                disabled={search.page + 1 >= totalPages || result.isFetching}
              >
                다음
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function BarcodeSearch({ onPick, onRemove, onSubmit, busy }: SearchProps) {
  const [text, setText] = useState('');
  const [code, setCode] = useState('');
  const [invalid, setInvalid] = useState(false);
  const result = useBarcodeLookup(code);
  const id = useId();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() === '') return;
    onSubmit();
    const digits = text.replace(/[\s-]/g, '');
    if (!BARCODE.test(digits)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setCode(digits);
  };

  return (
    <>
      <form className={ui.form} onSubmit={submit} role="search" aria-label="바코드로 찾기">
        <div className={styles.searchRow}>
          <div className={ui.field}>
            <label htmlFor={id}>바코드 번호</label>
            <input
              id={id}
              className={ui.input}
              inputMode="numeric"
              autoComplete="off"
              placeholder="포장지 바코드 아래 숫자 13자리"
              value={text}
              maxLength={20}
              aria-invalid={invalid || undefined}
              aria-describedby={invalid ? id + '-err' : undefined}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={submitOnEnter}
              enterKeyHint="search"
            />
          </div>
          <button type="submit" className={ui.secondary} disabled={text.trim() === ''}>
            조회
          </button>
        </div>
        {invalid && (
          <p id={id + '-err'} className={ui.formError}>
            바코드는 숫자 8~14자리로 입력해 주세요.
          </p>
        )}
      </form>

      {code === '' || invalid ? null : result.isPending ? (
        <Loading label="바코드 제품을 찾는 중…" />
      ) : result.isError ? (
        <ErrorState error={result.error} onRetry={() => result.refetch()} />
      ) : (
        <>
          {result.data.product && (
            <div className={styles.product} aria-label="바코드 제품">
              <div className={styles.name}>{result.data.product.productName ?? '이름 없음'}</div>
              <div className={styles.meta}>
                {[result.data.product.makerName, result.data.product.category, result.data.barcode]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
          )}
          <p className={result.data.match === 'REPORT_NO' ? ui.hint : styles.matchNote} aria-live="polite">
            {MATCH_NOTE[result.data.match]}
          </p>
          {result.data.items.length > 0 && (
            <ResultList
              label="바코드 영양정보 후보"
              items={result.data.items}
              busy={busy}
              onRemove={onRemove}
              onPick={(f) => onPick(f, () => result.refetch())}
            />
          )}
        </>
      )}
    </>
  );
}

function ResultList({
  label,
  items,
  busy,
  onPick,
  onRemove,
}: {
  label: string;
  items: ExternalFood[];
  busy: boolean;
  onPick: (f: ExternalFood) => void;
  onRemove: (f: ExternalFood) => void;
}) {
  // 같은 이름은 묶어서 대표값(100g 열량 중간값)을 먼저 보여 준다
  const groups = groupByName(items);
  return (
    <ul className={styles.results} aria-label={label}>
      {groups.map((g) => (
        <MenuGroupItem key={g.rep.externalCode} group={g} busy={busy} onPick={onPick} onRemove={onRemove} />
      ))}
    </ul>
  );
}

function MenuGroupItem({
  group,
  busy,
  onPick,
  onRemove,
}: {
  group: MenuGroup;
  busy: boolean;
  onPick: (f: ExternalFood) => void;
  onRemove: (f: ExternalFood) => void;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const count = group.others.length + 1;
  return (
    <>
      <FoodRow
        f={group.rep}
        busy={busy}
        onPick={onPick}
        onRemove={onRemove}
        representative={count > 1 ? count : 0}
        extra={
          count > 1 && (
            <button
              type="button"
              className={styles.more}
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? '다른 값 접기' : `다른 값 ${count - 1}개 보기`}
            </button>
          )
        }
      />
      {count > 1 && (
        <li id={listId} className={styles.variants} hidden={!open}>
          <ul aria-label={`${group.name} 다른 값`} className={styles.results}>
            {group.others.map((f) => (
              <FoodRow key={f.externalCode} f={f} busy={busy} onPick={onPick} onRemove={onRemove} representative={0} />
            ))}
          </ul>
        </li>
      )}
    </>
  );
}

function FoodRow({
  f,
  busy,
  onPick,
  onRemove,
  representative,
  extra,
}: {
  f: ExternalFood;
  busy: boolean;
  onPick: (f: ExternalFood) => void;
  onRemove: (f: ExternalFood) => void;
  /** 대표값이면 같은 이름 건수, 아니면 0 */
  representative: number;
  extra?: ReactNode;
}) {
  const portion = restaurantPortion(f);
  return (
    <li className={styles.item}>
      <div className={styles.main}>
        <div className={styles.name}>
          {f.name}
          {representative > 0 && <span className={`${ui.badge} ${ui.badgeAccent}`}>대표값</span>}
          {f.restaurant ? (
            <span className={`${ui.badge} ${styles.dine}`}>외식</span>
          ) : (
            f.dbClassName && <span className={ui.badge}>{f.dbClassName}</span>
          )}
        </div>
        <div className={styles.meta}>
          {f.category && `${f.category} · `}
          100g당 {formatKcal(f.kcal)} kcal · 탄 {formatGram(f.carbsG)} · 단 {formatGram(f.proteinG)} · 지{' '}
          {formatGram(f.fatG)}g
          {f.servingGrams != null && ` · 1인분 ${formatAmount(f.servingGrams)}g`}
        </div>
        {representative > 0 && (
          <div className={styles.note}>같은 이름 {representative}건 중 100g 열량이 가운데인 값이에요.</div>
        )}
        {portion != null && (
          <div className={styles.portion}>
            식당 1인분 ≈ {formatAmount(portion)}g(대략값) · 약 {formatKcal((f.kcal * portion) / 100)} kcal
          </div>
        )}
        {f.volumeBased && <div className={styles.note}>원본은 {f.basisLabel} 기준 · 1mL ≈ 1g으로 계산해요</div>}
        {f.missingNutrients.length > 0 && (
          <div className={styles.note}>
            {f.missingNutrients.map((n) => NUTRIENT_LABEL[n]).join('·')} 정보 없음(0으로 계산)
          </div>
        )}
        {extra}
      </div>
      <div className={styles.actions}>
        <button
          type="button"
          className={`${ui.secondary} ${ui.small}`}
          onClick={() => onPick(f)}
          disabled={busy}
          aria-label={`${f.name} ${f.importedFoodId != null ? '선택' : '가져와서 선택'}`}
        >
          {f.importedFoodId != null ? '선택' : '가져와서 선택'}
        </button>
        {f.importedFoodId != null && (
          <button
            type="button"
            className={`${ui.secondary} ${ui.small} ${ui.dangerText}`}
            onClick={() => onRemove(f)}
            disabled={busy}
            aria-label={`${f.name} 내 음식에서 삭제`}
          >
            삭제
          </button>
        )}
      </div>
    </li>
  );
}
