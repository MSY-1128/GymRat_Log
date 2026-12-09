package com.fitlog.food;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

/** 음식별 1개 무게(g) */
public record FoodPieceRequest(
        @NotNull(message = "필수 값입니다.")
        @DecimalMin(value = "0", inclusive = false, message = "0보다 커야 합니다.")
        @DecimalMax(value = "2000", message = "2000 이하여야 합니다.")
        @Digits(integer = 4, fraction = 1, message = "소수 첫째 자리까지 입력해 주세요.")
        BigDecimal grams
) {
}
