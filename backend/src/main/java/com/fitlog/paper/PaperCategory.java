package com.fitlog.paper;

/**
 * 논문 분야. PubMed MeSH 주제어로 묶는다(FitLog과 관련 있는 범위).
 * 검색어가 있으면 분야 조건과 AND로 묶는다.
 */
public enum PaperCategory {

    SPORTS("스포츠·운동", "(\"Sports\"[MeSH] OR \"Exercise\"[MeSH] OR \"Athletic Performance\"[MeSH]"
            + " OR \"Resistance Training\"[MeSH] OR \"Physical Fitness\"[MeSH])"),
    MEDICINE("의학", "(\"Sports Medicine\"[MeSH] OR \"Obesity\"[MeSH] OR \"Metabolic Syndrome\"[MeSH]"
            + " OR \"Diabetes Mellitus, Type 2\"[MeSH] OR \"Cardiovascular Diseases\"[MeSH] OR \"Sarcopenia\"[MeSH]"
            + " OR \"Athletic Injuries\"[MeSH])"),
    NUTRITION("영양", "(\"Diet\"[MeSH] OR \"Dietary Supplements\"[MeSH] OR \"Sports Nutritional Sciences\"[MeSH]"
            + " OR \"Dietary Proteins\"[MeSH] OR \"Energy Intake\"[MeSH] OR \"Nutritional Physiological Phenomena\"[MeSH])");

    private final String label;
    private final String term;

    PaperCategory(String label, String term) {
        this.label = label;
        this.term = term;
    }

    public String label() {
        return label;
    }

    public String term() {
        return term;
    }
}
