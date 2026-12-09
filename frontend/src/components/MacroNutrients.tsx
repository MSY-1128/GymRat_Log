import { Link } from 'react-router';
import { useMacroGuide } from '../api/hooks';
import { MEAL_TYPES, type MacroItem, type MacroNutrient, type MacroStatus } from '../api/types';
import { formatKcal } from '../lib/format';
import ui from '../styles/ui.module.css';
import { ErrorState, Loading } from './QueryState';
import { formatLimit } from './LimitNutrients';
import base from './LimitNutrients.module.css';
import styles from './MacroNutrients.module.css';

const STATUS: Record<MacroStatus, { label: string; icon: string; cls: string | undefined }> = {
  NO_RECORD: { label: '기록 없음', icon: '–', cls: base.none },
  NO_TARGET: { label: '목표 없음', icon: '?', cls: base.none },
  LOW: { label: '부족', icon: '▼', cls: base.near },
  OK: { label: '적정', icon: '✓', cls: base.ok },
  HIGH: { label: '초과', icon: '▲', cls: base.over },
};

/** 데이터 색 계열 고정: 탄수화물 파랑 · 단백질 주황 · 지방 초록 */
const SERIES: Record<MacroNutrient, string | undefined> = {
  CARBS: styles.carbs,
  PROTEIN: styles.protein,
  FAT: styles.fat,
};

/** 당류·포화지방과 같게 소수 첫째 자리까지(32g, 10.7g) */
const grams = (n: number | null) => formatLimit(n, 'g');
const mealLabel = (t: string) => MEAL_TYPES.find((m) => m.value === t)?.label ?? t;

/** 단백질은 목표가 최소량이라 넘으면 '목표 달성'으로 보여 준다. */
function statusOf(item: MacroItem) {
  if (item.nutrient === 'PROTEIN' && item.status === 'OK' && (item.percent ?? 0) >= 100) {
    return { ...STATUS.OK, label: '목표 달성' };
  }
  return STATUS[item.status];
}

/** 하루 탄수화물·단백질·지방 섭취를 목표·최근 7일 평균과 비교한다(당류·나트륨·포화지방 카드와 같은 모양). */
export function MacroNutrients({ date }: { date: string }) {
  const guide = useMacroGuide(date);

  return (
    <section className={`${ui.card} ${ui.toneBlue}`} aria-labelledby="macros-title">
      <h2 id="macros-title" className={ui.cardTitle}>
        탄수화물·단백질·지방
      </h2>
      {guide.isPending ? (
        <Loading />
      ) : guide.isError ? (
        <ErrorState error={guide.error} onRetry={() => guide.refetch()} />
      ) : (
        <>
          <p className={base.basis}>
            {guide.data.targetKcal != null
              ? `목표 열량 ${formatKcal(guide.data.targetKcal)}kcal 기준`
              : '목표 열량이 없어요'}{' '}
            · 평균은 최근 7일 중 기록한 {guide.data.averageDays}일
          </p>
          {guide.data.items.some((i) => i.status === 'NO_TARGET') && (
            <p className={styles.noTarget}>
              <Link to="/settings">설정</Link>에서 프로필과 섭취 목표를 저장하면 목표와 비교해 드려요.
            </p>
          )}
          <h3 className={base.section}>주요 영양소 · 목표 대비</h3>
          <ul className={base.items}>
            {guide.data.items.map((item) => (
              <Meter key={item.nutrient} item={item} />
            ))}
          </ul>

          {guide.data.mealCount > 0 &&
            guide.data.advice.length === 0 &&
            guide.data.items.every((i) => i.status === 'OK') && (
              <p className={base.allOk}>
                <span aria-hidden="true">✓</span> 오늘은 세 영양소 모두 목표에 맞게 먹었어요.
              </p>
            )}
          {guide.data.advice.length > 0 && (
            <div className={base.advice} aria-label="조절할 부분">
              <h3 className={base.adviceTitle}>조절할 부분</h3>
              {guide.data.advice.map((a) => (
                <div
                  key={a.nutrient}
                  className={`${base.adviceItem} ${a.level === 'WARN' ? base.adviceWarn : base.adviceInfo}`}
                  data-testid={`macro-advice-${a.nutrient}`}
                >
                  <p className={base.adviceMessage}>
                    <span className={base.adviceIcon} aria-hidden="true">
                      {a.level === 'WARN' ? '▲' : '▼'}
                    </span>
                    {a.message}
                  </p>
                  {a.topFoods.length > 0 && (
                    <p className={base.topFoods}>
                      많이 먹은 음식:{' '}
                      {a.topFoods.map((f) => `${f.name} ${grams(f.amount)}(${mealLabel(f.mealType)})`).join(' · ')}
                    </p>
                  )}
                  <ul className={base.tips}>
                    {a.tips.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** 막대 하나: 오늘 섭취(영양소 색 채움) · 목표(세로선) · 7일 평균(삼각 표시). 수치는 글자로도 보여 준다. */
function Meter({ item }: { item: MacroItem }) {
  const s = statusOf(item);
  const target = item.target;
  const scale =
    (target != null ? Math.max(target * 1.5, item.today, item.average ?? 0) : Math.max(item.today, item.average ?? 0) * 1.2) ||
    1;
  const pct = (v: number) => `${Math.min(100, (v / scale) * 100)}%`;
  return (
    <li className={base.item} data-testid={`macro-${item.nutrient}`}>
      <div className={base.head}>
        <span className={base.name}>
          <span className={`${styles.key} ${SERIES[item.nutrient]}`} aria-hidden="true" />
          {item.label}
        </span>
        <span className={`${base.status} ${s.cls}`}>
          <span aria-hidden="true">{s.icon}</span> {s.label}
        </span>
      </div>
      <div
        className={base.track}
        role="meter"
        aria-label={`${item.label} 목표 대비 오늘 섭취`}
        aria-valuemin={0}
        aria-valuemax={Math.round(target ?? scale)}
        aria-valuenow={Math.round(item.today)}
        aria-valuetext={
          target != null
            ? `${grams(item.today)}, 목표 ${grams(target)}의 ${item.percent ?? 0}%`
            : `${grams(item.today)}, 목표 없음`
        }
      >
        <span
          className={`${base.fill} ${styles.fill} ${SERIES[item.nutrient]} ${item.status === 'HIGH' ? styles.high : ''}`}
          style={{ width: pct(item.today) }}
        />
        {target != null && <span className={base.limitLine} style={{ left: pct(target) }} />}
        {item.average != null && <span className={base.avgMark} style={{ left: pct(item.average) }} />}
      </div>
      <div className={base.numbers}>
        <span>
          오늘 <strong>{grams(item.today)}</strong>
          {target != null && (
            <>
              {' '}
              / 목표 {grams(target)} ({item.percent ?? 0}%)
            </>
          )}
          {item.kcalShare != null && <span className={styles.share}> · 열량의 {item.kcalShare}%</span>}
        </span>
        <span className={base.avg}>
          <span className={base.avgKey} aria-hidden="true" /> 7일 평균 {grams(item.average)}
        </span>
      </div>
      <p className={base.limitBasis}>{item.targetBasis}</p>
    </li>
  );
}
