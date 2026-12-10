import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ApiError } from '../api/client';
import { useFoods, useRecentFoods, useSaveMeal, useSetPieceGrams, useToggleFavorite } from '../api/hooks';
import {
  MEAL_TYPES,
  mealTypeLabel,
  type Food,
  type FoodSort,
  type MealEntry,
  type MealInput,
  type MealType,
  type RecentSort,
} from '../api/types';
import { formatShortDate } from '../lib/date';
import { onEnter } from '../lib/enterKey';
import { formatAmount, formatGram, formatKcal } from '../lib/format';
import { keepAddingPref } from '../lib/prefs';
import { useDebounced } from '../lib/useDebounced';
import ui from '../styles/ui.module.css';
import { CustomFoodForm } from './CustomFoodForm';
import { ExternalFoodSearch } from './ExternalFoodSearch';
import { formatLimit } from './LimitNutrients';
import { Empty, ErrorState, Loading, errorMessage } from './QueryState';
import styles from './AddFoodDialog.module.css';

type Tab = 'recent' | 'favorites' | 'all' | 'mfds';
type Unit = 'g' | 'serving' | 'piece';

const TABS: { value: Tab; label: string }[] = [
  { value: 'recent', label: '최근' },
  { value: 'favorites', label: '즐겨찾기' },
  { value: 'all', label: '전체' },
  { value: 'mfds', label: '식약처 DB' },
];

/** 고른 음식. 수정 중인 기록은 이름만 알 수 있다. */
type Picked = Pick<Food, 'id' | 'name' | 'servingGrams'> & Partial<Food>;

interface Option {
  food: Food;
  /** 최근 탭: 지난번 양·날짜 */
  last?: { grams: number; on: string; times: number };
}

const MAX_QUERY = 50;
const PAGE_SIZE = 20;

/**
 * 음식 추가 다이얼로그(모바일은 하단 시트).
 * 검색 전에는 최근 음식이 먼저 보이고, 고르면 같은 창 아래에서 양·단위·끼니를 정해 추가한다.
 * 키보드: 검색어 입력 → Tab(첫 결과 선택 + 양 칸) → Enter(추가).
 */
