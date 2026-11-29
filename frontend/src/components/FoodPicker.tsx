import { useId, useState } from 'react';
import { useFoods } from '../api/hooks';
import type { Food } from '../api/types';
import { formatAmount, formatKcal } from '../lib/format';
import { onEnter } from '../lib/enterKey';
import { useDebounced } from '../lib/useDebounced';
import ui from '../styles/ui.module.css';
import { Empty, ErrorState, Loading } from './QueryState';
import styles from './FoodPicker.module.css';

export type PickedFood = Pick<Food, 'id' | 'name' | 'servingGrams'> & Partial<Food>;

interface Props {
  selected: PickedFood | null;
  onSelect: (food: PickedFood) => void;
  error?: string;
}

const MAX_QUERY = 50;

export function FoodPicker({ selected, onSelect, error }: Props) {
  const [text, setText] = useState('');
  const [page, setPage] = useState(0);
  const debounced = useDebounced(text.trim(), 300);
  // Enter를 누르면 기다리지 않고 바로 찾는다(식단 폼이 제출되지 않게)
  const [instant, setInstant] = useState<string | null>(null);
  const q = instant === text.trim() ? instant : debounced;
  const foods = useFoods(q, page);
  const inputId = useId();
  const groupName = useId();

  const totalPages = foods.data ? Math.max(1, Math.ceil(foods.data.totalElements / foods.data.size)) : 1;

  return (
    <div className={styles.picker}>
      <div className={ui.field}>
        <label htmlFor={inputId}>음식 검색</label>
        <input
          id={inputId}
          type="search"
          className={ui.input}
          placeholder="예: 현미밥"
          value={text}
          maxLength={MAX_QUERY}
          onChange={(e) => {
            setText(e.target.value);
            setPage(0);
          }}
          onKeyDown={(e) => {
            // 한글 조합이 끝난 뒤의 값을 읽도록 실행 시점에 가져온다
            const input = e.currentTarget;
            onEnter(() => {
              setInstant(input.value.trim());
              setPage(0);
            })(e);
          }}
          enterKeyHint="search"
          aria-invalid={error ? true : undefined}
        />
        {error && <p className={ui.fieldError}>{error}</p>}
      </div>

      {foods.isPending ? (
        <Loading label="음식을 찾는 중…" />
      ) : foods.isError ? (
        <ErrorState error={foods.error} onRetry={() => foods.refetch()} />
      ) : foods.data.items.length === 0 ? (
        <Empty>{q ? `'${q}' 검색 결과가 없어요. 아래에서 식약처 DB를 찾거나 직접 등록할 수 있어요.` : '등록된 음식이 없어요.'}</Empty>
      ) : (
        <fieldset className={ui.fieldset}>
          <legend className="visually-hidden">음식 선택 (100g 기준)</legend>
          <div className={styles.results}>
            {foods.data.items.map((f) => (
              <label key={f.id} className={styles.option}>
                <input
                  type="radio"
                  name={groupName}
                  value={f.id}
                  checked={selected?.id === f.id}
                  onChange={() => onSelect(f)}
                />
                <span className={styles.optionName}>
                  {f.name}
                  {f.source === 'DEMO' && <span className={ui.badge}>DEMO</span>}
                  {f.source === 'MFDS' && <span className={ui.badge}>식약처</span>}
                </span>
                <span className={styles.optionMeta}>
                  {f.volumeBased ? '100mL≈g' : '100g'} {formatKcal(f.kcal)} kcal
                  {f.servingGrams != null && ` · 1인분 ${formatAmount(f.servingGrams)}g`}
                </span>
              </label>
            ))}
          </div>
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
      {selected && (
        <p className={styles.selected}>
          선택됨: <strong>{selected.name}</strong>
        </p>
      )}
    </div>
  );
}
