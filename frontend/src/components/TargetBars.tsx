import { useId, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import type { DailySummary, LimitItem, MealEntry, Profile } from '../api/types';
import { mealTypeLabel } from '../api/types';
import { formatGram, formatKcal } from '../lib/format';
import { HIGHLIGHTS, targetViewPref, type HighlightKey, type TargetView } from '../lib/prefs';
import ui from '../styles/ui.module.css';
import { formatLimit } from './LimitNutrients';
import styles from './TargetBars.module.css';

type MacroKey = 'kcal' | 'protein' | 'carbs' | 'fat';

interface Row {
  key: MacroKey;
  label: string;
  unit: string;
  eaten: number;
  target: number | null;
  color: string;
  note?: string;
  meterLabel: string;
  testId?: string;
}

const pick: Record<MacroKey, (m: MealEntry) => number> = {
  kcal: (m) => m.calculatedKcal,
  protein: (m) => m.proteinG,
  carbs: (m) => m.carbsG,
  fat: (m) => m.fatG,
};

/** 열량·g 모두 정수로 보여 준다 */
const fmt = (_key: MacroKey, n: number) => formatKcal(n);

/**
 * 에너지·단백질·탄수화물·지방 목표 막대. 섭취/남음을 바꿔 볼 수 있고,
 * 이름을 누르면 그 영양소를 가장 많이 준 음식 3개를 펼친다.
 */
export function TargetBars({
  summary,
  profile,
  meals,
  limits,
  highlights,
  settingsHref,
}: {
  summary: DailySummary;
  profile: Profile | null;
  meals: MealEntry[];
  limits: LimitItem[];
  highlights: HighlightKey[];
  settingsHref: string;
}) {
  const [view, setView] = targetViewPref.use();
  const t = profile?.macroTargets;
  const rows: Row[] = [
    {
      key: 'kcal',
      label: '에너지',
      unit: 'kcal',
      eaten: summary.consumedKcal,
      target: summary.targetKcal,
      color: 'var(--energy-bar)',
      meterLabel: '목표 대비 섭취 열량',
    },
    {
      key: 'protein',
      label: '단백질',
      unit: 'g',
      eaten: summary.proteinG,
      target: t?.proteinG ?? null,
      color: 'var(--series-2)',
      note: t?.proteinBasis === 'BODY_WEIGHT' ? '제지방량이 없어 체중 1kg당 1.6g으로 잡았어요' : undefined,
      meterLabel: '단백질 목표 대비 섭취',
      testId: 'protein-progress',
    },
    {
      key: 'carbs',
      label: '탄수화물',
      unit: 'g',
      eaten: summary.carbsG,
      target: t?.carbsG ?? null,
      color: 'var(--series-1)',
      meterLabel: '탄수화물 목표 대비 섭취',
    },
    {
      key: 'fat',
      label: '지방',
      unit: 'g',
      eaten: summary.fatG,
      target: t?.fatG ?? null,
      color: 'var(--series-3)',
      meterLabel: '지방 목표 대비 섭취',
    },
  ];
  const pinned = HIGHLIGHTS.filter((h) => highlights.includes(h.value))
    .map((h) => limits.find((l) => l.nutrient === h.value))
    .filter((l): l is LimitItem => l != null);

  return (
    <section className={`${ui.card} ${ui.toneViolet}`} aria-labelledby="targets-title" data-testid="target-bars">
      <div className={styles.head}>
        <h2 id="targets-title" className={styles.title}>
          목표
        </h2>
        <div className={ui.segments} role="group" aria-label="막대 표시">
          {(
            [
              ['consumed', '섭취'],
              ['remaining', '남음'],
            ] as [TargetView, string][]
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              className={ui.segment}
              aria-pressed={view === v}
              onClick={() => setView(v)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ul className={styles.rows}>
        {rows.map((r) => (
          <TargetRow key={r.key} row={r} view={view} meals={meals} settingsHref={settingsHref} />
        ))}
      </ul>
      {pinned.length > 0 && (
        <>
          <h3 className={styles.subTitle}>강조 목표 · 상한</h3>
          <ul className={styles.rows}>
            {pinned.map((l) => (
              <LimitRow key={l.nutrient} item={l} view={view} />
            ))}
          </ul>
        </>
      )}
      <MacroShare summary={summary} />
      {profile?.macroTargets && (
        <p className={styles.basis}>
          {profile.macroTargets.mode === 'FIXED'
            ? '탄수화물·지방은 설정에서 정한 고정 목표예요.'
            : `지방은 섭취 목표 열량의 ${profile.macroTargets.fatPct}%, 탄수화물은 단백질·지방을 뺀 나머지예요.`}{' '}
          <Link to={settingsHref}>목표 바꾸기</Link>
        </p>
      )}
    </section>
  );
}

function TargetRow({
  row,
  view,
  meals,
  settingsHref,
}: {
  row: Row;
  view: TargetView;
  meals: MealEntry[];
  settingsHref: string;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { target } = row;
  const ratio = target && target > 0 ? row.eaten / target : null;
  const over = ratio != null && ratio > 1;
  const pct = ratio == null ? null : Math.round(ratio * 100);
  const top = [...meals]
    .map((m) => ({ m, v: pick[row.key](m) }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v)
    .slice(0, 3);

  const value =
    target == null ? null : view === 'consumed' ? (
      <>
        <strong>{fmt(row.key, row.eaten)}</strong> / {fmt(row.key, target)} {row.unit} ({pct}%)
      </>
    ) : over ? (
      <>
        <strong>{fmt(row.key, row.eaten - target)}</strong> {row.unit} 초과
      </>
    ) : (
      <>
        <strong>{fmt(row.key, target - row.eaten)}</strong> {row.unit} 남음
      </>
    );

  return (
    <li className={styles.item} data-state={over ? 'over' : undefined} style={{ '--c': row.color } as CSSProperties}>
      <div className={styles.row}>
        <button
          type="button"
          className={styles.name}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
        >
          <span className={styles.chevron} aria-hidden="true">
            ›
          </span>
          <span className={styles.dot} aria-hidden="true" />
          {row.label}
        </button>
        {target == null ? (
          <span className={styles.track} aria-hidden="true" />
        ) : (
          <span
            className={styles.track}
            role="meter"
            aria-label={row.meterLabel}
            aria-valuemin={0}
            aria-valuemax={Math.round(target)}
            aria-valuenow={Math.round(row.eaten)}
            aria-valuetext={`${fmt(row.key, row.eaten)}${row.unit}, 목표 ${fmt(row.key, target)}${row.unit}의 ${pct}%`}
          >
            <span
              className={styles.fill}
              style={{
                width: `${Math.min(100, view === 'consumed' ? (ratio ?? 0) * 100 : over ? 100 : (1 - (ratio ?? 0)) * 100)}%`,
              }}
            />
          </span>
        )}
        <span className={`${styles.value} num`} data-testid={row.testId}>
          {value ?? (
            <>
              <strong>{fmt(row.key, row.eaten)}</strong> {row.unit} · 미설정 · <Link to={settingsHref}>설정에서 입력</Link>
            </>
          )}
          {over && (
            <span className={styles.overIcon} aria-hidden="true">
              {' '}
              ▲
            </span>
          )}
        </span>
      </div>
      {row.note && <p className={styles.note}>{row.note}</p>}
      <div id={panelId} className={styles.panel} hidden={!open}>
        {top.length === 0 ? (
          <p className={styles.note}>이 날 {row.label}이(가) 든 음식 기록이 없어요.</p>
        ) : (
          <ol className={styles.topList} aria-label={`${row.label} 많이 준 음식`}>
            {top.map(({ m, v }) => (
              <li key={m.id}>
                <span>
                  {m.foodNameSnapshot} <span className={styles.meal}>{mealTypeLabel(m.mealType)}</span>
                </span>
                <span className="num">
                  {row.key === 'kcal' ? formatKcal(v) : formatGram(v)} {row.unit}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </li>
  );
}

const LIMIT_COLOR: Record<LimitItem['status'], string> = {
  NO_RECORD: 'var(--text-faint)',
  NO_DATA: 'var(--text-faint)',
  OK: 'var(--ok)',
  NEAR: 'var(--near)',
  OVER: 'var(--over)',
};

/** 강조 목표(제한 영양소): 상한 대비. */
function LimitRow({ item, view }: { item: LimitItem; view: TargetView }) {
  const over = item.status === 'OVER';
  const ratio = item.limit > 0 ? item.today / item.limit : 0;
  return (
    <li
      className={styles.item}
      data-state={over ? 'over' : undefined}
      style={{ '--c': LIMIT_COLOR[item.status] } as CSSProperties}
      data-testid={`highlight-${item.nutrient}`}
    >
      <div className={styles.row}>
        <span className={styles.name}>
          <span className={styles.dot} aria-hidden="true" />
          {item.label}
        </span>
        <span
          className={styles.track}
          role="meter"
          aria-label={`${item.label} 상한 대비`}
          aria-valuemin={0}
          aria-valuemax={Math.round(item.limit)}
          aria-valuenow={Math.round(item.today)}
          aria-valuetext={`${formatLimit(item.today, item.unit)}, 상한 ${formatLimit(item.limit, item.unit)}의 ${item.percent}%`}
        >
          <span className={styles.fill} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
        </span>
        <span className={`${styles.value} num`}>
          {view === 'consumed' || over ? (
            <>
              <strong>{formatLimit(item.today, item.unit)}</strong> / {formatLimit(item.limit, item.unit)} ({item.percent}%)
            </>
          ) : (
            <>
              <strong>{formatLimit(item.limit - item.today, item.unit)}</strong> 남음
            </>
          )}
          {over && (
            <span className={styles.overIcon} aria-hidden="true">
              {' '}
              ▲
            </span>
          )}
        </span>
      </div>
    </li>
  );
}

/** 탄·단·지 칼로리 비중(보조 정보). */
function MacroShare({ summary }: { summary: DailySummary }) {
  const parts = [
    { key: 'carbs', label: '탄수화물', kcal: summary.carbsG * 4, color: 'var(--series-1)' },
    { key: 'protein', label: '단백질', kcal: summary.proteinG * 4, color: 'var(--series-2)' },
    { key: 'fat', label: '지방', kcal: summary.fatG * 9, color: 'var(--series-3)' },
  ];
  const total = parts.reduce((a, p) => a + p.kcal, 0);
  return (
    <div className={styles.share}>
      <div className={styles.stack} aria-hidden="true">
        {total > 0 ? (
          parts.map((p) => <span key={p.key} style={{ flexGrow: p.kcal, background: p.color }} />)
        ) : (
          <span className={styles.stackEmpty} />
        )}
      </div>
      <p className={`${styles.shareText} num`}>
        칼로리 비중 ·{' '}
        {parts.map((p, i) => (
          <span key={p.key}>
            {i > 0 && ' · '}
            {p.label} {total > 0 ? `${Math.round((p.kcal / total) * 100)}%` : '–'}
          </span>
        ))}
      </p>
    </div>
  );
}
