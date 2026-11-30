-- 탄수화물·지방 목표(비율 또는 고정 g)와 즐겨찾는 음식

-- RATIO: 섭취 목표 열량에서 단백질 목표를 빼고, 지방은 열량의 fat_pct%, 나머지는 탄수화물
-- FIXED: 사용자가 정한 g
ALTER TABLE profile ADD COLUMN macro_mode VARCHAR(10) NOT NULL DEFAULT 'RATIO'
    CHECK (macro_mode IN ('RATIO', 'FIXED'));
ALTER TABLE profile ADD COLUMN fat_pct INTEGER NOT NULL DEFAULT 25 CHECK (fat_pct BETWEEN 15 AND 40);
ALTER TABLE profile ADD COLUMN carbs_target_g INTEGER CHECK (carbs_target_g BETWEEN 0 AND 1500);
ALTER TABLE profile ADD COLUMN fat_target_g INTEGER CHECK (fat_target_g BETWEEN 0 AND 500);
ALTER TABLE profile ADD CONSTRAINT profile_macro_fixed_check
    CHECK (macro_mode = 'RATIO' OR (carbs_target_g IS NOT NULL AND fat_target_g IS NOT NULL));

CREATE TABLE favorite_food (
    user_id    BIGINT      NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    food_id    BIGINT      NOT NULL REFERENCES food (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, food_id)
);
