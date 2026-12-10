import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError } from '../api/client';
import { useBarcodeLookup, useDeleteFood, useExternalFoods, useImportFood } from '../api/hooks';
import type { BarcodeLookup, ExternalFood, Food, MfdsKind } from '../api/types';
import { submitOnEnter } from '../lib/enterKey';
import { formatAmount, formatGram, formatKcal } from '../lib/format';
import { groupByName, restaurantPortion, type MenuGroup } from '../lib/mfdsMenu';
import { useDebounced } from '../lib/useDebounced';
import ui from '../styles/ui.module.css';
import { Empty, ErrorState, errorMessage, Loading } from './QueryState';
import styles from './ExternalFoodSearch.module.css';

interface Props {
  /** restaurantGrams: 원본 1인분이 식당 양보다 많이 작을 때 제안하는 식당 1인분(대략값, g) */
  onImported: (food: Food, restaurantGrams: number | null) => void;
  /** 가져온 음식을 지웠을 때(선택돼 있었다면 풀기 위해) */
  onRemoved?: (foodId: number) => void;
  /**
   * 찾을 검색어. 음식 추가 창 위쪽 '음식 검색' 칸 하나만 쓰고, 입력을 멈추거나 Enter·검색 버튼을 누르면
   * 창이 이 값을 바꿔 바로 찾는다(검색 버튼을 따로 누르지 않아도 됨).
   */
  q: string;
  /** 내 음식에서 못 찾아 자동으로 넘어왔으면 그 검색어(안내 문구용) */
  autoFrom?: string | null;
}

type Mode = 'name' | 'barcode';

const KINDS: { value: MfdsKind; label: string }[] = [
  { value: 'GENERIC', label: '일반 음식' },
  { value: 'BRAND', label: '브랜드·외식' },
  { value: 'ALL', label: '전체' },
];

const NUTRIENT_LABEL = { carbsG: '탄수화물', proteinG: '단백질', fatG: '지방' } as const;
const MAX_MAKER = 30;
const BARCODE = /^\d{8,14}$/;

const MATCH_NOTE: Record<BarcodeLookup['match'], string> = {
  REPORT_NO: '품목제조보고번호로 연결된 영양정보예요.',
  NAME: '제품명으로 찾은 후보예요. 같은 제품인지 확인하고 골라 주세요.',
  NO_NUTRITION: '제품은 찾았지만 식약처 영양성분DB에 없어요. 이름 검색이나 직접 입력을 이용해 주세요.',
  NOT_FOUND: '이 바코드로 등록된 제품을 찾지 못했어요. 숫자를 다시 확인해 주세요.',
};

