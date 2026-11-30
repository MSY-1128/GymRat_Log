package com.fitlog.profile;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * 하루 영양소 목표(g). 모르면 null.
 *
 * @param kcal         섭취 목표 열량(사용자가 정한 값)
 * @param proteinBasis LEAN_MASS: 제지방 1kg당 목표 · BODY_WEIGHT: 제지방량이 없어 체중 × 1.6g
 * @param carbsG       RATIO에서는 열량 목표가 있어야 계산된다
 */
public record MacroTargets(
        Integer kcal,
        BigDecimal proteinG,
        ProteinBasis proteinBasis,
        BigDecimal carbsG,
        BigDecimal fatG,
        MacroMode mode,
        int fatPct
) {

    /** 제지방량이 없을 때 쓰는 체중 1kg당 단백질(ISSN 2017 권장 1.4~2.0g/kg의 중간값). */
    public static final BigDecimal PROTEIN_PER_KG_WEIGHT = new BigDecimal("1.6");

    public enum ProteinBasis {
        LEAN_MASS,
        BODY_WEIGHT
    }

    static MacroTargets of(Profile p, BigDecimal proteinTargetG) {
        ProteinBasis basis = proteinTargetG != null ? ProteinBasis.LEAN_MASS : ProteinBasis.BODY_WEIGHT;
        BigDecimal protein = (proteinTargetG != null ? proteinTargetG
                : p.getWeightKg().multiply(PROTEIN_PER_KG_WEIGHT)).setScale(0, RoundingMode.HALF_UP);
        Integer kcal = p.getDailyTargetKcal();
        BigDecimal carbs = null;
        BigDecimal fat = null;
        if (p.getMacroMode() == MacroMode.FIXED) {
            carbs = BigDecimal.valueOf(p.getCarbsTargetG());
            fat = BigDecimal.valueOf(p.getFatTargetG());
        } else if (kcal != null) {
            BigDecimal total = BigDecimal.valueOf(kcal);
            fat = total.multiply(BigDecimal.valueOf(p.getFatPct()))
                    .divide(BigDecimal.valueOf(900), 0, RoundingMode.HALF_UP);
            BigDecimal rest = total.subtract(protein.multiply(BigDecimal.valueOf(4)))
                    .subtract(fat.multiply(BigDecimal.valueOf(9)));
            carbs = rest.signum() <= 0 ? BigDecimal.ZERO : rest.divide(BigDecimal.valueOf(4), 0, RoundingMode.HALF_UP);
        }
        return new MacroTargets(kcal, protein, basis, carbs, fat, p.getMacroMode(), p.getFatPct());
    }
}
