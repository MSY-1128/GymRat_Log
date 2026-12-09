package com.fitlog.nutrition;

import com.fitlog.meal.MealEntry;
import com.fitlog.meal.MealEntryRepository;
import com.fitlog.nutrition.MacroGuideResponse.Advice;
import com.fitlog.nutrition.MacroGuideResponse.Contributor;
import com.fitlog.nutrition.MacroGuideResponse.Item;
import com.fitlog.nutrition.MacroGuideResponse.Level;
import com.fitlog.nutrition.MacroGuideResponse.Nutrient;
import com.fitlog.nutrition.MacroGuideResponse.Status;
import com.fitlog.profile.MacroMode;
import com.fitlog.profile.MacroTargets;
import com.fitlog.profile.ProfileResponse;
import com.fitlog.profile.ProfileService;
import com.fitlog.summary.DailySummary;
import com.fitlog.summary.SummaryService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 탄수화물·단백질·지방: 오늘·최근 7일 평균을 설정의 목표와 비교하고 채우거나 줄일 부분을 안내한다. */
@Service
public class MacroGuideService {

    static final int AVERAGE_DAYS = 7;
    static final BigDecimal LOW_RATIO = new BigDecimal("0.8");
    static final BigDecimal HIGH_RATIO = new BigDecimal("1.1");
    /** 하루 양의 이만큼 이상을 준 음식만 '많이 먹은 음식'에 넣는다 */
    static final BigDecimal MIN_SHARE = new BigDecimal("0.1");

    private final SummaryService summaryService;
    private final MealEntryRepository meals;
    private final ProfileService profileService;

    public MacroGuideService(SummaryService summaryService, MealEntryRepository meals, ProfileService profileService) {
        this.summaryService = summaryService;
        this.meals = meals;
        this.profileService = profileService;
    }

    @Transactional(readOnly = true)
    public MacroGuideResponse guide(Long userId, LocalDate date) {
        Optional<MacroTargets> targets = profileService.get(userId).map(ProfileResponse::macroTargets);
        LocalDate from = date.minusDays(AVERAGE_DAYS - 1L);
        List<DailySummary> days = summaryService.stats(userId, from, date);
        DailySummary today = days.getLast();
        List<DailySummary> recorded = days.stream().filter(d -> d.mealCount() > 0).toList();
        List<MealEntry> todayMeals = meals.findByUserIdAndDateOrderByIdAsc(userId, date);

        BigDecimal todayKcal = today.carbsG().multiply(BigDecimal.valueOf(4))
                .add(today.proteinG().multiply(BigDecimal.valueOf(4)))
                .add(today.fatG().multiply(BigDecimal.valueOf(9)));

        List<Item> items = new ArrayList<>();
        List<Advice> advice = new ArrayList<>();
        for (Nutrient n : Nutrient.values()) {
            BigDecimal value = of(n, today);
            BigDecimal average = recorded.isEmpty() ? null
                    : recorded.stream().map(d -> of(n, d)).reduce(BigDecimal.ZERO, BigDecimal::add)
                            .divide(BigDecimal.valueOf(recorded.size()), 1, RoundingMode.HALF_UP);
            BigDecimal target = targets.map(t -> target(n, t)).orElse(null);
            Status status = today.mealCount() == 0 ? Status.NO_RECORD : status(n, value, target);
            Status averageStatus = average == null ? Status.NO_RECORD : status(n, average, target);
            Integer percent = target == null || target.signum() == 0 ? null
                    : value.multiply(BigDecimal.valueOf(100)).divide(target, 0, RoundingMode.HALF_UP).intValue();
            Integer share = todayKcal.signum() == 0 ? null
                    : value.multiply(BigDecimal.valueOf(kcalPerGram(n))).multiply(BigDecimal.valueOf(100))
                            .divide(todayKcal, 0, RoundingMode.HALF_UP).intValue();
            items.add(new Item(n, label(n), value.setScale(1, RoundingMode.HALF_UP), average, target,
                    basis(n, targets.orElse(null)), percent, share, status, averageStatus));
            advice(n, status, value, target, todayMeals).ifPresent(advice::add);
        }
        // 많음(WARN)을 먼저
        advice.sort(Comparator.comparing(Advice::level));
        return new MacroGuideResponse(date, from, recorded.size(), today.mealCount(),
                targets.map(MacroTargets::kcal).orElse(null), items, advice);
    }

    static Status status(Nutrient n, BigDecimal value, BigDecimal target) {
        if (target == null || target.signum() == 0) {
            return Status.NO_TARGET;
        }
        if (value.compareTo(target.multiply(LOW_RATIO)) < 0) {
            return Status.LOW;
        }
        // 단백질은 목표가 '최소한'이라 넘어도 괜찮다
        if (n != Nutrient.PROTEIN && value.compareTo(target.multiply(HIGH_RATIO)) > 0) {
            return Status.HIGH;
        }
        return Status.OK;
    }

