import { useState } from 'react';
import { Link } from 'react-router';
import { useLimitGuide, useMeals, useProfile, useSummary, useWorkouts } from '../api/hooks';
import type { DailySummary, MealEntry, MealType, Profile } from '../api/types';
import { AddFoodDialog } from '../components/AddFoodDialog';
import { DateNav } from '../components/DateNav';
import { DiaryGroups } from '../components/DiaryGroups';
import { EnergyRing } from '../components/EnergyRing';
import { Icon } from '../components/Icon';
import { LimitNutrients } from '../components/LimitNutrients';
import { ErrorState, Loading } from '../components/QueryState';
import { TargetBars } from '../components/TargetBars';
import { Toast, useToast } from '../components/Toast';
import { formatKcal } from '../lib/format';
import { defaultMealType } from '../lib/meal';
import { useDisplayPrefs } from '../lib/prefs';
import { useSelectedDate } from '../lib/useSelectedDate';
import ui from '../styles/ui.module.css';
import styles from './TodayPage.module.css';

/** 오늘(다이어리): 에너지 요약 · 목표 막대 · 끼니별 기록 · 영양소 리포트를 한 화면에. */
export function TodayPage() {
  const [date, setDate] = useSelectedDate();
  const summary = useSummary(date);
  const profile = useProfile();
  const meals = useMeals(date);
  const workouts = useWorkouts(date);
  const limits = useLimitGuide(date);
  const [prefs, setPrefs] = useDisplayPrefs();
  const toast = useToast();
  const [dialog, setDialog] = useState<{ mealType: MealType; editing: MealEntry | null } | null>(null);
  const qs = `?date=${date}`;

  const openAdd = (mealType: MealType = defaultMealType()) => setDialog({ mealType, editing: null });

  return (
    <div className={ui.page}>
      <div className={ui.pageHeader}>
        <div>
          <p className={ui.eyebrow}>{greeting()}</p>
          <h1 className={ui.title}>오늘의 균형을 기록하세요</h1>
        </div>
        <DateNav date={date} onChange={setDate} />
      </div>

      <div className={styles.quick}>
        <button type="button" className={ui.accentButton} onClick={() => openAdd()} aria-label="음식 추가">
          <Icon name="plus" size={18} />
          음식
        </button>
        <Link to={'/workouts' + qs} className={ui.secondary} viewTransition>
          <Icon name="plus" size={18} />
          운동
        </Link>
        <Link to={'/body' + qs} className={ui.secondary} viewTransition>
          <Icon name="plus" size={18} />
          체성분
        </Link>
      </div>

      {summary.isPending ? (
        <Loading label="요약을 불러오는 중…" />
      ) : summary.isError ? (
        <ErrorState error={summary.error} onRetry={() => summary.refetch()} />
      ) : (
        <div className={styles.layout}>
          <div className={styles.side}>
            {prefs.showEnergy && (
              <EnergySummary
                summary={summary.data}
                profile={profile.data ?? null}
                profileLoaded={profile.isSuccess}
                mode={prefs.ringMode}
                settingsHref={'/settings' + qs}
              />
            )}
            <TargetBars
              summary={summary.data}
              profile={profile.data ?? null}
              meals={meals.data ?? []}
              limits={limits.data?.items ?? []}
              highlights={prefs.highlights}
              settingsHref={'/settings' + qs}
            />
          </div>

          <div className={styles.main}>
            <section className={`${ui.card} ${ui.toneBlue}`} aria-labelledby="diary-title">
              <h2 id="diary-title" className={ui.cardTitle}>
                다이어리
              </h2>
              {meals.isPending || workouts.isPending ? (
                <Loading />
              ) : meals.isError ? (
                <ErrorState error={meals.error} onRetry={() => meals.refetch()} />
              ) : (
                <DiaryGroups
                  date={date}
                  meals={meals.data}
                  workouts={workouts.data ?? []}
                  workoutsHref={'/workouts' + qs}
                  onAdd={openAdd}
                  onEdit={(m) => setDialog({ mealType: m.mealType, editing: m })}
                  column={prefs.diaryColumn}
                  onColumnChange={(c) => setPrefs({ diaryColumn: c })}
                  notify={toast.show}
                />
              )}
            </section>
            <LimitNutrients date={date} />
          </div>
        </div>
      )}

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

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return '늦은 밤이에요';
  if (h < 11) return '좋은 아침이에요';
  if (h < 17) return '좋은 오후예요';
  return '좋은 저녁이에요';
}

/** 섭취 · 소모 추정 · 남음 세 개의 같은 크기 링. */
function EnergySummary({
  summary: s,
  profile,
  profileLoaded,
  mode,
  settingsHref,
}: {
  summary: DailySummary;
  profile: Profile | null;
  profileLoaded: boolean;
  mode: 'TARGET' | 'BALANCE';
  settingsHref: string;
}) {
  const target = s.targetKcal;
  const pct = target ? Math.round((s.consumedKcal / target) * 100) : null;
  const bmr = profile?.bmrKcal ?? null;
  const tdee = profile?.tdeeKcal ?? null;
  // 소모 추정 = TDEE(BMR × 활동계수) + 운동. 프로필이 없으면 운동만
  const burned = (tdee ?? 0) + s.exerciseKcal;
  const macroKcal = { carbs: s.carbsG * 4, protein: s.proteinG * 4, fat: s.fatG * 9 };
  const macroTotal = macroKcal.carbs + macroKcal.protein + macroKcal.fat;
  const share = (v: number) => (macroTotal > 0 ? `${Math.round((v / macroTotal) * 100)}%` : '–');

  const remaining = s.remainingKcal;
  const balance = burned - s.consumedKcal;

  return (
    <section className={`${ui.card} ${ui.cardHero} ${ui.toneBrand} ${styles.energy}`} aria-labelledby="energy-title">
      <h2 id="energy-title" className={ui.cardTitle}>
        에너지 요약
      </h2>
      <div className={styles.rings}>
        <EnergyRing
          label="섭취"
          value={formatKcal(s.consumedKcal)}
          unit="kcal"
          tone="accent"
          ratio={target ? s.consumedKcal / target : null}
          over={pct != null && pct > 100}
          caption={target ? `목표 ${formatKcal(target)} kcal의 ${pct}%` : '목표 미설정'}
          meter={
            target
              ? { label: '목표 대비 섭취', now: s.consumedKcal, max: target, text: `${formatKcal(s.consumedKcal)}kcal, 목표의 ${pct}%` }
              : undefined
          }
          details={
            <dl>
              <div>
                <dt>탄수화물</dt>
                <dd>
                  {formatKcal(macroKcal.carbs)} kcal · {share(macroKcal.carbs)}
                </dd>
              </div>
              <div>
                <dt>단백질</dt>
                <dd>
                  {formatKcal(macroKcal.protein)} kcal · {share(macroKcal.protein)}
                </dd>
              </div>
              <div>
                <dt>지방</dt>
                <dd>
                  {formatKcal(macroKcal.fat)} kcal · {share(macroKcal.fat)}
                </dd>
              </div>
            </dl>
          }
          testId="consumed-kcal"
        />
        <EnergyRing
          label="소모 추정"
          value={formatKcal(burned)}
          unit="kcal"
          tone="burn"
          ratio={burned > 0 ? 1 : null}
          caption={tdee != null ? `운동 ${formatKcal(s.exerciseKcal)} kcal 포함` : `운동 ${s.exerciseMinutes}분만`}
          details={
            <dl>
              <div>
                <dt>기초대사(BMR)</dt>
                <dd>{bmr != null ? `${formatKcal(bmr)} kcal` : '—'}</dd>
              </div>
              <div>
                <dt>일상 활동</dt>
                <dd>{bmr != null && tdee != null ? `${formatKcal(tdee - bmr)} kcal` : '—'}</dd>
              </div>
              <div>
                <dt>운동 {s.exerciseMinutes}분</dt>
                <dd>{formatKcal(s.exerciseKcal)} kcal</dd>
              </div>
            </dl>
          }
          testId="burned-kcal"
        />
        {mode === 'BALANCE' ? (
          <EnergyRing
            label="밸런스"
            value={formatKcal(balance)}
            unit="kcal"
            tone="primary"
            ratio={burned > 0 ? Math.min(1, s.consumedKcal / burned) : null}
            caption={balance >= 0 ? '소모 추정이 더 많아요' : '섭취가 더 많아요'}
            testId="balance-kcal"
          />
        ) : remaining == null ? (
          <EnergyRing
            label="남음"
            value="미설정"
            tone="primary"
            ratio={null}
            caption={
              <>
                <Link to={settingsHref}>설정</Link>에서 섭취 목표를 입력해 주세요
              </>
            }
          />
        ) : (
          <EnergyRing
            label="남음"
            value={<span data-testid="remaining-kcal">{formatKcal(remaining)}</span>}
            unit="kcal"
            tone="primary"
            ratio={target ? Math.max(0, remaining) / target : null}
            over={remaining < 0}
            caption={`목표 ${formatKcal(target)} kcal${remaining < 0 ? ' · 목표를 넘었어요' : ''}`}
          />
        )}
      </div>
      <p className={styles.note}>
        {mode === 'BALANCE'
          ? '밸런스 = 소모 추정 − 섭취. 소모는 추정치예요.'
          : '운동 소모는 섭취 목표에 자동으로 더하지 않아요. 소모는 추정치예요.'}
      </p>
      {profileLoaded && profile == null && (
        <p className={ui.notice}>
          프로필이 아직 없어요. <Link to={settingsHref}>설정</Link>에서 저장하면 기초대사량(BMR)과 활동 대사량(TDEE)
          추정치를 볼 수 있고, 운동 기록도 할 수 있어요.
        </p>
      )}
    </section>
  );
}
