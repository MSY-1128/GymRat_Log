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
        // 둘 다 바꾸면 하나씩 바꾼 것 다음에 모두 바꾼 것(최대 2개)
        assertThat(MfdsSpelling.alternatives("돈까스 쥬스")).containsExactly("돈가스 쥬스", "돈까스 주스");
    }

    @Test
    void noAlternativesForOrdinaryWords() {
        assertThat(MfdsSpelling.alternatives("현미밥")).isEmpty();
        assertThat(MfdsSpelling.alternatives("")).isEmpty();
        assertThat(MfdsSpelling.alternatives(null)).isEmpty();
    }
}
