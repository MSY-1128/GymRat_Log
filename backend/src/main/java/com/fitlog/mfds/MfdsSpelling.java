package com.fitlog.mfds;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 흔히 쓰는 표기 ↔ 식약처 DB 표기(대부분 표준어). 예: 돈까스 → 돈가스, 찌게 → 찌개.
 * 원래 검색어로 결과가 없을 때만 바꿔서 다시 찾는다(외부 API 호출을 아끼기 위해).
 */
final class MfdsSpelling {

    /** 바꿔 볼 표기(앞 → 뒤). 양쪽 다 쓰이는 표기(짜장/자장)는 두 방향을 모두 둔다. */
    private static final String[][] PAIRS = {
            {"돈까스", "돈가스"},
            {"돈까쓰", "돈가스"},
            {"짜장", "자장"},
            {"자장", "짜장"},
            {"쭈꾸미", "주꾸미"},
            {"찌게", "찌개"},
            {"떡볶기", "떡볶이"},
            {"떡복이", "떡볶이"},
            {"육계장", "육개장"},
            {"순대국", "순댓국"},
            {"순댓국", "순대국"},
            {"닭도리탕", "닭볶음탕"},
            {"오무라이스", "오므라이스"},
            {"까르보나라", "카르보나라"},
            {"케찹", "케첩"},
            {"쥬스", "주스"},
            {"메론", "멜론"},
            {"바베큐", "바비큐"},
            {"소세지", "소시지"},
            {"고로케", "크로켓"},
            {"함박스테이크", "햄버그스테이크"},
            {"샌드위찌", "샌드위치"},
    };

    /** 다시 찾을 때 한 번에 시도하는 최대 개수(외부 API 호출 상한). */
    static final int MAX_TRIES = 2;

    private MfdsSpelling() {
    }

    /** 원래 검색어와 다른 후보 표기. 하나씩 바꾼 것, 모두 바꾼 것 순. 없으면 빈 목록. */
    static List<String> alternatives(String keyword) {
        if (keyword == null || keyword.isBlank()) {
            return List.of();
        }
        Set<String> out = new LinkedHashSet<>();
        String all = keyword;
        for (String[] p : PAIRS) {
            if (keyword.contains(p[0]) && !p[0].equals(p[1])) {
                out.add(keyword.replace(p[0], p[1]));
                all = all.replace(p[0], p[1]);
            }
        }
        out.add(all);
        out.remove(keyword);
        return new ArrayList<>(out).subList(0, Math.min(out.size(), MAX_TRIES));
    }
}
