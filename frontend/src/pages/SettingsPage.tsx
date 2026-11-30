import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../api/client';
import { useProfile, useSaveProfile } from '../api/hooks';
import {
  BMR_METHODS,
  bmrMethodLabel,
  type BmrMethod,
  type Goal,
  type MacroMode,
  type Profile,
  type SexForFormula,
} from '../api/types';
import { Field } from '../components/Field';
import { ErrorState, Loading, errorMessage } from '../components/QueryState';
import { formatShortDate } from '../lib/date';
import { formatGram, formatKcal } from '../lib/format';
import { DIARY_COLUMNS, HIGHLIGHTS, useDisplayPrefs, type DiaryColumn } from '../lib/prefs';
import { setTheme, useTheme, type ThemeChoice } from '../lib/theme';
import ui from '../styles/ui.module.css';
import styles from './SettingsPage.module.css';

const ACTIVITY = [
  { value: 1.2, label: '1.2 · 거의 움직이지 않음 (주로 앉아서 생활)' },
  { value: 1.375, label: '1.375 · 가벼운 활동 (주 1~3회 운동)' },
  { value: 1.55, label: '1.55 · 보통 활동 (주 3~5회 운동)' },
  { value: 1.725, label: '1.725 · 많은 활동 (주 6~7회 운동)' },
  { value: 1.9, label: '1.9 · 매우 많은 활동 (고강도·육체 노동)' },
];

const GOALS: { value: Goal; label: string }[] = [
  { value: 'LOSE', label: '감량' },
  { value: 'MAINTAIN', label: '유지' },
  { value: 'GAIN', label: '증량' },
];

const SEXES: { value: SexForFormula | ''; label: string }[] = [
  { value: 'MALE', label: '남성 계산식 (+5)' },
  { value: 'FEMALE', label: '여성 계산식 (−161)' },
  { value: '', label: '선택 안 함' },
];

