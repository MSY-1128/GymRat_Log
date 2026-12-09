package com.fitlog.food;

import com.fitlog.common.Source;
import java.math.BigDecimal;

public record FoodResponse(
        Long id,
        String name,
        BigDecimal kcal,
        BigDecimal carbsG,
        BigDecimal proteinG,
        BigDecimal fatG,
        BigDecimal servingGrams,
        Source source,
        /* 원본이 100mL 기준(1mL ≈ 1g 근사)인지 */
        boolean volumeBased,
        /* 100g 기준. 모르면 null */
        BigDecimal sugarsG,
        BigDecimal sodiumMg,
        BigDecimal saturatedFatG,
        /* 이 사용자가 즐겨찾기(★)했는지 */
        boolean favorite,
        /* 1개 무게(g). 사용자가 정한 값 → 이름으로 찾은 기본값 → null */
        BigDecimal pieceGrams,
        /* 개수 단위 이름(알·개·조각·피스) */
        String pieceLabel,
        /* pieceGrams가 사용자가 정한 값인지 */
        boolean pieceCustom
) {

    public static FoodResponse from(Food f) {
        return from(f, false);
    }

    public static FoodResponse from(Food f, boolean favorite) {
        return from(f, favorite, null);
    }

    /** customPieceGrams: 이 사용자가 정한 1개 무게(없으면 null) */
    public static FoodResponse from(Food f, boolean favorite, BigDecimal customPieceGrams) {
        LimitNutrients l = f.getLimits();
        PieceWeights.Piece piece = PieceWeights.defaultFor(f.getName()).orElse(null);
        BigDecimal pieceGrams = customPieceGrams != null ? customPieceGrams : piece == null ? null : piece.grams();
        String label = piece == null ? "개" : piece.label();
        return new FoodResponse(f.getId(), f.getName(), f.getKcal(), f.getCarbsG(), f.getProteinG(), f.getFatG(),
                f.getServingGrams(), f.getSource(), f.isVolumeBased(), l.sugarsG(), l.sodiumMg(), l.saturatedFatG(),
                favorite, pieceGrams, label, customPieceGrams != null);
    }
}
