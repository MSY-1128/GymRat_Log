-- 헬스 1세트 시간: 횟수 × 3초 + 휴식 2분으로 기록마다 저장한다(이전 기록은 NULL = 2.5분 고정 그대로).
-- 헬스도 체감 강도(intensity)를 받을 수 있다(이전 기록은 NULL = 보통). intensity 컬럼과 제약은 V7 그대로 쓴다.
ALTER TABLE exercise_entry ADD COLUMN set_minutes NUMERIC(4, 2)
    CHECK (set_minutes > 0 AND set_minutes <= 10);
ALTER TABLE exercise_entry ADD CONSTRAINT exercise_entry_set_minutes_mode_check
    CHECK (set_minutes IS NULL OR mode = 'SETS');
