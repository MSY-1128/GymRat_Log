package com.fitlog.meal;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;

/**
 * 기록 복사. mealType을 비우면 원래 끼니를 그대로 쓴다.
 */
public record MealCopyRequest(
        @NotEmpty(message = "복사할 기록을 골라 주세요.")
        @Size(max = 100, message = "한 번에 100건까지 복사할 수 있어요.")
        List<@NotNull @Positive Long> ids,

        @NotNull(message = "필수 값입니다.")
        LocalDate date,

        MealType mealType
) {
}
