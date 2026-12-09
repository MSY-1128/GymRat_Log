package com.fitlog.meal;

import java.math.BigDecimal;

/**
 * 기록한 양. grams는 늘 있고, 인분·개로 입력했으면 그 단위·수량·단위당 g도 함께 둔다.
 *
 * @param unitGrams 1인분 또는 1개 무게(g). G면 null
 */
public record MealAmount(BigDecimal grams, MealUnit unit, BigDecimal quantity, BigDecimal unitGrams) {

    public static MealAmount ofGrams(BigDecimal grams) {
        return new MealAmount(grams, MealUnit.G, null, null);
    }
}
