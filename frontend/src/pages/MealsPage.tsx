import { useEffect, useState } from 'react';
import { useMeals, useSummary } from '../api/hooks';
import type { MealEntry, MealType } from '../api/types';
import { AddFoodDialog } from '../components/AddFoodDialog';
import { DateNav } from '../components/DateNav';
import { DiaryGroups } from '../components/DiaryGroups';
import { Icon } from '../components/Icon';
import { LimitNutrients } from '../components/LimitNutrients';
import { MacroNutrients } from '../components/MacroNutrients';
import { MealPlan } from '../components/MealPlan';
import { ErrorState, Loading } from '../components/QueryState';
import { Toast, useToast } from '../components/Toast';
import { formatGram, formatKcal } from '../lib/format';
import { defaultMealType } from '../lib/meal';
import { useDisplayPrefs } from '../lib/prefs';
import { useSelectedDate } from '../lib/useSelectedDate';
import ui from '../styles/ui.module.css';
import styles from './MealsPage.module.css';

export function MealsPage() {
  const [date, setDate] = useSelectedDate();
  const meals = useMeals(date);
  const summary = useSummary(date);
  const [prefs, setPrefs] = useDisplayPrefs();
  const toast = useToast();
  const [dialog, setDialog] = useState<{ mealType: MealType; editing: MealEntry | null } | null>(null);

  // 날짜를 바꾸면 열린 창을 닫는다
  useEffect(() => setDialog(null), [date]);

  const openAdd = (mealType: MealType = defaultMealType()) => setDialog({ mealType, editing: null });

  return (
    <div className={ui.page}>
      <div className={ui.pageHeader}>
        <div>
          <h1 className={ui.title}>식단</h1>
          <p className={ui.subtitle}>
            최근·즐겨찾기 음식으로 빠르게 기록하세요. 영양값은 100g 기준이에요. 당류·나트륨 안내와 목표별 식단표도
            아래에 있어요.
          </p>
        </div>
        <DateNav date={date} onChange={setDate} />
      </div>

      <div className={styles.quick}>
        <button type="button" className={ui.accentButton} onClick={() => openAdd()} aria-label="음식 추가">
          <Icon name="plus" size={18} />
          음식
        </button>
      </div>

      <div className={ui.grid2}>
        <section className={`${ui.card} ${ui.toneBlue}`} aria-labelledby="meal-list-title">
          <h2 id="meal-list-title" className={ui.cardTitle}>
            기록
            {/* 목록을 못 불러왔거나 불러오는 중이면 합계도 숨긴다(따로 받는 API라 0 kcal가 남아 보이지 않게) */}
            {summary.isSuccess && meals.isSuccess && (
              <span className={`${styles.total} num`} data-testid="meal-total">
                합계 {formatKcal(summary.data.consumedKcal)} kcal
              </span>
            )}
          </h2>
          {meals.isPending ? (
            <Loading />
          ) : meals.isError ? (
            <ErrorState error={meals.error} onRetry={() => meals.refetch()} />
          ) : (
            <>
              <DiaryGroups
                date={date}
                meals={meals.data}
                onAdd={openAdd}
                onEdit={(m) => setDialog({ mealType: m.mealType, editing: m })}
                column={prefs.diaryColumn}
                onColumnChange={(c) => setPrefs({ diaryColumn: c })}
                notify={toast.show}
              />
              {summary.isSuccess && meals.data.length > 0 && (
                <p className={`${styles.macroLine} num`}>
                  탄수화물 {formatGram(summary.data.carbsG)}g · 단백질 {formatGram(summary.data.proteinG)}g · 지방{' '}
                  {formatGram(summary.data.fatG)}g
                </p>
              )}
            </>
          )}
        </section>
        <div className={styles.side}>
          <MacroNutrients date={date} />
          <LimitNutrients date={date} />
        </div>
      </div>
      <MealPlan date={date} />

      <AddFoodDialog
        open={dialog != null}
        date={date}
        mealType={dialog?.mealType ?? 'BREAKFAST'}
        editing={dialog?.editing ?? null}
        onClose={() => setDialog(null)}
        onSaved={(msg) => toast.show(msg)}
      />
      <Toast message={toast.message} onClose={toast.close} />
    </div>
  );
}
