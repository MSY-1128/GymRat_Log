-- 개수(EA) 단위 입력: 김밥 6알 · 유부초밥 3개처럼 낱개로 먹는 음식
--
-- food_piece: 사용자가 정한 음식별 1개 무게(g). 공유 음식(식약처·샘플)도 사용자마다 따로 둔다.
--             없으면 서버의 기본값 표(이름 기준)를 쓴다.
CREATE TABLE food_piece (
    user_id     BIGINT       NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    food_id     BIGINT       NOT NULL REFERENCES food (id) ON DELETE CASCADE,
    piece_grams NUMERIC(6, 1) NOT NULL CHECK (piece_grams > 0 AND piece_grams <= 2000),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, food_id)
);

-- 기록을 입력한 단위. grams는 지금처럼 늘 저장하고(합계는 grams로 계산), 다시 열 때 "6개"로 보이도록
-- 단위·수량·단위당 g을 함께 둔다. 기존 기록은 G(그램)로 본다.
ALTER TABLE meal_entry ADD COLUMN unit VARCHAR(10) NOT NULL DEFAULT 'G'
    CHECK (unit IN ('G', 'SERVING', 'PIECE'));
ALTER TABLE meal_entry ADD COLUMN quantity NUMERIC(6, 1) CHECK (quantity > 0);
ALTER TABLE meal_entry ADD COLUMN unit_grams NUMERIC(6, 1) CHECK (unit_grams > 0);
ALTER TABLE meal_entry ADD CONSTRAINT meal_entry_unit_amount_check
    CHECK (unit = 'G' OR (quantity IS NOT NULL AND unit_grams IS NOT NULL));