export function SettingsPage() {
  const profile = useProfile();

  return (
    <div className={ui.page}>
      <div className={ui.pageHeader}>
        <div>
          <h1 className={ui.title}>설정</h1>
          <p className={ui.subtitle}>성인 참고용 프로필입니다. 입력 범위는 검증용이며 건강 권장 범위가 아니에요.</p>
        </div>
      </div>
      {profile.isPending ? (
        <Loading label="프로필을 불러오는 중…" />
      ) : profile.isError ? (
        <ErrorState error={profile.error} onRetry={() => profile.refetch()} />
      ) : (
        <div className={ui.grid2}>
          <section className={ui.card} aria-labelledby="profile-title">
            <h2 id="profile-title" className={ui.cardTitle}>
              프로필
            </h2>
            <ProfileForm profile={profile.data} />
          </section>
          <section className={ui.card} aria-labelledby="calc-title">
            <h2 id="calc-title" className={ui.cardTitle}>
              계산 결과와 설명
            </h2>
            {profile.data == null ? (
              <p className={ui.notice}>아직 저장된 프로필이 없어요. 저장하면 서버가 BMR/TDEE를 계산해요.</p>
            ) : (
              <>
                {profile.data.bmrMethod !== 'FORMULA' && profile.data.bmrAppliedMethod === 'FORMULA' && (
                  <p className={ui.notice} data-testid="bmr-fallback">
                    {bmrMethodLabel(profile.data.bmrMethod)}에 필요한 값이 아직 없어{' '}
                    <Link to="/body">체성분</Link>을 기록하기 전까지 키·몸무게 공식으로 계산해요.
                  </p>
                )}
                {profile.data.bmrKcal == null ? (
                  <p className={ui.info}>계산식용 성별을 선택하지 않아 BMR/TDEE를 계산하지 않았어요.</p>
                ) : (
                  <dl className={ui.list}>
                    <div className={ui.item}>
                      <dt>
                        BMR (기초대사량)
                        <span className={ui.itemMeta}>
                          {' · '}
                          {bmrMethodLabel(profile.data.bmrAppliedMethod ?? 'FORMULA')}
                          {profile.data.bmrMeasuredOn && ` · ${formatShortDate(profile.data.bmrMeasuredOn)} 측정`}
                        </span>
                      </dt>
                      <dd className={ui.itemKcal} data-testid="bmr">
                        {formatKcal(profile.data.bmrKcal)} kcal
                      </dd>
                    </div>
                    <div className={ui.item}>
                      <dt>TDEE (BMR × 활동계수 {profile.data.activityFactor})</dt>
                      <dd className={ui.itemKcal}>{formatKcal(profile.data.tdeeKcal)} kcal</dd>
                    </div>
                  </dl>
                )}
                <dl className={`${ui.list} ${ui.spaced}`} aria-label="하루 영양소 목표">
                  <div className={ui.item}>
                    <dt>
                      단백질
                      <span className={ui.itemMeta}>
                        {profile.data.macroTargets.proteinBasis === 'LEAN_MASS' ? ' · 제지방 기준' : ' · 체중 × 1.6g'}
                      </span>
                    </dt>
                    <dd className={ui.itemKcal}>{formatKcal(profile.data.macroTargets.proteinG)} g</dd>
                  </div>
                  <div className={ui.item}>
                    <dt>탄수화물</dt>
                    <dd className={ui.itemKcal} data-testid="carbs-target">
                      {profile.data.macroTargets.carbsG == null ? '섭취 목표 필요' : `${formatKcal(profile.data.macroTargets.carbsG)} g`}
                    </dd>
                  </div>
                  <div className={ui.item}>
                    <dt>지방</dt>
                    <dd className={ui.itemKcal} data-testid="fat-target">
                      {profile.data.macroTargets.fatG == null ? '섭취 목표 필요' : `${formatKcal(profile.data.macroTargets.fatG)} g`}
                    </dd>
                  </div>
                </dl>
                {(profile.data.leanMassKg != null || profile.data.proteinGPerKgLean != null) && (
                  <dl className={`${ui.list} ${ui.spaced}`}>
                    {profile.data.leanMassKg != null && (
                      <div className={ui.item}>
                        <dt>
                          제지방량
                          <span className={ui.itemMeta}>
                            {' · '}
                            {formatShortDate(profile.data.leanMassMeasuredOn ?? '')} 측정
                          </span>
                        </dt>
                        <dd className={ui.itemKcal}>{formatGram(profile.data.leanMassKg)} kg</dd>
                      </div>
                    )}
                    <div className={ui.item}>
                      <dt>단백질 목표 ({profile.data.proteinGPerKgLean ?? '—'} g × 제지방량)</dt>
                      <dd className={ui.itemKcal} data-testid="protein-target">
                        {profile.data.proteinTargetG == null ? '체지방률 기록 필요' : `${formatKcal(profile.data.proteinTargetG)} g`}
                      </dd>
                    </div>
                  </dl>
                )}
              </>
            )}
            <div className={`${ui.info} ${ui.spaced}`}>
              <p className={ui.hint}>
                • 키·몸무게 공식은 Mifflin-St Jeor(10×체중kg + 6.25×키cm − 5×나이 + 상수)예요. “계산식용 성별”은 이
                상수(남성 +5, 여성 −161)를 고르기 위한 값일 뿐이며, 선택하지 않으면 이 공식으로는 계산하지 않아요.
              </p>
              <p className={ui.hint}>
                • 체지방률 공식은 Katch-McArdle(370 + 21.6×제지방량kg)이에요. 근육이 많거나 적어 평균 체형과 다를수록
                키·몸무게 공식과 차이가 커져요.
              </p>
              <p className={ui.hint}>
                • 체성분 측정값은 수분 상태에 따라 흔들려요. 같은 조건(아침 공복 등)에서 잰 값의 추세를 보세요.
              </p>
              <p className={ui.hint}>
                • 목표(감량/유지/증량)는 기록용이며, 하루 섭취 목표 칼로리는 직접 입력해요. 앱이 자동으로 정하지
                않아요.
              </p>
              <p className={ui.hint}>
                • 운동 소모량은 섭취 목표에 자동으로 더하지 않아요. 활동계수에 이미 운동이 포함될 수 있어 중복 계산에
                유의하세요.
              </p>
              <p className={ui.hint}>• 운동 기록은 저장 시점의 체중을 사용하므로, 체중을 바꿔도 과거 기록은 그대로예요.</p>
              <p className={ui.hint}>• 모든 수치는 참고용 추정치이며 의료적 조언이 아니에요.</p>
            </div>
          </section>
        </div>
      )}
      <DisplaySettings />
    </div>
  );
}

