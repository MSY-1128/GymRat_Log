-- 논문 탭: 사용자가 스크랩(저장)한 PubMed 논문. 외부 API 없이 다시 볼 수 있도록 서지 정보를 함께 둔다.
CREATE TABLE paper_scrap (
    user_id           BIGINT        NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    pmid              VARCHAR(20)   NOT NULL CHECK (pmid ~ '^[0-9]{1,12}$'),
    title             VARCHAR(1000) NOT NULL,
    authors           VARCHAR(1000),
    journal           VARCHAR(300),
    pub_date          VARCHAR(40),
    pub_year          INTEGER,
    doi               VARCHAR(200),
    publication_types VARCHAR(500),
    category          VARCHAR(20) CHECK (category IN ('SPORTS', 'MEDICINE', 'NUTRITION')),
    created_at        TIMESTAMPTZ   NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, pmid)
);

CREATE INDEX paper_scrap_user_created_idx ON paper_scrap (user_id, created_at DESC);