/** 식약처 식품영양성분DB(이름·브랜드) 또는 바코드(식품안전나라)로 찾아 내 음식으로 가져와 바로 선택. */
export function ExternalFoodSearch({ onImported, onRemoved, q, autoFrom = null }: Props) {
  const [mode, setMode] = useState<Mode>('name');
  // 위쪽 칸에서 새로 찾으면 이름 검색으로
  useEffect(() => {
    if (q !== '') setMode('name');
  }, [q]);
  const [status, setStatus] = useState('');
  const [importError, setImportError] = useState('');
  const importFood = useImportFood();
  const deleteFood = useDeleteFood();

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
  const switchMode = (m: Mode) => {
    setMode(m);
    reset();
  };

  return (
    <div className={styles.wrap}>
      {mode === 'name' ? (
        <NameSearch
          q={q}
          autoFrom={autoFrom}
          onPick={pick}
          onRemove={remove}
          onSubmit={reset}
          busy={busy}
          onBarcode={() => switchMode('barcode')}
        />
      ) : (
        <>
          <button type="button" className={styles.toolLink} onClick={() => switchMode('name')}>
            ← 이름으로 찾기
          </button>
          <BarcodeSearch onPick={pick} onRemove={remove} onSubmit={reset} busy={busy} />
        </>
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
}

function NameSearch({
  q,
  autoFrom,
  onPick,
  onRemove,
  onSubmit,
  busy,
  onBarcode,
}: SearchProps & { q: string; autoFrom: string | null; onBarcode: () => void }) {
  const [kind, setKind] = useState<MfdsKind>('GENERIC');
  const [brandOpen, setBrandOpen] = useState(false);
  const [makerText, setMakerText] = useState('');
  /** Enter로 바로 적용한 브랜드(입력을 멈추면 잠시 뒤 자동 적용) */
  const [makerNow, setMakerNow] = useState<string | null>(null);
  const makerDebounced = useDebounced(makerText.trim(), 600);
  const maker = brandOpen ? (makerNow === makerText.trim() ? makerNow : makerDebounced) : '';
  // 일반 음식(품목대표)에는 업체명이 없으므로 브랜드를 넣으면 브랜드·외식 범위로 찾는다
  const chosenKind: MfdsKind = maker && kind === 'GENERIC' ? 'BRAND' : kind;
  const searchKey = `${q}|${maker}|${chosenKind}`;
  // 일반 음식에서 하나도 없으면 브랜드 상품까지(전체) 넓혀 자동으로 다시 찾는다
  const [widenedFor, setWidenedFor] = useState('');
  const widened = widenedFor === searchKey;
  const searchKind: MfdsKind = widened ? 'ALL' : chosenKind;
  // 검색어·브랜드·범위가 바뀌면 첫 페이지부터
  const [pageOf, setPageOf] = useState({ key: '', page: 0 });
  const page = pageOf.key === searchKey ? pageOf.page : 0;
  const setPage = (p: number) => setPageOf({ key: searchKey, page: p });

  // 첫 페이지를 비슷한 검색어로 찾았으면 다음 페이지도 그 검색어로(서버는 첫 페이지에서만 바꿔 찾는다)
  const [altOf, setAltOf] = useState<{ key: string; as: string | null }>({ key: '', as: null });
  const queryQ = page > 0 && altOf.key === searchKey && altOf.as ? altOf.as : q;
  const result = useExternalFoods(queryQ, page, searchKind, maker);
  const id = useId();
  const active = q !== '' || maker !== '';

  useEffect(() => {
    if (active) onSubmit();
    // 새로 찾을 때마다 이전 상태 문구를 지운다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchKey]);

  const settled = result.isSuccess && !result.isPlaceholderData;
  useEffect(() => {
    if (page === 0 && settled) setAltOf({ key: searchKey, as: result.data.searchedAs ?? null });
  }, [page, settled, result.data, searchKey]);
  useEffect(() => {
    if (!widened && chosenKind === 'GENERIC' && page === 0 && settled && result.data.totalElements === 0 && q !== '') {
      setWidenedFor(searchKey);
    }
  }, [widened, chosenKind, page, settled, result.data, q, searchKey]);

  const applyMaker = (e: FormEvent) => {
    e.preventDefault();
    setMakerNow(makerText.trim());
  };

  const data = result.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.totalElements / data.size)) : 1;
  const label = [q && `'${q}'`, maker && `브랜드 '${maker}'`].filter(Boolean).join(' · ');
  const scopeLabel = KINDS.find((k) => k.value === searchKind)?.label ?? '';

  return (
    <>
      <div className={styles.toolbar} role="search" aria-label="식약처 식품영양성분DB 검색">
        <div className={styles.scopes} role="radiogroup" aria-label="검색 범위">
          {KINDS.map((k) => (
            <label key={k.value} className={styles.scope}>
              <input
                type="radio"
                name={id + '-kind'}
                value={k.value}
                checked={chosenKind === k.value}
                onChange={() => setKind(k.value)}
              />
              {k.label}
            </label>
          ))}
        </div>
        <div className={styles.tools}>
          <button
            type="button"
            className={styles.toolLink}
            aria-expanded={brandOpen}
            aria-controls={id + '-brand'}
            onClick={() => setBrandOpen((v) => !v)}
          >
            {brandOpen ? '브랜드 닫기' : '+ 브랜드'}
          </button>
          <button type="button" className={styles.toolLink} onClick={onBarcode}>
            바코드
          </button>
        </div>
      </div>
      {brandOpen && (
        <form id={id + '-brand'} className={styles.brandRow} onSubmit={applyMaker}>
          <label htmlFor={id + '-maker'}>브랜드</label>
          <input
            id={id + '-maker'}
            type="search"
            className={ui.input}
            placeholder="예: 맥도날드, 농심 (입력하면 바로 찾아요)"
            value={makerText}
            maxLength={MAX_MAKER}
            onChange={(e) => setMakerText(e.target.value)}
            onKeyDown={submitOnEnter}
            enterKeyHint="search"
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
          />
        </form>
      )}

      {/* 새 검색(첫 페이지)은 이전 결과를 남기지 않고 불러오는 중으로 보여 준다 */}
      {!active ? (
        <Empty>위쪽 칸에 음식 이름을 입력하면 식약처 DB에서 바로 찾아요. 브랜드만으로도 찾을 수 있어요.</Empty>
      ) : result.isPending || (result.isPlaceholderData && page === 0) ? (
        <Loading label="식약처 DB에서 찾는 중…" />
      ) : result.isError ? (
        <ErrorState error={result.error} onRetry={() => result.refetch()} />
      ) : result.data.items.length === 0 ? (
        <Empty>
          {`${label} 검색 결과가 없어요.`}
          {searchKind !== 'ALL' && ' 검색 범위를 바꿔 보세요.'}
          {searchKind === 'ALL' && ' 띄어쓰기를 바꾸거나 더 짧은 이름으로 찾아보세요.'}
        </Empty>
      ) : (
        <>
          {(autoFrom || widened || (result.data.searchedAs && !result.isPlaceholderData)) && (
            <div className={styles.notes}>
              {autoFrom && autoFrom === q && (
                <p className={styles.autoNote} data-testid="auto-mfds">
                  {`내 음식에 '${autoFrom}'이(가) 없어 식약처 DB에서 바로 찾았어요.`}
                </p>
              )}
              {widened && (
                <p className={styles.matchNote} data-testid="widened">
                  일반 음식에 없어 브랜드 상품까지 넓혀 찾았어요.
                </p>
              )}
              {result.data.searchedAs && !result.isPlaceholderData && (
                <p className={styles.matchNote} data-testid="searched-as">
                  {`'${q}' 결과가 없어 비슷한 '${result.data.searchedAs}'(으)로 찾았어요.`}
                </p>
              )}
            </div>
          )}
          <p className={styles.summary} aria-live="polite">
            <strong>{`${result.data.totalElements.toLocaleString('ko-KR')}건`}</strong>
            {` · ${scopeLabel}`}
            {q && ' · 이름이 가까운 순'}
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
                onClick={() => setPage(Math.max(0, page - 1))}
                disabled={page === 0 || result.isFetching}
              >
                이전
              </button>
              <span className={ui.muted}>
                {page + 1} / {totalPages.toLocaleString('ko-KR')}
              </span>
              <button
                type="button"
                className={`${ui.secondary} ${ui.small}`}
                onClick={() => setPage(page + 1)}
                disabled={page + 1 >= totalPages || result.isFetching}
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
            f.dbClassName && <span className={ui.badge}>{f.dbClassName === '품목대표' ? '일반' : f.dbClassName === '상용제품' ? '브랜드' : f.dbClassName}</span>
          )}
        </div>
        {/* 열량을 크게, 탄단지는 영양소 색 점과 함께 */}
        <div className={`${styles.facts} num`}>
          <span className={styles.kcal}>
            <strong>{formatKcal(f.kcal)}</strong> kcal<span className={styles.per}>/100g</span>
          </span>
          <span className={styles.macro}>
            <i className={styles.dotCarbs} aria-hidden="true" />탄 {formatGram(f.carbsG)}g
          </span>
          <span className={styles.macro}>
            <i className={styles.dotProtein} aria-hidden="true" />단 {formatGram(f.proteinG)}g
          </span>
          <span className={styles.macro}>
            <i className={styles.dotFat} aria-hidden="true" />지 {formatGram(f.fatG)}g
          </span>
        </div>
        {(f.category || f.servingGrams != null) && (
          <div className={styles.meta}>
            {[f.category, f.servingGrams != null && `1인분 ${formatAmount(f.servingGrams)}g`].filter(Boolean).join(' · ')}
          </div>
        )}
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
          선택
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
