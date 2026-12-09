package com.fitlog.paper;

/** 연구 종류 거르기. ALL: 전체 · REVIEWS: 리뷰·체계적 문헌고찰·메타분석 · TRIALS: 무작위 대조 시험 */
public enum PaperEvidence {
    ALL(null),
    REVIEWS("(review[pt] OR systematic review[pt] OR meta-analysis[pt])"),
    TRIALS("randomized controlled trial[pt]");

    private final String term;

    PaperEvidence(String term) {
        this.term = term;
    }

    String term() {
        return term;
    }
}