export function AddFoodDialog(props: {
  open: boolean;
  date: string;
  mealType: MealType;
  editing: MealEntry | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  // 열려 있을 때만 그린다(닫으면 상태도 비운다)
  return props.open ? <ModalShell {...props} key={props.editing?.id ?? 'new'} /> : null;
}

/** 모달(showModal: 포커스 가두기·Esc·배경 비활성). 닫히면 연 버튼으로 포커스를 돌려준다. */
function ModalShell({
  date,
  mealType: initialMealType,
  editing,
  onClose,
  onSaved,
}: {
  date: string;
  mealType: MealType;
  editing: MealEntry | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 뒤로 가기(안드로이드 뒤로 버튼·브라우저 뒤로)로 창만 닫는다: 열 때 방문 기록을 하나 넣고, popstate가 오면 닫는다.
  // ×·저장으로 닫을 때는 넣은 기록을 되돌려 뒤로 가기가 한 번 더 필요하지 않게 한다.
  useEffect(() => {
    const id = Math.random().toString(36).slice(2);
    let pushed = false;
    let popped = false;
    const onPop = () => {
      popped = true;
      onCloseRef.current();
    };
    // 다음 틱에 넣는다(StrictMode의 마운트→정리→마운트에서 기록이 두 번 쌓이지 않게)
    const t = window.setTimeout(() => {
      // 라우터가 쓰는 state(idx 등)는 그대로 두고 표시만 더한다
      window.history.pushState({ ...(window.history.state ?? {}), fitlogSheet: id }, '');
      pushed = true;
      window.addEventListener('popstate', onPop);
    }, 0);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('popstate', onPop);
      if (pushed && !popped && window.history.state?.fitlogSheet === id) window.history.back();
    };
  }, []);

  useEffect(() => {
    const d = ref.current;
    const opener = document.activeElement as HTMLElement | null;
    // 열려 있는 동안 뒤 페이지 스크롤을 잠근다(창 안 스크롤이 바깥으로 넘어가지 않게)
    const root = document.documentElement;
    root.dataset.scrollLock = '';
    if (d && !d.open) {
      if (typeof d.showModal === 'function') d.showModal();
      else d.setAttribute('open', '');
      // showModal이 첫 버튼(닫기)으로 포커스를 옮기므로 검색 칸으로 다시 보낸다
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    return () => {
      if (d?.open && typeof d.close === 'function') d.close();
      delete root.dataset.scrollLock;
      // 열기 전 위치로 포커스 복귀(페이지가 그 자리로 튀지 않게)
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Esc: 브라우저 기본 닫기 대신 상태로 닫는다
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        // 한글 조합 중 누른 Esc는 조합 취소일 뿐이므로 창을 닫지 않는다(어느 입력칸이든)
        if (e.key === 'Escape' && e.nativeEvent.isComposing) e.preventDefault();
      }}
      // 바깥(배경) 클릭으로는 닫지 않는다. 입력칸에서 글자를 드래그하다 창 밖에서 손을 떼거나
      // 모바일 시트 가장자리를 눌러도 '창 클릭'으로 잡혀 작성 중인 내용이 사라졌다. 닫기는 × 버튼과 Esc만.
    >
      <DialogBody
        titleId={titleId}
        date={date}
        initialMealType={initialMealType}
        editing={editing}
        onClose={onClose}
        onSaved={onSaved}
      />
    </dialog>
  );
}

function DialogBody({
  titleId,
  date,
  initialMealType,
  editing,
  onClose,
  onSaved,
}: {
  titleId: string;
  date: string;
  initialMealType: MealType;
  editing: MealEntry | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const save = useSaveMeal();
  const favorite = useToggleFavorite();
  const [keepAdding, setKeepAdding] = keepAddingPref.use();
  const [text, setText] = useState('');
  const [instant, setInstant] = useState<string | null>(null);
  const debounced = useDebounced(text.trim(), 250);
  const q = instant === text.trim() ? instant : debounced;
  const [tab, setTab] = useState<Tab>('recent');
  const [recentSort, setRecentSort] = useState<RecentSort>('RECENT');
  const [nameSort, setNameSort] = useState<FoodSort>('NAME');
  const [page, setPage] = useState(0);
  // 수정: 인분·개로 넣은 기록은 그 단위·수량으로 다시 보여 준다(단위당 g은 기록 당시 값)
  const [food, setFood] = useState<Picked | null>(
    editing
      ? {
          id: editing.foodId,
          name: editing.foodNameSnapshot,
          servingGrams: editing.unit === 'SERVING' ? (editing.unitGrams ?? null) : null,
          pieceGrams: editing.unit === 'PIECE' ? (editing.unitGrams ?? null) : null,
        }
      : null,
  );
  const [mealType, setMealType] = useState<MealType>(editing?.mealType ?? initialMealType);
  const [amount, setAmount] = useState(
    editing ? String(editing.unit !== 'G' && editing.quantity != null ? editing.quantity : editing.grams) : '100',
  );
  const [unit, setUnit] = useState<Unit>(
    editing?.unit === 'PIECE' ? 'piece' : editing?.unit === 'SERVING' ? 'serving' : 'g',
  );
  /** 1개 무게(g) 입력칸. 음식을 고르면 그 음식의 값(내가 정한 값 → 기본값)으로 채운다 */
  const [pieceInput, setPieceInput] = useState(
    editing?.unit === 'PIECE' && editing.unitGrams != null ? String(editing.unitGrams) : '',
  );
  const setPiece = useSetPieceGrams();
  /** 양 칸으로 포커스: 고른 뒤 아래 영역이 펼쳐져 칸이 생긴 다음에 옮긴다 */
  const [focusAmountTick, setFocusAmountTick] = useState(0);
  const focusAmount = () => setFocusAmountTick((t) => t + 1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('');
  /** 식약처 DB 검색어: 입력을 멈추면(외부 API라 조금 더 기다림) 또는 Enter·검색 버튼이면 바로 */
  const mfdsDebounced = useDebounced(text.trim(), 600);
  const mfdsQ = instant === text.trim() ? instant : mfdsDebounced;
  /** 내 음식에서 못 찾아 식약처 DB 탭으로 자동으로 넘긴 검색어(같은 검색어로 되돌아와도 다시 넘기지 않음) */
  const [autoFrom, setAutoFrom] = useState<string | null>(null);
  /** 양을 식당 1인분 대략값으로 채웠는지 */
  const [portionNote, setPortionNote] = useState(false);
  const [custom, setCustom] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const searchId = useId();
  const sortId = useId();
  const unitId = useId();
  const groupName = useId();
  const mealName = useId();
  const tabsId = useId();

  const recent = useRecentFoods(recentSort, 20, tab === 'recent');
  const list = useFoods(q, page, {
    favorites: tab === 'favorites',
    sort: nameSort,
    size: PAGE_SIZE,
    enabled: tab === 'all' || tab === 'favorites',
  });

  useEffect(() => {
    if (focusAmountTick === 0) return;
    amountRef.current?.focus();
    amountRef.current?.select();
  }, [focusAmountTick]);

  // 내 음식(전체)에 결과가 없으면 검색 버튼 없이 바로 식약처 DB에서 찾는다
  useEffect(() => {
    if (tab !== 'all' || q === '' || autoFrom === q) return;
    if (list.isSuccess && !list.isPlaceholderData && !list.isFetching && list.data.totalElements === 0) {
      setAutoFrom(q);
      setInstant(q);
      setTab('mfds');
    }
  }, [tab, q, autoFrom, list.isSuccess, list.isPlaceholderData, list.isFetching, list.data]);

  // 최근 기록이 하나도 없으면 전체 탭으로 시작
  useEffect(() => {
    if (tab === 'recent' && recent.isSuccess && recent.data.length === 0 && q === '') setTab('all');
  }, [tab, recent.isSuccess, recent.data, q]);

  const options: Option[] = useMemo(() => {
    if (tab === 'recent') {
      const rows = recent.data ?? [];
      return rows
        .filter((r) => q === '' || r.food.name.includes(q))
        .map((r) => ({ food: r.food, last: { grams: r.lastGrams, on: r.lastEatenOn, times: r.timesEaten } }));
    }
    if (tab === 'mfds') return [];
    return (list.data?.items ?? []).map((f) => ({ food: f }));
  }, [tab, recent.data, list.data, q]);

  const servingGrams = food?.servingGrams ?? null;
  const pieceLabel = food?.pieceLabel ?? '개';
  const pieceNum = Number(pieceInput);
  const pieceGrams = pieceInput !== '' && Number.isFinite(pieceNum) && pieceNum > 0 ? pieceNum : null;
  const effectiveUnit: Unit =
    unit === 'serving' && servingGrams != null ? 'serving' : unit === 'piece' ? 'piece' : 'g';
  const per = effectiveUnit === 'serving' ? servingGrams : effectiveUnit === 'piece' ? pieceGrams : 1;
  const n = Number(amount);
  // 미리보기용(저장할 때 g 변환은 서버가 한다)
  const grams = per == null ? NaN : Math.round(n * per * 10) / 10;
  const amountText =
    effectiveUnit === 'piece'
      ? `${formatAmount(n)}${pieceLabel}(${formatAmount(grams)}g)`
      : effectiveUnit === 'serving'
        ? `${formatAmount(n)}인분(${formatAmount(grams)}g)`
        : `${formatAmount(grams)}g`;

  /** 고르면 양을 맞춘다: 최근 음식은 지난번 양, 1인분이 있으면 1인분, 1개 무게를 알면 1개, 아니면 100g */
  const choose = (f: Picked, last?: Option['last'], restaurantGrams?: number | null) => {
    setFood(f);
    setErrors((e) => ({ ...e, foodId: '' }));
    setPortionNote(restaurantGrams != null);
    setPieceInput(f.pieceGrams != null ? String(f.pieceGrams) : '');
    if (restaurantGrams != null) {
      // 원본 1인분이 식당 양보다 많이 작은 메뉴: 식당 1인분(대략값)으로 시작
      setUnit('g');
      setAmount(String(restaurantGrams));
    } else if (last) {
      setUnit('g');
      setAmount(String(last.grams));
    } else if (f.servingGrams != null) {
      setUnit('serving');
      setAmount('1');
    } else if (f.pieceGrams != null) {
      // 김밥·만두처럼 낱개로 먹는 음식
      setUnit('piece');
      setAmount('1');
    } else {
      setUnit('g');
      setAmount('100');
    }
  };

  const changeTab = (t: Tab) => {
    setTab(t);
    setPage(0);
  };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const errs: Record<string, string> = {};
    if (!food) errs.foodId = '음식을 선택해 주세요.';
    if (effectiveUnit === 'piece' && pieceGrams == null) errs.pieceGrams = '1개 무게를 g으로 입력해 주세요.';
    else if (effectiveUnit === 'piece' && pieceGrams != null && pieceGrams > 2000) errs.pieceGrams = '2000g 이하여야 합니다.';
    else if (amount === '' || !Number.isFinite(n) || !(grams > 0)) errs.grams = '0보다 커야 합니다.';
    else if (grams > 5000) errs.grams = '5000g 이하여야 합니다.';
    else if (effectiveUnit !== 'g' && n > 1000) errs.grams = '1000 이하여야 합니다.';
    setErrors(errs);
    setStatus('');
    if (Object.values(errs).some(Boolean) || !food) return;
    const input =
      effectiveUnit === 'g'
        ? { date, mealType, foodId: food.id, grams }
        : { date, mealType, foodId: food.id, unit: effectiveUnit === 'piece' ? ('PIECE' as const) : ('SERVING' as const), quantity: n };
    // 1개 무게를 고쳤으면 이 음식에 먼저 저장한다(서버가 그 값으로 g을 계산)
    const pieceChanged = effectiveUnit === 'piece' && pieceGrams != null && pieceGrams !== food.pieceGrams;
    const before = pieceChanged ? setPiece.mutateAsync({ id: food.id, grams: pieceGrams }) : Promise.resolve();
    before
      .then(() => {
        if (pieceChanged) setFood((cur) => (cur?.id === food.id ? { ...cur, pieceGrams, pieceCustom: true } : cur));
        saveMeal(input);
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.fieldErrors.grams) setErrors({ pieceGrams: err.fieldErrors.grams });
        else setErrors({ pieceGrams: errorMessage(err) });
      });
  };

  const saveMeal = (input: MealInput) => {
    if (!food) return;
    save.mutate(
      { id: editing?.id, input },
      {
        onSuccess: () => {
          const msg = editing ? '식단을 수정했어요.' : '식단을 추가했어요.';
          if (!editing && keepAdding) {
            // 계속 추가: 창을 닫지 않고 다음 음식을 고르게 한다
            setStatus(`'${food.name}' ${amountText}을 추가했어요. 다음 음식을 골라 주세요.`);
            setFood(null);
            setAmount('100');
            setUnit('g');
            setPieceInput('');
            searchRef.current?.focus();
            searchRef.current?.select();
          } else {
            onSaved(msg);
            onClose();
          }
        },
        onError: (err) => {
          if (err instanceof ApiError) setErrors(err.fieldErrors);
        },
      },
    );
  };

  /** 검색 중 Tab: 첫 결과를 고르고 양 칸으로 */
  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    // Esc: 검색어가 있으면 검색어만 지운다(창은 닫지 않음). 한글 조합 중 Esc도 창을 닫지 않는다
    if (e.key === 'Escape' && (e.nativeEvent.isComposing || text !== '')) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.nativeEvent.isComposing) {
        setText('');
        setInstant(null);
        setPage(0);
      }
      return;
    }
    const first = options[0];
    if (e.key === 'Tab' && !e.shiftKey && text.trim() !== '' && first && tab !== 'mfds') {
      e.preventDefault();
      choose(first.food, first.last);
      focusAmount();
      return;
    }
    onEnter(runSearch)(e);
  };

  /**
   * 검색 버튼·Enter: 지금 칸에 있는 검색어로 바로 찾는다(입력 대기 없이).
   * 식약처 DB 탭이면 그 검색어로 식약처 DB를 찾는다.
   */
  const runSearch = () => {
    const value = searchRef.current?.value.trim() ?? '';
    setInstant(value);
    if (tab === 'mfds') return;
    setPage(0);
    if (tab === 'recent' && value !== '' && !(recent.data ?? []).some((x) => x.food.name.includes(value))) {
      changeTab('all');
    }
  };

  const loading = tab === 'recent' ? recent.isPending : tab === 'mfds' ? false : list.isPending;
  const error = tab === 'recent' ? recent.error : list.error;
  const totalPages =
    (tab === 'all' || tab === 'favorites') && list.data ? Math.max(1, Math.ceil(list.data.totalElements / list.data.size)) : 1;

  const preview = food && 'kcal' in food && food.kcal != null && grams > 0 ? food : null;
  const r = grams / 100;

  return (
    <div className={styles.body}>
      <div className={styles.searchBar}>
        <div className={styles.titleRow}>
          <h2 id={titleId} className={styles.title}>
            {editing ? '식단 수정' : '음식 추가'}
          </h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>
        <div className={ui.field}>
          <label htmlFor={searchId}>음식 검색</label>
          <div className={styles.searchRow}>
          <input
            ref={searchRef}
            id={searchId}
            data-autofocus
            type="search"
            className={ui.input}
            placeholder={tab === 'mfds' ? '식약처 DB에서 찾을 음식 (입력하면 바로 찾아요)' : '예: 현미밥 · Tab으로 첫 결과 고르기'}
            value={text}
            maxLength={MAX_QUERY}
            enterKeyHint="search"
            onChange={(e) => {
              setText(e.target.value);
              setPage(0);
              // 검색을 시작하면 전체에서 찾는다(최근 탭에서 결과가 없을 때)
              if (tab === 'recent' && e.target.value.trim() !== '' && (recent.data ?? []).every((x) => !x.food.name.includes(e.target.value.trim()))) {
                setTab('all');
              }
            }}
            onKeyDown={onSearchKey}
            aria-invalid={errors.foodId ? true : undefined}
          />
          <button type="button" className={ui.secondary} onClick={runSearch} disabled={text.trim() === ''}>
            검색
          </button>
          </div>
        </div>
        <div className={styles.tabRow}>
          <div className={ui.segments} role="tablist" aria-label="음식 목록" id={tabsId}>
            {TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                role="tab"
                className={ui.segment}
                aria-selected={tab === t.value}
                tabIndex={tab === t.value ? 0 : -1}
                onClick={() => changeTab(t.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                  e.preventDefault();
                  const i = TABS.findIndex((x) => x.value === tab);
                  const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
                  if (!next) return;
                  changeTab(next.value);
                  (e.currentTarget.parentElement?.querySelector(`[data-tab="${next.value}"]`) as HTMLElement | null)?.focus();
                }}
                data-tab={t.value}
              >
                {t.label}
              </button>
            ))}
          </div>
          {tab !== 'mfds' && (
            <div className={styles.sort}>
              <label htmlFor={sortId}>정렬</label>
              <select
                id={sortId}
                className={`${ui.input} ${styles.sortSelect}`}
                value={tab === 'recent' ? recentSort : nameSort}
                onChange={(e) =>
                  tab === 'recent' ? setRecentSort(e.target.value as RecentSort) : setNameSort(e.target.value as FoodSort)
                }
              >
                {tab === 'recent' ? (
                  <>
                    <option value="RECENT">최근 먹은 순</option>
                    <option value="FREQUENT">자주 먹은 순</option>
                  </>
                ) : (
                  <>
                    <option value="NAME">가나다순</option>
                    <option value="NAME_DESC">가나다 역순</option>
                  </>
                )}
              </select>
            </div>
          )}
        </div>
      </div>

      <div className={styles.results} role="tabpanel" aria-label={TABS.find((t) => t.value === tab)?.label}>
        {tab === 'mfds' ? (
          <ExternalFoodSearch
            // 검색어는 위쪽 검색칸 하나만 쓴다(입력을 멈추거나 Enter·검색 버튼이면 바로 찾음)
            q={mfdsQ}
            autoFrom={autoFrom}
            onImported={(f, restaurantGrams) => {
              choose(f, undefined, restaurantGrams);
              focusAmount();
            }}
            onRemoved={(id) => setFood((cur) => (cur?.id === id ? null : cur))}
          />
        ) : loading ? (
          <Loading label="음식을 찾는 중…" />
        ) : error ? (
          <ErrorState error={error} onRetry={() => (tab === 'recent' ? recent.refetch() : list.refetch())} />
        ) : options.length === 0 ? (
          <Empty>
            {tab === 'favorites'
              ? q
                ? `즐겨찾기에서 '${q}'을(를) 찾지 못했어요.`
                : '즐겨찾기한 음식이 없어요. 목록의 ☆를 눌러 추가해 보세요.'
              : tab === 'recent'
                ? '최근에 기록한 음식이 없어요.'
                : q
                  ? `'${q}'이(가) 내 음식에 없어요. 식약처 DB 탭에서 찾거나 직접 등록할 수 있어요.`
                  : '등록된 음식이 없어요.'}
          </Empty>
        ) : (
          <fieldset className={styles.options}>
            <legend className="visually-hidden">음식 선택 (100g 기준)</legend>
            {options.map(({ food: f, last }) => (
              <div key={f.id} className={styles.option} data-selected={food?.id === f.id || undefined}>
                <label className={styles.optionLabel}>
                  <input
                    type="radio"
                    name={groupName}
                    value={f.id}
                    checked={food?.id === f.id}
                    onChange={() => choose(f, last)}
                  />
                  <span className={styles.optionName}>
                    {f.name}
                    {f.source === 'DEMO' && <span className={ui.badge}>DEMO</span>}
                    {f.source === 'MFDS' && <span className={`${ui.badge} ${ui.badgeMfds}`}>식약처</span>}
                  </span>
                  <span className={`${styles.optionMeta} num`}>
                    {f.volumeBased ? '100mL≈g' : '100g'} {formatKcal(f.kcal)} kcal
                    {f.servingGrams != null && ` · 1인분 ${formatAmount(f.servingGrams)}g`}
                    {last && ` · 지난번 ${formatAmount(last.grams)}g (${formatShortDate(last.on)}, ${last.times}회)`}
                  </span>
                </label>
                <button
                  type="button"
                  className={styles.star}
                  aria-pressed={!!f.favorite}
                  aria-label={`${f.name} 즐겨찾기`}
                  onClick={() => favorite.mutate({ food: f, on: !f.favorite })}
                  disabled={favorite.isPending}
                >
                  {f.favorite ? '★' : '☆'}
                </button>
              </div>
            ))}
            {totalPages > 1 && (
              <div className={styles.pager}>
                <button
                  type="button"
                  className={`${ui.secondary} ${ui.small}`}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                >
                  이전
                </button>
                <span className={ui.muted} aria-live="polite">
                  {page + 1} / {totalPages}
                </span>
                <button
                  type="button"
                  className={`${ui.secondary} ${ui.small}`}
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page + 1 >= totalPages}
                >
                  다음
                </button>
              </div>
            )}
          </fieldset>
        )}

        <div className={styles.custom}>
          {custom ? (
            <>
              <h3 className={styles.customTitle}>음식 직접 등록</h3>
              <CustomFoodForm
                onCreated={(f) => {
                  choose(f);
                  setCustom(false);
                  focusAmount();
                }}
              />
            </>
          ) : (
            <button type="button" className={ui.linkButton} onClick={() => setCustom(true)}>
              찾는 음식이 없나요? 직접 등록하기
            </button>
          )}
        </div>
      </div>

      <form
        className={styles.addPanel}
        onSubmit={submit}
        noValidate
        aria-label={editing ? '식단 수정' : '식단 추가'}
        data-collapsed={food ? undefined : ''}
      >
        <p className={styles.selected}>
          {food ? (
            <>
              선택됨: <strong>{food.name}</strong>
            </>
          ) : (
            <>
              음식을 골라 주세요. <span className={styles.pendingMeal}>{mealTypeLabel(mealType)}에 추가돼요</span>
            </>
          )}
        </p>
        {errors.foodId && <p className={ui.fieldError}>{errors.foodId}</p>}
        {/* 고르기 전에는 아래 영역을 한 줄로 접어 결과 목록이 넓게 보이게 한다(모바일 시트) */}
        {food && (
        <>
        <fieldset className={styles.mealTypes}>
          <legend className="visually-hidden">식사 구분</legend>
          <div className={`${ui.segments} ${styles.mealSegments}`}>
            {MEAL_TYPES.map((m) => (
              <label key={m.value} className={ui.segment}>
                <input
                  type="radio"
                  name={mealName}
                  value={m.value}
                  checked={mealType === m.value}
                  onChange={() => setMealType(m.value)}
                />
                {m.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className={styles.amountRow}>
          <div className={ui.field}>
            <label htmlFor={unitId + '-amount'}>
              {effectiveUnit === 'serving' ? '섭취량 (인분)' : effectiveUnit === 'piece' ? `섭취량 (${pieceLabel})` : '섭취량 (g)'}
            </label>
            <input
              ref={amountRef}
              id={unitId + '-amount'}
              className={ui.input}
              type="number"
              inputMode="decimal"
              min={0.1}
              max={effectiveUnit === 'g' ? 5000 : 1000}
              step="0.1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-invalid={errors.grams ? true : undefined}
              aria-describedby={errors.grams ? unitId + '-err' : undefined}
              required
            />
            {errors.grams && (
              <p id={unitId + '-err'} className={ui.fieldError}>
                {errors.grams}
              </p>
            )}
          </div>
          <div className={ui.field}>
            <label htmlFor={unitId}>단위</label>
            <select
              id={unitId}
              className={ui.input}
              value={effectiveUnit}
              onChange={(e) => setUnit(e.target.value as Unit)}
            >
              <option value="g">g</option>
              {servingGrams != null && <option value="serving">인분 ({formatAmount(servingGrams)}g)</option>}
              <option value="piece">
                {pieceLabel}
                {food?.pieceGrams != null ? ` (${formatAmount(food.pieceGrams)}g)` : ' (무게 입력)'}
              </option>
            </select>
          </div>
        </div>
        {effectiveUnit === 'piece' && (
          <div className={ui.field}>
            <label htmlFor={unitId + '-piece'}>1{pieceLabel} 무게 (g)</label>
            <input
              id={unitId + '-piece'}
              className={ui.input}
              type="number"
              inputMode="decimal"
              min={0.1}
              max={2000}
              step="0.1"
              value={pieceInput}
              onChange={(e) => setPieceInput(e.target.value)}
              aria-invalid={errors.pieceGrams ? true : undefined}
              aria-describedby={unitId + '-piece-hint'}
            />
            <p id={unitId + '-piece-hint'} className={ui.hint}>
              {food?.pieceCustom ? '내가 정한 무게예요.' : '대략값이에요.'} 고치면 이 음식의 1{pieceLabel} 무게로 저장돼요.
            </p>
            {errors.pieceGrams && <p className={ui.fieldError}>{errors.pieceGrams}</p>}
            {errors.unit && <p className={ui.fieldError}>{errors.unit}</p>}
          </div>
        )}
        <p className={`${styles.preview} num`} aria-live="polite" data-testid="add-preview">
          {effectiveUnit !== 'g' && grams > 0 && `= ${formatAmount(grams)}g · `}
          {preview ? (
            <>
              <strong>{formatKcal(preview.kcal! * r)} kcal</strong>
              <span className={styles.chips}>
                <span className={styles.c}>탄 {formatGram(preview.carbsG! * r)}</span>
                <span className={styles.p}>단 {formatGram(preview.proteinG! * r)}</span>
                <span className={styles.f}>지 {formatGram(preview.fatG! * r)}</span>
              </span>
              {preview.sugarsG != null && ` 당 ${formatLimit(preview.sugarsG * r, 'g')}`}
              {preview.sodiumMg != null && ` · 나트륨 ${formatLimit(preview.sodiumMg * r, 'mg')}`}
              {preview.volumeBased && ' · 1mL ≈ 1g으로 계산해요.'}
              {portionNote && ' · 식당 1인분 대략값으로 넣었어요(가게마다 달라요).'}
            </>
          ) : food ? (
            '기존 기록은 저장 당시의 영양값을 유지해요. 음식을 바꾸면 새 값이 적용돼요.'
          ) : null}
        </p>
        {save.isError && !(save.error instanceof ApiError && Object.keys(save.error.fieldErrors).length) && (
          <p className={ui.formError} role="alert">
            {errorMessage(save.error)}
          </p>
        )}
        <div className={styles.actions}>
          {!editing && (
            <label className={styles.keep}>
              <input type="checkbox" checked={keepAdding} onChange={(e) => setKeepAdding(e.target.checked)} />
              계속 추가
            </label>
          )}
          <button type="submit" className={ui.button} disabled={save.isPending}>
            {save.isPending ? '저장 중…' : editing ? '수정 저장' : '식단 추가'}
          </button>
        </div>
        </>
        )}
        <p className={ui.status} role="status">
          {status}
        </p>
      </form>
    </div>
  );
}