    private static Optional<Advice> advice(Nutrient n, Status status, BigDecimal value, BigDecimal target,
                                           List<MealEntry> todayMeals) {
        String message;
        Level level;
        Function<MealEntry, BigDecimal> amount = m -> switch (n) {
            case CARBS -> m.calculatedCarbsG();
            case PROTEIN -> m.calculatedProteinG();
            case FAT -> m.calculatedFatG();
        };
        if (status == Status.HIGH) {
            level = Level.WARN;
            message = "오늘 " + label(n) + "이 목표(" + grams(target) + ")보다 " + grams(value.subtract(target))
                    + " 많아요.";
        } else if (status == Status.LOW && n == Nutrient.PROTEIN) {
            level = Level.INFO;
            message = "오늘 단백질이 목표(" + grams(target) + ")보다 " + grams(target.subtract(value))
                    + " 부족해요. 남은 끼니에 단백질 음식을 더해 보세요.";
        } else {
            return Optional.empty();
        }
        List<Contributor> top = todayMeals.stream()
                .filter(m -> amount.apply(m).signum() > 0 && amount.apply(m).compareTo(value.multiply(MIN_SHARE)) >= 0)
                .sorted(Comparator.comparing(amount).reversed())
                .limit(3)
                .map(m -> new Contributor(m.getFoodNameSnapshot(), m.getMealType(),
                        amount.apply(m).setScale(1, RoundingMode.HALF_UP)))
                .toList();
        // 부족 안내에는 '많이 먹은 음식' 대신 채우는 방법만
        return Optional.of(new Advice(n, level, message, level == Level.WARN ? top : List.of(), tips(n, status)));
    }

    static List<String> tips(Nutrient n, Status status) {
        return switch (n) {
            case PROTEIN -> List.of(
                    "닭가슴살 100g ≈ 단백질 31g, 계란 1개 ≈ 6g, 두부 반 모(150g) ≈ 13g, 그릭요거트 1컵 ≈ 15g이에요.",
                    "한 번에 몰아 먹기보다 끼니마다 20~40g씩 나눠 먹으면 근육 합성에 좋아요(ISSN 2017).");
            case CARBS -> List.of(
                    "밥·면·빵의 양을 줄이거나 현미·잡곡·통밀로 바꾸면 같은 양에 포만감이 커요.",
                    "단 음료·과자·디저트의 당부터 줄여 보세요.");
            case FAT -> List.of(
                    "튀김·볶음 대신 구이·찜·삶기로 조리법을 바꿔 보세요.",
                    "삼겹살·갈비보다 안심·닭가슴살·생선을 고르고, 드레싱·소스 양을 줄이세요.");
        };
    }

    private static BigDecimal of(Nutrient n, DailySummary s) {
        return switch (n) {
            case CARBS -> s.carbsG();
            case PROTEIN -> s.proteinG();
            case FAT -> s.fatG();
        };
    }

    private static BigDecimal target(Nutrient n, MacroTargets t) {
        return switch (n) {
            case CARBS -> t.carbsG();
            case PROTEIN -> t.proteinG();
            case FAT -> t.fatG();
        };
    }

    static String label(Nutrient n) {
        return switch (n) {
            case CARBS -> "탄수화물";
            case PROTEIN -> "단백질";
            case FAT -> "지방";
        };
    }

    private static int kcalPerGram(Nutrient n) {
        return n == Nutrient.FAT ? 9 : 4;
    }

    /** 목표를 어떻게 정했는지(설정 화면의 계산과 같다). */
    private static String basis(Nutrient n, MacroTargets t) {
        if (t == null) {
            return "설정에서 프로필을 저장하면 목표가 생겨요.";
        }
        return switch (n) {
            case PROTEIN -> t.proteinBasis() == MacroTargets.ProteinBasis.LEAN_MASS
                    ? "설정한 제지방 1kg당 단백질 × 제지방량"
                    : "체중 × 1.6g(제지방량이 없을 때, ISSN 2017 권장 범위의 중간)";
            case FAT -> t.mode() == MacroMode.FIXED ? "설정한 고정 g"
                    : t.kcal() == null ? "설정에서 하루 섭취 목표 열량을 정하면 목표가 생겨요."
                    : "섭취 목표 열량의 " + t.fatPct() + "% ÷ 9kcal";
            case CARBS -> t.mode() == MacroMode.FIXED ? "설정한 고정 g"
                    : t.kcal() == null ? "설정에서 하루 섭취 목표 열량을 정하면 목표가 생겨요."
                    : "섭취 목표 열량에서 단백질·지방을 뺀 나머지 ÷ 4kcal";
        };
    }

    /** 123.4g */
    static String grams(BigDecimal v) {
        DecimalFormat f = new DecimalFormat("#,##0.#");
        f.setRoundingMode(RoundingMode.HALF_UP);
        return f.format(v) + "g";
    }
}
