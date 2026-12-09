package com.fitlog.food;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

/**
 * 낱개로 먹는 음식의 1개 무게 기본값(대략값). 이름에 들어 있는 낱말로 찾고, 더 구체적인 낱말을 먼저 본다.
 * 사용자가 음식별로 고친 값(food_piece)이 있으면 그 값을 쓴다.
 */
public final class PieceWeights {

    /** 1개 무게와 단위 이름(알·개·조각·피스) */
    public record Piece(BigDecimal grams, String label) {
    }

    private record Rule(List<String> words, List<String> except, Piece piece) {
        boolean matches(String name) {
            return words.stream().anyMatch(name::contains) && except.stream().noneMatch(name::contains);
        }
    }

    private static Rule rule(String words, String except, String grams, String label) {
        return new Rule(List.of(words.split(",")), except.isEmpty() ? List.of() : List.of(except.split(",")),
                new Piece(new BigDecimal(grams), label));
    }

    // 순서가 중요하다: 유부초밥은 초밥보다, 물만두·왕만두는 만두보다, 계란말이·메추리알은 계란보다 먼저
    private static final List<Rule> RULES = List.of(
            rule("유부초밥", "", "30", "개"),
            rule("김밥", "", "23", "알"),
            rule("초밥,스시", "", "25", "피스"),
            rule("물만두", "", "15", "개"),
            rule("왕만두", "", "70", "개"),
            rule("만두", "만둣국,만두국,만두전골", "30", "개"),
            rule("송편", "", "20", "개"),
            rule("인절미,꿀떡,경단", "", "15", "개"),
            rule("계란말이,달걀말이", "", "30", "조각"),
            rule("메추리알", "", "10", "알"),
            rule("계란,달걀", "국,찜,탕,볶음밥,빵,말이,샌드위치", "50", "개"),
            rule("군고구마,찐고구마", "", "150", "개"),
            rule("바나나", "우유,칩", "100", "개"),
            rule("사과", "주스,즙,파이", "200", "개"),
            rule("귤", "주스,즙", "80", "개"),
            rule("닭강정", "", "25", "조각"),
            rule("치킨너겟,너겟", "", "17", "개"),
            rule("떡갈비", "", "50", "개"));

    private PieceWeights() {
    }

    public static Optional<Piece> defaultFor(String name) {
        if (name == null) {
            return Optional.empty();
        }
        String n = name.replace(" ", "");
        return RULES.stream().filter(r -> r.matches(n)).map(Rule::piece).findFirst();
    }
}
