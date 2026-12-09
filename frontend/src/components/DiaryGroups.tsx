import { Fragment, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useCopyMeals, useDeleteMeal, useMeals, useSaveMeal } from '../api/hooks';
import { MEAL_TYPES, mealTypeLabel, type MealEntry, type MealInput, type MealType, type WorkoutEntry } from '../api/types';
import { addDays, formatShortDate } from '../lib/date';
import { formatAmount, formatGram, formatKcal } from '../lib/format';
import { DIARY_COLUMNS, type DiaryColumn } from '../lib/prefs';
import { workoutDetail } from '../lib/workout';
import ui from '../styles/ui.module.css';
import { formatLimit } from './LimitNutrients';
import { errorMessage } from './QueryState';
import type { ToastMessage } from './Toast';
import styles from './DiaryGroups.module.css';

/* ---------- 복사한 기록(붙여넣기용). 이 탭에서만 유지 ---------- */
let clipboard: MealEntry[] = [];
const clipListeners = new Set<() => void>();
function setClipboard(next: MealEntry[]) {
  clipboard = next;
  clipListeners.forEach((l) => l());
}
function useClipboard() {
  return useSyncExternalStore(
    (l) => {
      clipListeners.add(l);
      return () => clipListeners.delete(l);
    },
    () => clipboard,
  );
}
/** 테스트용 */
export function resetDiaryClipboard() {
  setClipboard([]);
}

type Notify = (text: string, action?: ToastMessage['action']) => void;

/** 기록의 양 입력: 인분·개로 넣은 기록은 그 단위·수량 그대로(서버가 g으로 바꾼다), 아니면 g */
const amountOf = (m: MealEntry): Pick<MealInput, 'grams' | 'unit' | 'quantity'> =>
  m.unit && m.unit !== 'G' && m.quantity != null ? { unit: m.unit, quantity: m.quantity } : { grams: m.grams };

/** "6알 (138g)" · "150g" */
const amountLabel = (m: MealEntry): string =>
  m.unit && m.unit !== 'G' && m.quantity != null
    ? `${formatAmount(m.quantity)}${m.unitLabel ?? (m.unit === 'SERVING' ? '인분' : '개')} (${formatAmount(m.grams)}g)`
    : `${formatAmount(m.grams)}g`;

interface Props {
  date: string;
  meals: MealEntry[];
  /** 끼니별 '+ 추가' */
  onAdd: (type: MealType) => void;
  /** 음식·양을 다이얼로그에서 바꾸기 */
  onEdit: (entry: MealEntry) => void;
  column: DiaryColumn;
  onColumnChange: (c: DiaryColumn) => void;
  notify: Notify;
  /** 오늘 화면: 운동 그룹을 같은 다이어리에 붙인다 */
  workouts?: WorkoutEntry[];
  workoutsHref?: string;
}

const columnValue = (m: MealEntry, c: DiaryColumn): string => {
  switch (c) {
    case 'protein':
      return `단 ${formatGram(m.proteinG)}g`;
    case 'carbs':
      return `탄 ${formatGram(m.carbsG)}g`;
    case 'fat':
      return `지 ${formatGram(m.fatG)}g`;
    case 'sodium':
      return m.sodiumMg == null ? '나트륨 —' : `나트륨 ${formatLimit(m.sodiumMg, 'mg')}`;
    default:
      return `${formatKcal(m.calculatedKcal)} kcal`;
  }
};

/**
 * 끼니별 다이어리(아침·점심·저녁·간식). 오늘·식단 화면이 함께 쓴다.
 * 행: 양 인라인 수정, 메뉴(수정·끼니 변경·삭제), 여러 개 골라 복사·다른 날로 복사·삭제.
 */
