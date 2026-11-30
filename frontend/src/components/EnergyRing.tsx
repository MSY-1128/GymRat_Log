import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import styles from './EnergyRing.module.css';

export type RingTone = 'accent' | 'burn' | 'primary';

interface Props {
  /** 링 아래 이름(섭취·소모 추정·남음) */
  label: string;
  /** 링 가운데 큰 숫자(이미 서식을 맞춘 글자) */
  value: ReactNode;
  unit?: string;
  /** 0~1 채움 비율. null이면 빈 링 */
  ratio: number | null;
  tone: RingTone;
  over?: boolean;
  /** 링 아래 보조 문구(항상 글자로 보임) */
  caption?: ReactNode;
  /** 미터 접근성 값. 없으면 장식으로 처리 */
  meter?: { label: string; now: number; max: number; text?: string };
  /** 구성 내역. hover·focus·탭으로 연다(핵심 수치는 caption에도 둔다) */
  details?: ReactNode;
  testId?: string;
}

const TONE: Record<RingTone, string> = {
  accent: 'var(--accent-strong)',
  burn: 'var(--series-2)',
  primary: 'var(--primary)',
};

/** 같은 크기의 에너지 링. 숫자는 즉시 바뀌고 채움만 천천히 움직인다. */
export function EnergyRing({ label, value, unit, ratio, tone, over, caption, meter, details, testId }: Props) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const shown = ratio == null ? 0 : Math.min(1, Math.max(0, ratio));
  const tipId = useId();
  const [open, setOpen] = useState(false);

  const ring = (
    <span className={styles.ring} style={{ '--ring-color': TONE[tone] } as CSSProperties}>
      <svg
        viewBox="0 0 128 128"
        role={meter ? 'meter' : undefined}
        aria-label={meter?.label}
        aria-hidden={meter ? undefined : true}
        aria-valuemin={meter ? 0 : undefined}
        aria-valuemax={meter ? Math.round(meter.max) : undefined}
        aria-valuenow={meter ? Math.round(meter.now) : undefined}
        aria-valuetext={meter?.text}
      >
        <circle cx="64" cy="64" r={r} fill="none" strokeWidth="12" className={styles.track} />
        {ratio != null && (
          <circle
            cx="64"
            cy="64"
            r={r}
            fill="none"
            strokeWidth="12"
            className={`${styles.fill} ${over ? styles.over : ''}`}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - shown)}
            transform="rotate(-90 64 64)"
          />
        )}
      </svg>
      <span className={styles.center} aria-hidden="true">
        <strong className="num">{value}</strong>
        {unit && <span className={styles.unit}>{unit}</span>}
      </span>
    </span>
  );

  return (
    <div className={styles.item} data-testid={testId}>
      {/* 링 위에 마우스를 올리거나 '구성' 버튼에 포커스·탭하면 구성 내역이 열린다 */}
      <span
        className={styles.tipHost}
        onMouseEnter={details ? () => setOpen(true) : undefined}
        onMouseLeave={details ? () => setOpen(false) : undefined}
      >
        {ring}
        {details && open && <Tooltip id={tipId}>{details}</Tooltip>}
      </span>
      <span className={styles.label}>
        {label}
        {over && (
          <span className={styles.overMark} aria-label="초과">
            ▲
          </span>
        )}
        {details && (
          <button
            type="button"
            className={styles.infoButton}
            aria-describedby={open ? tipId : undefined}
            aria-expanded={open}
            aria-label={`${label} 구성 보기`}
            onClick={() => setOpen((v) => !v)}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false);
            }}
          >
            i
          </button>
        )}
      </span>
      {caption && <span className={styles.caption}>{caption}</span>}
    </div>
  );
}

/** 링 위 툴팁. 화면 밖으로 나가면 안쪽으로 밀고, 위가 모자라면 아래로 뒤집는다. */
function Tooltip({ id, children }: { id: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState({ x: 0, below: false });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el?.getBoundingClientRect) return;
    const rect = el.getBoundingClientRect();
    const margin = 8;
    const vw = document.documentElement.clientWidth || window.innerWidth;
    let x = 0;
    if (rect.left < margin) x = margin - rect.left;
    else if (rect.right > vw - margin) x = vw - margin - rect.right;
    setShift({ x, below: rect.top < margin });
  }, []);

  return (
    <div
      ref={ref}
      id={id}
      role="tooltip"
      className={`${styles.tip} ${shift.below ? styles.tipBelow : ''}`}
      style={{ '--tip-x': `${shift.x}px` } as CSSProperties}
    >
      {children}
    </div>
  );
}