function ProfileForm({ profile }: { profile: Profile | null }) {
  const save = useSaveProfile();
  const [age, setAge] = useState(profile ? String(profile.age) : '');
  const [sex, setSex] = useState<SexForFormula | ''>(profile?.sexForFormula ?? '');
  const [height, setHeight] = useState(profile ? String(profile.heightCm) : '');
  const [weight, setWeight] = useState(profile ? String(profile.weightKg) : '');
  const [factor, setFactor] = useState(profile ? String(Number(profile.activityFactor)) : '1.2');
  const [goal, setGoal] = useState<Goal>(profile?.goal ?? 'MAINTAIN');
  const [target, setTarget] = useState(profile?.dailyTargetKcal != null ? String(profile.dailyTargetKcal) : '');
  const [bmrMethod, setBmrMethod] = useState<BmrMethod>(profile?.bmrMethod ?? 'FORMULA');
  const [protein, setProtein] = useState(profile?.proteinGPerKgLean != null ? String(profile.proteinGPerKgLean) : '');
  const [macroMode, setMacroMode] = useState<MacroMode>(profile?.macroMode ?? 'RATIO');
  const [fatPct, setFatPct] = useState(String(profile?.fatPct ?? 25));
  const [carbsG, setCarbsG] = useState(profile?.carbsTargetG != null ? String(profile.carbsTargetG) : '');
  const [fatG, setFatG] = useState(profile?.fatTargetG != null ? String(profile.fatTargetG) : '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('');
  const factorId = useId();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setStatus('');
    const errs: Record<string, string> = {};
    const n = (s: string) => (s.trim() === '' ? NaN : Number(s));
    const a = n(age);
    const h = n(height);
    const w = n(weight);
    const t = n(target);
    if (!Number.isInteger(a) || a < 19 || a > 100) errs.age = '19~100 사이 정수로 입력해 주세요.';
    if (!(h >= 100 && h <= 250)) errs.heightCm = '100~250cm 사이로 입력해 주세요.';
    if (!(w >= 30 && w <= 350)) errs.weightKg = '30~350kg 사이로 입력해 주세요.';
    if (target.trim() !== '' && !(Number.isInteger(t) && t >= 1 && t <= 10000))
      errs.dailyTargetKcal = '1~10000 사이 정수로 입력하거나 비워 두세요.';
    const p = n(protein);
    if (protein.trim() !== '' && !(p >= 0.8 && p <= 3)) errs.proteinGPerKgLean = '0.8~3.0 사이로 입력하거나 비워 두세요.';
    const fp = n(fatPct);
    const cg = n(carbsG);
    const fg = n(fatG);
    if (macroMode === 'RATIO' && !(Number.isInteger(fp) && fp >= 15 && fp <= 40)) errs.fatPct = '15~40 사이 정수로 입력해 주세요.';
    if (macroMode === 'FIXED') {
      if (!(Number.isInteger(cg) && cg >= 0 && cg <= 1500)) errs.carbsTargetG = '0~1500 사이 정수로 입력해 주세요.';
      if (!(Number.isInteger(fg) && fg >= 0 && fg <= 500)) errs.fatTargetG = '0~500 사이 정수로 입력해 주세요.';
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;

    save.mutate(
      {
        age: a,
        sexForFormula: sex === '' ? null : sex,
        heightCm: Math.round(h * 10) / 10,
        weightKg: Math.round(w * 10) / 10,
        activityFactor: Number(factor),
        goal,
        dailyTargetKcal: target.trim() === '' ? null : t,
        bmrMethod,
        proteinGPerKgLean: protein.trim() === '' ? null : Math.round(p * 10) / 10,
        macroMode,
        fatPct: macroMode === 'RATIO' ? fp : (profile?.fatPct ?? 25),
        carbsTargetG: macroMode === 'FIXED' ? cg : null,
        fatTargetG: macroMode === 'FIXED' ? fg : null,
      },
      {
        onSuccess: () => setStatus('프로필을 저장했어요.'),
        onError: (err) => {
          if (err instanceof ApiError) setErrors(err.fieldErrors);
        },
      },
    );
  };

  return (
    <form className={ui.form} onSubmit={submit} noValidate aria-label="프로필">
      <div className={ui.row}>
        <Field label="나이 (만)" type="number" inputMode="numeric" min={19} max={100} value={age} onChange={(e) => setAge(e.target.value)} error={errors.age} required />
        <Field label="섭취 목표 (kcal, 선택)" type="number" inputMode="numeric" min={1} max={10000} value={target} onChange={(e) => setTarget(e.target.value)} error={errors.dailyTargetKcal} placeholder="미설정" />
        <Field label="키 (cm)" type="number" inputMode="decimal" min={100} max={250} step="0.1" value={height} onChange={(e) => setHeight(e.target.value)} error={errors.heightCm} required />
        <Field label="체중 (kg)" type="number" inputMode="decimal" min={30} max={350} step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} error={errors.weightKg} required />
      </div>

      <fieldset className={ui.fieldset}>
        <legend>계산식용 성별</legend>
        <div className={ui.choices}>
          {SEXES.map((s) => (
            <label key={s.value || 'none'} className={ui.choice}>
              <input type="radio" name="sexForFormula" value={s.value} checked={sex === s.value} onChange={() => setSex(s.value)} />
              {s.label}
            </label>
          ))}
        </div>
        <p className={ui.hint}>BMR 계산식의 상수 선택에만 쓰여요. 선택하지 않으면 BMR/TDEE를 계산하지 않아요.</p>
      </fieldset>

      <div className={ui.field}>
        <label htmlFor={factorId}>활동계수</label>
        <select id={factorId} className={ui.input} value={factor} onChange={(e) => setFactor(e.target.value)}>
          {ACTIVITY.map((a) => (
            <option key={a.value} value={String(a.value)}>
              {a.label}
            </option>
          ))}
        </select>
        {errors.activityFactor && <p className={ui.fieldError}>{errors.activityFactor}</p>}
      </div>

      <fieldset className={ui.fieldset}>
        <legend>목표</legend>
        <div className={ui.choices}>
          {GOALS.map((g) => (
            <label key={g.value} className={ui.choice}>
              <input type="radio" name="goal" value={g.value} checked={goal === g.value} onChange={() => setGoal(g.value)} />
              {g.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className={ui.fieldset}>
        <legend>기초대사량 계산 방식</legend>
        <div className={ui.choices}>
          {BMR_METHODS.map((m) => (
            <label key={m.value} className={ui.choice}>
              <input type="radio" name="bmrMethod" value={m.value} checked={bmrMethod === m.value} onChange={() => setBmrMethod(m.value)} />
              {m.label}
            </label>
          ))}
        </div>
        <p className={ui.hint}>
          체지방률 공식·인바디 측정값은 <Link to="/body">체성분</Link>에 기록한 가장 최근 값을 써요. 값이 없으면 키·몸무게
          공식으로 계산해요.
        </p>
      </fieldset>

      <Field
        label="단백질 목표 (제지방 1kg당 g, 선택)"
        type="number"
        inputMode="decimal"
        min={0.8}
        max={3}
        step="0.1"
        value={protein}
        onChange={(e) => setProtein(e.target.value)}
        error={errors.proteinGPerKgLean}
        placeholder="미설정"
        hint="0.8~3.0. 체지방률을 기록해야 목표 g이 계산돼요. 없으면 체중 1kg당 1.6g으로 목표 막대를 그려요."
      />

      <fieldset className={ui.fieldset}>
        <legend>탄수화물·지방 목표</legend>
        <div className={ui.choices}>
          {(
            [
              ['RATIO', '열량 목표를 비율로 나누기'],
              ['FIXED', '고정 g'],
            ] as [MacroMode, string][]
          ).map(([v, label]) => (
            <label key={v} className={ui.choice}>
              <input type="radio" name="macroMode" value={v} checked={macroMode === v} onChange={() => setMacroMode(v)} />
              {label}
            </label>
          ))}
        </div>
        {macroMode === 'RATIO' ? (
          <Field
            label="지방 비율 (섭취 목표 열량의 %)"
            type="number"
            inputMode="numeric"
            min={15}
            max={40}
            value={fatPct}
            onChange={(e) => setFatPct(e.target.value)}
            error={errors.fatPct}
            hint="15~40(성인 권장 20~35%). 탄수화물 = 섭취 목표 − 단백질 − 지방. 섭취 목표를 입력해야 계산돼요."
          />
        ) : (
          <div className={ui.row}>
            <Field
              label="탄수화물 목표 (g)"
              type="number"
              inputMode="numeric"
              min={0}
              max={1500}
              value={carbsG}
              onChange={(e) => setCarbsG(e.target.value)}
              error={errors.carbsTargetG}
            />
            <Field
              label="지방 목표 (g)"
              type="number"
              inputMode="numeric"
              min={0}
              max={500}
              value={fatG}
              onChange={(e) => setFatG(e.target.value)}
              error={errors.fatTargetG}
            />
          </div>
        )}
      </fieldset>

      {save.isError && !(save.error instanceof ApiError && Object.keys(save.error.fieldErrors).length) && (
        <p className={ui.formError} role="alert">
          {errorMessage(save.error)}
        </p>
      )}
      <div className={ui.actions}>
        <button type="submit" className={ui.button} disabled={save.isPending}>
          {save.isPending ? '저장 중…' : '프로필 저장'}
        </button>
      </div>
      <p className={ui.status} role="status">
        {status}
      </p>
    </form>
  );
}

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: '시스템' },
  { value: 'light', label: '라이트' },
  { value: 'dark', label: '다크' },
];

/** 화면 표시: 이 브라우저에만 저장돼요. */
function DisplaySettings() {
  const [prefs, setPrefs] = useDisplayPrefs();
  const theme = useTheme();
  const columnId = useId();

  return (
    <section className={ui.card} aria-labelledby="display-title">
      <h2 id="display-title" className={ui.cardTitle}>
        화면 표시
      </h2>
      <div className={ui.form}>
        <div className={styles.switchRow}>
          <span id="show-energy-label">오늘 화면에 에너지 요약(링 3개) 표시</span>
          <button
            type="button"
            role="switch"
            className={ui.switch}
            aria-checked={prefs.showEnergy}
            aria-labelledby="show-energy-label"
            onClick={() => setPrefs({ showEnergy: !prefs.showEnergy })}
          />
        </div>

        <fieldset className={ui.fieldset}>
          <legend>세 번째 링</legend>
          <div className={ui.choices}>
            {(
              [
                ['TARGET', '목표 대비 남음'],
                ['BALANCE', '밸런스(소모 추정 − 섭취)'],
              ] as const
            ).map(([v, label]) => (
              <label key={v} className={ui.choice}>
                <input type="radio" name="ringMode" checked={prefs.ringMode === v} onChange={() => setPrefs({ ringMode: v })} />
                {label}
              </label>
            ))}
          </div>
          <p className={ui.hint}>밸런스는 추정치예요. 기본값(목표 대비)은 운동 소모를 목표에 더하지 않아요.</p>
        </fieldset>

        <div className={ui.field}>
          <label htmlFor={columnId}>다이어리 숫자 열</label>
          <select
            id={columnId}
            className={ui.input}
            value={prefs.diaryColumn}
            onChange={(e) => setPrefs({ diaryColumn: e.target.value as DiaryColumn })}
          >
            {DIARY_COLUMNS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <fieldset className={ui.fieldset}>
          <legend>강조 목표 (목표 막대 아래에 고정)</legend>
          <div className={ui.choices}>
            {HIGHLIGHTS.map((h) => (
              <label key={h.value} className={ui.choice}>
                <input
                  type="checkbox"
                  checked={prefs.highlights.includes(h.value)}
                  onChange={(e) =>
                    setPrefs({
                      highlights: e.target.checked
                        ? [...prefs.highlights, h.value]
                        : prefs.highlights.filter((x) => x !== h.value),
                    })
                  }
                />
                {h.label}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className={ui.fieldset}>
          <legend>테마</legend>
          <div className={ui.choices}>
            {THEMES.map((t) => (
              <label key={t.value} className={ui.choice}>
                <input type="radio" name="theme" checked={theme.choice === t.value} onChange={() => setTheme(t.value)} />
                {t.label}
              </label>
            ))}
          </div>
        </fieldset>
        <p className={ui.hint}>화면 표시 설정은 이 브라우저에만 저장돼요.</p>
      </div>
    </section>
  );
}
