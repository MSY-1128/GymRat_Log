package com.fitlog.meal;

import com.fitlog.food.FoodResponse;
import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * 최근에 기록한 음식 1건.
 *
 * @param lastGrams    마지막으로 먹은 양(g) — 다시 기록할 때 기본값
 * @param timesEaten   조회 범위 안에서 기록한 횟수
 */
public record RecentFoodResponse(
        FoodResponse food,
        BigDecimal lastGrams,
        MealType lastMealType,
        LocalDate lastEatenOn,
        long timesEaten
) {
}
