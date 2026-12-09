package com.fitlog.meal;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * 식단 기록 입력. 양은 둘 중 하나로 보낸다.
 * <ul>
 *   <li>그램: {@code grams} (unit은 비우거나 G)</li>
 *   <li>인분·개: {@code unit}(SERVING·PIECE) + {@code quantity}. g 변환은 서버가 한다(클라이언트가 보낸 grams는 쓰지 않음).</li>
 * </ul>
 */
public record MealRequest(
        @NotNull(message = "필수 값입니다.")
        LocalDate date,

        @NotNull(message = "필수 값입니다.")
        MealType mealType,

        @NotNull(message = "음식을 선택해 주세요.")
        @Positive(message = "올바른 음식이 아닙니다.")
        Long foodId,

        @DecimalMin(value = "0", inclusive = false, message = "0보다 커야 합니다.")
        @DecimalMax(value = "5000", message = "5000 이하여야 합니다.")
        @Digits(integer = 4, fraction = 1, message = "소수 첫째 자리까지 입력해 주세요.")
        BigDecimal grams,

        MealUnit unit,

        @DecimalMin(value = "0", inclusive = false, message = "0보다 커야 합니다.")
        @DecimalMax(value = "1000", message = "1000 이하여야 합니다.")
        @Digits(integer = 4, fraction = 1, message = "소수 첫째 자리까지 입력해 주세요.")
        BigDecimal quantity
) {

    /** 그램으로만 보내는 입력(기존 호출·테스트용) */
    public MealRequest(LocalDate date, MealType mealType, Long foodId, BigDecimal grams) {
        this(date, mealType, foodId, grams, null, null);
    }
}
