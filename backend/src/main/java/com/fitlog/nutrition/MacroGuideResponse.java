package com.fitlog.nutrition;

import com.fitlog.meal.MealType;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * 하루 탄수화물·단백질·지방 섭취와 목표 비교(당류·나트륨·포화지방 안내와 같은 모양).
 *
 * @param averageFrom 평균 기간 시작일(date 포함 7일)
 * @param averageDays 그 기간 중 식단 기록이 있는 날 수(평균의 분모)
 * @param mealCount   date의 식단 기록 수
 * @param targetKcal  섭취 목표 열량(없으면 null). 탄수화물·지방 목표(비율 방식)는 이 값에서 나온다
 */
public record MacroGuideResponse(
        LocalDate date,
        LocalDate averageFrom,
        int averageDays,
        int mealCount,
        Integer targetKcal,
        List<Item> items,
        List<Advice> advice
) {

    public enum Nutrient { CARBS, PROTEIN, FAT }

    /**
     * NO_RECORD: 기록 없음 · NO_TARGET: 목표가 없음(프로필·열량 목표 필요) · LOW: 목표의 80% 미만 ·
     * OK: 80~110% · HIGH: 110% 초과(단백질은 목표 이상이면 OK)
     */
    public enum Status { NO_RECORD, NO_TARGET, LOW, OK, HIGH }

    /**
     * @param target    하루 목표(g). 없으면 null
     * @param percent   오늘 ÷ 목표 × 100(목표가 없으면 null)
     * @param kcalShare 오늘 섭취 열량 중 이 영양소 비중(%), 탄 4·단 4·지 9kcal/g
     */
    public record Item(
            Nutrient nutrient,
            String label,
            BigDecimal today,
            BigDecimal average,
            BigDecimal target,
            String targetBasis,
            Integer percent,
            Integer kcalShare,
            Status status,
            Status averageStatus
    ) {
    }

    /** WARN: 목표보다 많음 · INFO: 목표보다 적음 */
    public enum Level { WARN, INFO }

    public record Advice(Nutrient nutrient, Level level, String message, List<Contributor> topFoods,
                         List<String> tips) {
    }

    public record Contributor(String name, MealType mealType, BigDecimal amount) {
    }
}