export function DiaryGroups({ date, meals, onAdd, onEdit, column, onColumnChange, notify, workouts, workoutsHref }: Props) {
  const yesterday = addDays(date, -1);
  const prev = useMeals(yesterday);
  const copy = useCopyMeals();
  const del = useDeleteMeal();
  const save = useSaveMeal();
  const clip = useClipboard();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const columnId = useId();

  // 날짜가 바뀌면 선택을 푼다
  useEffect(() => setSelected(new Set()), [date]);
  // 지워진 기록은 선택에서 뺀다
  useEffect(() => {
    setSelected((s) => {
      const alive = new Set([...s].filter((id) => meals.some((m) => m.id === id)));
      return alive.size === s.size ? s : alive;
    });
  }, [meals]);

  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const chosen = meals.filter((m) => selected.has(m.id));

  const copyTo = (entries: MealEntry[], toDate: string, mealType: MealType | null, done: string) =>
    copy.mutate(
      { ids: entries.map((m) => m.id), date: toDate, mealType },
      {
        onSuccess: () => notify(done),
        onError: (e) => notify(errorMessage(e)),
      },
    );

  /** 지운 기록을 같은 음식·양·끼니로 다시 만든다(되돌리기). */
  const restore = (entries: MealEntry[]) => {
    Promise.all(
      entries.map((m) =>
        save.mutateAsync({ input: { date: m.date, mealType: m.mealType, foodId: m.foodId, ...amountOf(m) } }),
      ),
    )
      .then(() => notify(`기록 ${entries.length}개를 되돌렸어요.`))
      .catch((e) => notify(errorMessage(e)));
  };

  /** 확인 창 없이 지우고, 토스트의 '되돌리기'로 되살린다. */
  const remove = (entries: MealEntry[]) => {
    Promise.all(entries.map((m) => del.mutateAsync(m.id)))
      .then(() => {
        setSelected(new Set());
        notify(entries.length === 1 ? '식단 기록을 삭제했어요.' : `식단 기록 ${entries.length}개를 삭제했어요.`, {
          label: '되돌리기',
          onClick: () => restore(entries),
        });
      })
      .catch((e) => notify(errorMessage(e)));
  };

  const move = (m: MealEntry, to: MealType) =>
    save.mutate(
      { id: m.id, input: { date: m.date, mealType: to, foodId: m.foodId, ...amountOf(m) } },
      {
        onSuccess: () => notify(`'${m.foodNameSnapshot}'을(를) ${mealTypeLabel(to)}(으)로 옮겼어요.`),
        onError: (e) => notify(errorMessage(e)),
      },
    );

  return (
    <div className={styles.diary}>
      <div className={styles.toolbar}>
        <label htmlFor={columnId} className={styles.columnLabel}>
          표시할 값
        </label>
        <select
          id={columnId}
          className={`${ui.input} ${styles.columnSelect}`}
          value={column}
          onChange={(e) => onColumnChange(e.target.value as DiaryColumn)}
        >
          {DIARY_COLUMNS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {MEAL_TYPES.map(({ value, label }) => {
        const items = meals.filter((m) => m.mealType === value);
        const kcal = items.reduce((sum, m) => sum + m.calculatedKcal, 0);
        const fromYesterday = (prev.data ?? []).filter((m) => m.mealType === value);
        return (
          <section key={value} className={styles.group} data-testid={`meal-group-${value}`} data-meal={value} aria-label={label}>
            <div className={styles.groupHead}>
              <h3 className={styles.groupTitle}>{label}</h3>
              <span className={`${styles.groupKcal} num`}>{items.length ? `${formatKcal(kcal)} kcal` : '기록 없음'}</span>
              <div className={styles.groupActions}>
                {clip.length > 0 && (
                  <button
                    type="button"
                    className={`${ui.secondary} ${ui.small}`}
                    onClick={() =>
                      copyTo(clip, date, value, `${label}에 기록 ${clip.length}개를 붙여넣었어요.`)
                    }
                    disabled={copy.isPending}
                    aria-label={`${label}에 붙여넣기`}
                  >
                    붙여넣기
                  </button>
                )}
                {fromYesterday.length > 0 && (
                  <button
                    type="button"
                    className={`${ui.secondary} ${ui.small}`}
                    onClick={() =>
                      copyTo(fromYesterday, date, value, `어제 ${label} ${fromYesterday.length}개를 복사했어요.`)
                    }
                    disabled={copy.isPending}
                    title={`${formatShortDate(yesterday)} ${label}: ${fromYesterday.map((m) => m.foodNameSnapshot).join(', ')}`}
                  >
                    어제 {label} 복사
                  </button>
                )}
                {/* 빈 끼니는 아래 점선 버튼 하나만 둔다 */}
                {items.length > 0 && (
                  <button
                    type="button"
                    className={`${ui.secondary} ${ui.small}`}
                    onClick={() => onAdd(value)}
                    aria-label={`${label} 식단 추가하기`}
                  >
                    + 추가
                  </button>
                )}
              </div>
            </div>
            {items.length === 0 ? (
              <button
                type="button"
                className={styles.empty}
                onClick={() => onAdd(value)}
                aria-label={`${label} 식단 추가하기`}
              >
                + {label} 기록하기
              </button>
            ) : (
              <ul className={styles.list}>
                {items.map((m) => (
                  <DiaryRow
                    key={m.id}
                    entry={m}
                    column={column}
                    selected={selected.has(m.id)}
                    onToggle={() => toggle(m.id)}
                    onEdit={() => onEdit(m)}
                    onMove={(to) => move(m, to)}
                    onDelete={() => remove([m])}
                    notify={notify}
                    busy={del.isPending}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {workouts && (
        <section className={styles.group} aria-label="운동" data-testid="diary-workouts" data-meal="WORKOUT">
          <div className={styles.groupHead}>
            <h3 className={styles.groupTitle}>운동</h3>
            <span className={`${styles.groupKcal} num`}>
              {workouts.length
                ? `소모 추정 ${formatKcal(workouts.reduce((s, w) => s + w.calculatedKcal, 0))} kcal`
                : '기록 없음'}
            </span>
            {workouts.length > 0 && (
              <div className={styles.groupActions}>
                <Link to={workoutsHref ?? '/workouts'} className={`${ui.secondary} ${ui.small}`} aria-label="운동 추가하기" viewTransition>
                  + 추가
                </Link>
              </div>
            )}
          </div>
          {workouts.length === 0 ? (
            <Link to={workoutsHref ?? '/workouts'} className={styles.empty} viewTransition>
              + 운동 기록하기
            </Link>
          ) : (
            <ul className={styles.list}>
              {workouts.map((w) => (
                <li key={w.id} className={styles.item}>
                  <span className={styles.check} aria-hidden="true" />
                  <div className={styles.main}>
                    <div className={styles.name}>{w.nameSnapshot}</div>
                    <div className={styles.meta}>{workoutDetail(w)}</div>
                  </div>
                  <span className={`${styles.value} num`}>{formatKcal(w.calculatedKcal)} kcal</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {chosen.length > 0 && (
        <SelectionBar
          count={chosen.length}
          date={date}
          busy={copy.isPending || del.isPending}
          onCopy={() => {
            setClipboard(chosen);
            notify(`기록 ${chosen.length}개를 복사했어요. 끼니의 '붙여넣기'로 넣을 수 있어요.`);
          }}
          onCopyToDate={(d) =>
            copyTo(chosen, d, null, `기록 ${chosen.length}개를 ${formatShortDate(d)}로 복사했어요.`)
          }
          onDelete={() => remove(chosen)}
          onClear={() => setSelected(new Set())}
        />
      )}
    </div>
  );
}

function DiaryRow({
  entry: m,
  column,
  selected,
  onToggle,
  onEdit,
  onMove,
  onDelete,
  notify,
  busy,
}: {
  entry: MealEntry;
  column: DiaryColumn;
  selected: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onMove: (to: MealType) => void;
  onDelete: () => void;
  notify: Notify;
  busy: boolean;
}) {
  const save = useSaveMeal();
  const [editing, setEditing] = useState(false);
  const [grams, setGrams] = useState(String(m.grams));
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const amountButton = useRef<HTMLButtonElement>(null);
  const inputId = useId();

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const close = () => {
    setEditing(false);
    setError('');
    setGrams(String(m.grams));
    // 포커스를 분량 버튼으로 돌려준다
    setTimeout(() => amountButton.current?.focus(), 0);
  };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const n = Math.round(Number(grams) * 10) / 10;
    if (!(n > 0) || n > 5000) {
      setError('0보다 크고 5000 이하로 입력해 주세요.');
      return;
    }
    if (n === m.grams) {
      close();
      return;
    }
    save.mutate(
      { id: m.id, input: { date: m.date, mealType: m.mealType, foodId: m.foodId, grams: n } },
      {
        onSuccess: () => {
          notify(`'${m.foodNameSnapshot}' 양을 ${formatAmount(n)}g으로 바꿨어요.`);
          setEditing(false);
          setError('');
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  return (
    <li className={styles.item} data-selected={selected || undefined}>
      <input
        type="checkbox"
        className={styles.check}
        checked={selected}
        onChange={onToggle}
        aria-label={`${m.foodNameSnapshot} 선택`}
      />
      <div className={styles.main}>
        <div className={styles.name}>{m.foodNameSnapshot}</div>
        <div className={styles.meta}>
          {editing ? (
            <form className={styles.inlineForm} onSubmit={submit} aria-label={`${m.foodNameSnapshot} 양 수정`}>
              <label htmlFor={inputId} className="visually-hidden">
                {m.foodNameSnapshot} 섭취량 (g)
              </label>
              <input
                ref={inputRef}
                id={inputId}
                className={styles.inlineInput}
                type="number"
                inputMode="decimal"
                min={0.1}
                max={5000}
                step="0.1"
                value={grams}
                onChange={(e) => setGrams(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    close();
                  }
                }}
                aria-invalid={error ? true : undefined}
              />
              g
              <button type="submit" className={`${ui.secondary} ${ui.small}`} disabled={save.isPending}>
                저장
              </button>
              <button type="button" className={`${ui.secondary} ${ui.small}`} onClick={close}>
                취소
              </button>
            </form>
          ) : (
            <button
              ref={amountButton}
              type="button"
              className={styles.amount}
              onClick={() => setEditing(true)}
              aria-label={`${m.foodNameSnapshot} 양 ${amountLabel(m)} 수정`}
            >
              {amountLabel(m)}
            </button>
          )}
          <span className={styles.chips} aria-label="탄수화물·단백질·지방">
            <span className={styles.c}>탄 {formatGram(m.carbsG)}</span>
            <span className={styles.p}>단 {formatGram(m.proteinG)}</span>
            <span className={styles.f}>지 {formatGram(m.fatG)}</span>
            {m.sugarsG != null && column !== 'sodium' && <span className={styles.x}>당 {formatLimit(m.sugarsG, 'g')}</span>}
            {m.sodiumMg != null && column !== 'sodium' && (
              <span className={styles.x}>나트륨 {formatLimit(m.sodiumMg, 'mg')}</span>
            )}
          </span>
        </div>
        {error && <p className={ui.fieldError}>{error}</p>}
      </div>
      <span className={`${styles.value} num`}>{columnValue(m, column)}</span>
      <RowMenu entry={m} onEdit={onEdit} onMove={onMove} onDelete={onDelete} busy={busy} />
    </li>
  );
}

/** 행 메뉴: 수정 · 끼니 변경 · 삭제. Esc·바깥 클릭으로 닫힌다. */
function RowMenu({
  entry: m,
  onEdit,
  onMove,
  onDelete,
  busy,
}: {
  entry: MealEntry;
  onEdit: () => void;
  onMove: (to: MealType) => void;
  onDelete: () => void;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    // 첫 항목으로 포커스
    ref.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const choose = (fn: () => void) => () => {
    setOpen(false);
    buttonRef.current?.focus();
    fn();
  };

  const item = (label: string, fn: () => void, extra?: ReactNode, danger = false) => (
    <button
      type="button"
      role="menuitem"
      className={`${styles.menuItem} ${danger ? styles.menuDanger : ''}`}
      onClick={choose(fn)}
      disabled={busy && danger}
    >
      {label}
      {extra}
    </button>
  );

  return (
    <div
      ref={ref}
      className={styles.menuHost}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
          buttonRef.current?.focus();
        }
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && open) {
          e.preventDefault();
          const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
          const i = items.indexOf(document.activeElement as HTMLButtonElement);
          const next = items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length];
          next?.focus();
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className={styles.menuButton}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${m.foodNameSnapshot} 메뉴`}
        onClick={() => setOpen((v) => !v)}
      >
        ⋯
      </button>
      {open && (
        <div id={menuId} role="menu" className={styles.menu} aria-label={`${m.foodNameSnapshot} 메뉴`}>
          {item('수정', onEdit)}
          {MEAL_TYPES.filter((t) => t.value !== m.mealType).map((t) => (
            <Fragment key={t.value}>{item(`${t.label}(으)로 옮기기`, () => onMove(t.value))}</Fragment>
          ))}
          {item('삭제', onDelete, undefined, true)}
        </div>
      )}
    </div>
  );
}

/** 여러 개 고른 뒤 화면 아래에 뜨는 행동 바. */
function SelectionBar({
  count,
  date,
  busy,
  onCopy,
  onCopyToDate,
  onDelete,
  onClear,
}: {
  count: number;
  date: string;
  busy: boolean;
  onCopy: () => void;
  onCopyToDate: (date: string) => void;
  onDelete: () => void;
  onClear: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const [to, setTo] = useState(addDays(date, 1));
  const dateId = useId();
  return (
    <div className={styles.bar} role="region" aria-label="선택한 기록">
      <span className={styles.barCount}>{count}개 선택</span>
      {picking ? (
        <form
          className={styles.barForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (!to) return;
            onCopyToDate(to);
            setPicking(false);
          }}
        >
          <label htmlFor={dateId} className="visually-hidden">
            복사할 날짜
          </label>
          <input id={dateId} type="date" className={styles.barDate} value={to} onChange={(e) => setTo(e.target.value)} required />
          <button type="submit" className={styles.barButton} disabled={busy}>
            이 날로 복사
          </button>
          <button type="button" className={styles.barButton} onClick={() => setPicking(false)}>
            취소
          </button>
        </form>
      ) : (
        <>
          <button type="button" className={styles.barButton} onClick={onCopy}>
            복사
          </button>
          <button type="button" className={styles.barButton} onClick={() => setPicking(true)}>
            다른 날로 복사
          </button>
          <button type="button" className={`${styles.barButton} ${styles.barDanger}`} onClick={onDelete} disabled={busy}>
            삭제
          </button>
          <button type="button" className={styles.barClose} onClick={onClear} aria-label="선택 해제">
            ×
          </button>
        </>
      )}
    </div>
  );
}
