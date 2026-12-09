package com.fitlog.meal;

import com.fitlog.common.ApiException;
import com.fitlog.food.Food;
import com.fitlog.food.FoodResponse;
import com.fitlog.food.FoodService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MealService {

    private final MealEntryRepository repository;
    private final FoodService foodService;

    public MealService(MealEntryRepository repository, FoodService foodService) {
        this.repository = repository;
        this.foodService = foodService;
    }

    @Transactional(readOnly = true)
    public List<MealResponse> list(Long userId, LocalDate date) {
        return repository.findByUserIdAndDateOrderByIdAsc(userId, date).stream().map(MealResponse::from).toList();
    }

    @Transactional
    public MealResponse create(Long userId, MealRequest r) {
        Food food = foodService.getVisible(userId, r.foodId());
        MealEntry entry = repository.save(new MealEntry(userId, r.date(), r.mealType(), food, amount(userId, food, r)));
        return MealResponse.from(entry);
    }

    @Transactional
    public MealResponse update(Long userId, Long id, MealRequest r) {
        MealEntry entry = find(userId, id);
        Food food = foodService.getVisible(userId, r.foodId());
        entry.update(r.date(), r.mealType(), food, amount(userId, food, r));
        return MealResponse.from(repository.saveAndFlush(entry));
    }

    static final BigDecimal MAX_GRAMS = BigDecimal.valueOf(5000);

    /**
     * 입력한 양을 g으로 바꾼다. 인분은 음식의 1회 제공량, 개는 1개 무게(사용자가 정한 값 → 기본값)를 곱한다.
     * 클라이언트가 계산한 g은 믿지 않는다.
     */
    MealAmount amount(Long userId, Food food, MealRequest r) {
        MealUnit unit = r.unit() == null ? MealUnit.G : r.unit();
        if (unit == MealUnit.G) {
            if (r.grams() == null) {
                throw ApiException.validation("grams", "필수 값입니다.");
            }
            return MealAmount.ofGrams(r.grams());
        }
        if (r.quantity() == null) {
            throw ApiException.validation("quantity", "필수 값입니다.");
        }
        BigDecimal per = unit == MealUnit.SERVING
                ? food.getServingGrams()
                : foodService.pieceGrams(userId, food).orElse(null);
        if (per == null) {
            throw ApiException.validation("unit", unit == MealUnit.SERVING
                    ? "이 음식은 1인분 정보가 없어요. g으로 입력해 주세요."
                    : "이 음식의 1개 무게를 먼저 정해 주세요.");
        }
        BigDecimal grams = r.quantity().multiply(per).setScale(1, RoundingMode.HALF_UP);
        if (grams.signum() <= 0) {
            throw ApiException.validation("quantity", "0보다 커야 합니다.");
        }
        if (grams.compareTo(MAX_GRAMS) > 0) {
            throw ApiException.validation("quantity", "합계가 5000g 이하여야 합니다.");
        }
        return new MealAmount(grams, unit, r.quantity(), per);
    }

    /** 고른 기록을 다른 날짜(·끼니)로 복사한다. 음식 영양값은 원래 기록의 snapshot을 그대로 쓴다. */
    @Transactional
    public List<MealResponse> copy(Long userId, MealCopyRequest r) {
        List<Long> ids = r.ids().stream().distinct().toList();
        Map<Long, MealEntry> found = repository.findByIdInAndUserId(ids, userId).stream()
                .collect(Collectors.toMap(MealEntry::getId, m -> m));
        if (found.size() != ids.size()) {
            throw ApiException.notFound("식단 기록");
        }
        List<MealEntry> copies = ids.stream()
                .map(id -> found.get(id))
                .map(m -> m.copyTo(r.date(), r.mealType() == null ? m.getMealType() : r.mealType()))
                .toList();
        return repository.saveAll(copies).stream().map(MealResponse::from).toList();
    }

    /**
     * 최근에 기록한 음식. 최근 기록 {@value #RECENT_SCAN}건 안에서 음식별로 묶는다.
     * 내 목록에서 지운(숨긴) 음식은 뺀다.
     */
    @Transactional(readOnly = true)
    public List<RecentFoodResponse> recentFoods(Long userId, int limit, RecentSort sort) {
        List<MealEntry> entries = repository.findByUserIdOrderByDateDescIdDesc(userId, PageRequest.of(0, RECENT_SCAN));
        // 최근 순으로 훑으므로 처음 만난 기록이 그 음식의 마지막 기록이다
        Map<Long, MealEntry> latest = new LinkedHashMap<>();
        Map<Long, Long> counts = new HashMap<>();
        for (MealEntry m : entries) {
            latest.putIfAbsent(m.getFoodId(), m);
            counts.merge(m.getFoodId(), 1L, Long::sum);
        }
        Set<Long> hiddenIds = foodService.hiddenIds(userId, latest.keySet());
        List<MealEntry> picks = new ArrayList<>(latest.values().stream()
                .filter(m -> !hiddenIds.contains(m.getFoodId())).toList());
        if (sort == RecentSort.FREQUENT) {
            // 횟수가 같으면 최근 순(안정 정렬)
            picks.sort(Comparator.comparingLong((MealEntry m) -> counts.get(m.getFoodId())).reversed());
        }
        List<MealEntry> top = picks.stream().limit(limit).toList();
        List<Food> topFoods = top.stream().map(MealEntry::getFood).toList();
        Set<Long> favoriteIds = foodService.favoriteIds(userId, topFoods);
        Map<Long, BigDecimal> customPieces = foodService.customPieceGrams(userId, topFoods);
        return top.stream()
                .map(m -> new RecentFoodResponse(
                        FoodResponse.from(m.getFood(), favoriteIds.contains(m.getFoodId()),
                                customPieces.get(m.getFoodId())),
                        m.getGrams(), m.getMealType(), m.getDate(), counts.get(m.getFoodId())))
                .toList();
    }

    static final int RECENT_SCAN = 500;

    @Transactional
    public void delete(Long userId, Long id) {
        repository.delete(find(userId, id));
    }

    private MealEntry find(Long userId, Long id) {
        return repository.findByIdAndUserId(id, userId).orElseThrow(() -> ApiException.notFound("식단 기록"));
    }
}
