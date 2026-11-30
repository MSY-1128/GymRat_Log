package com.fitlog.meal;

import com.fitlog.auth.AuthUser;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 최근에 기록한 음식(식단 기록에서 계산). */
@Validated
@RestController
@RequestMapping("/api/v1/foods")
public class RecentFoodController {

    private final MealService service;

    public RecentFoodController(MealService service) {
        this.service = service;
    }

    @GetMapping("/recent")
    public List<RecentFoodResponse> recent(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(defaultValue = "20") @Min(value = 1, message = "1 이상이어야 합니다.")
            @Max(value = 50, message = "50 이하여야 합니다.") int limit,
            @RequestParam(defaultValue = "RECENT") RecentSort sort) {
        return service.recentFoods(user.id(), limit, sort);
    }
}
