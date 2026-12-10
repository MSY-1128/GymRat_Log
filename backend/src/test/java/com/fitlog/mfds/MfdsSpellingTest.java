package com.fitlog.mfds;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class MfdsSpellingTest {

    @Test
    void suggestsStandardSpellings() {
        assertThat(MfdsSpelling.alternatives("돈까스")).containsExactly("돈가스");
        assertThat(MfdsSpelling.alternatives("김치찌게")).containsExactly("김치찌개");
        assertThat(MfdsSpelling.alternatives("짜장면")).containsExactly("자장면");
        assertThat(MfdsSpelling.alternatives("자장면")).containsExactly("짜장면");
        // 둘 다 바꾸면 하나씩 바꾼 것 다음에 모두 바꾼 것(최대 3개)
        assertThat(MfdsSpelling.alternatives("돈까스 쥬스")).containsExactly("돈가스 쥬스", "돈까스 주스", "돈가스 주스");
        // 계란후라이 → 식약처 표기 달걀(달걀부침(달걀후라이))
        assertThat(MfdsSpelling.alternatives("계란후라이")).containsExactly("달걀후라이", "계란프라이", "달걀프라이");
    }

    @Test
    void triesWithoutSpacesThenEachWordLongestFirst() {
        assertThat(MfdsSpelling.alternatives("김치 찌개")).containsExactly("김치찌개", "김치", "찌개");
        assertThat(MfdsSpelling.alternatives("닭가슴살 샐러드 a")).containsExactly("닭가슴살샐러드a", "닭가슴살", "샐러드");
    }

    @Test
    void noAlternativesForOrdinaryWords() {
        assertThat(MfdsSpelling.alternatives("현미밥")).isEmpty();
        assertThat(MfdsSpelling.alternatives("")).isEmpty();
        assertThat(MfdsSpelling.alternatives(null)).isEmpty();
    }
}
