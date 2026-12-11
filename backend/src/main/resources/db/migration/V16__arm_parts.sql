-- 팔(ARMS)을 이두(BICEPS) · 삼두(TRICEPS) · 전완(FOREARM)으로 나눈다. 주 근육의 첫 번째로 정한다.
-- 운동 기록의 부위는 종목에서 읽으므로 이전 기록도 새 부위로 보인다.
ALTER TABLE exercise DROP CONSTRAINT exercise_body_part_check;

UPDATE exercise
SET body_part = CASE split_part(primary_muscles, ',', 1)
                    WHEN 'TRICEPS' THEN 'TRICEPS'
                    WHEN 'FOREARMS' THEN 'FOREARM'
                    WHEN 'BICEPS' THEN 'BICEPS'
                    -- 근육 정보가 없는 종목: 이름으로 정한다(컬 = 이두, 그 밖 = 삼두)
                    ELSE CASE WHEN name LIKE '%컬%' THEN 'BICEPS' ELSE 'TRICEPS' END
                END
WHERE body_part = 'ARMS';

ALTER TABLE exercise ADD CONSTRAINT exercise_body_part_check
    CHECK (body_part IN ('CHEST', 'BACK', 'SHOULDER', 'LEGS', 'BICEPS', 'TRICEPS', 'FOREARM', 'CORE'));
