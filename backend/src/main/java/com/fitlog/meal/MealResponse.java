package com.fitlog.meal;

import com.fitlog.food.LimitNutrients;
import com.fitlog.food.PieceWeights;
import java.math.BigDecimal;
import java.time.LocalDate;

public record MealResponse(
        Long id,
        LocalDate date,
        MealType mealType,
        Long foodId,
        BigDecimal grams,
        String foodNameSnapshot,
        BigDecimal kcalPer100Snapshot,
        BigDecimal carbsPer100Snapshot,
        BigDecimal proteinPer100Snapshot,
        BigDecimal fatPer100Snapshot,
        BigDecimal calculatedKcal,
        BigDecimal carbsG,
        BigDecimal proteinG,
        BigDecimal fatG,
        /* 섭취량 기준. 음식에 정보가 없으면 null */
        BigDecimal sugarsG,
        BigDecimal sodiumMg,
        BigDecimal saturatedFatG,
        /* 입력한 단위(G·SERVING·PIECE). 인분·개면 수량과 단위당 g, 아니면 null */
        MealUnit unit,
        BigDecimal quantity,
        BigDecimal unitGrams,
        /* 단위 이름(알·개·인분 등). G면 "g" */
        String unitLabel
) {

    public static MealResponse from(MealEntry m) {
        LimitNutrients limits = m.calculatedLimits();
        return new MealResponse(m.getId(), m.getDate(), m.getMealType(), m.getFoodId(), m.getGrams(),
                m.getFoodNameSnapshot(), m.getKcalPer100Snapshot(), m.getCarbsPer100Snapshot(),
                m.getProteinPer100Snapshot(), m.getFatPer100Snapshot(), m.calculatedKcal(),
                m.calculatedCarbsG(), m.calculatedProteinG(), m.calculatedFatG(), limits.sugarsG(),
                limits.sodiumMg(), limits.saturatedFatG(), m.getUnit(), m.getQuantity(), m.getUnitGrams(), unitLabel(m));
    }

    static String unitLabel(MealEntry m) {
        return switch (m.getUnit()) {
            case G -> "g";
            case SERVING -> "인분";
            case PIECE -> PieceWeights.defaultFor(m.getFoodNameSnapshot()).map(PieceWeights.Piece::label).orElse("개");
        };
    }
}
