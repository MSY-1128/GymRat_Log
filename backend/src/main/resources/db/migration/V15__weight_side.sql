-- 헬스 무게 기준: BOTH(양쪽 합계) · EACH(한쪽당, 동시) · ALTERNATE(한쪽당, 번갈아). 헬스가 아닌 기록과 이전 기록은 NULL(= 합계).
ALTER TABLE exercise_entry ADD COLUMN weight_side VARCHAR(10)
    CHECK (weight_side IN ('BOTH', 'EACH', 'ALTERNATE'));
ALTER TABLE exercise_entry ADD CONSTRAINT exercise_entry_weight_side_mode_check
    CHECK (weight_side IS NULL OR mode = 'SETS');

-- 한쪽씩 번갈아 하면 한 세트에 횟수 × 2번 움직이므로 1세트 시간 상한을 10분에서 20분으로 넓힌다
-- (100회 번갈아 = (200 × 3초 + 120초) ÷ 60 = 12분).
ALTER TABLE exercise_entry DROP CONSTRAINT IF EXISTS exercise_entry_set_minutes_check;
ALTER TABLE exercise_entry ADD CONSTRAINT exercise_entry_set_minutes_check
    CHECK (set_minutes > 0 AND set_minutes <= 20);
