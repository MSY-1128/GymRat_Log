package com.fitlog.meal;

import com.fitlog.common.ApiException;
import com.fitlog.food.Food;
import com.fitlog.food.FoodResponse;
import com.fitlog.food.FoodService;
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
        MealEntry entry = repository.save(new MealEntry(userId, r.date(), r.mealType(), food, r.grams()));
        return MealResponse.from(entry);
    }

    @Transactional
    public MealResponse update(Long userId, Long id, MealRequest r) {
        MealEntry entry = find(userId, id);
        Food food = foodService.getVisible(userId, r.foodId());
        entry.update(r.date(), r.mealType(), food, r.grams());
        return MealResponse.from(repository.saveAndFlush(entry));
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
        Set<Long> favoriteIds = foodService.favoriteIds(userId, top.stream().map(MealEntry::getFood).toList());
        return top.stream()
                .map(m -> new RecentFoodResponse(
                        FoodResponse.from(m.getFood(), favoriteIds.contains(m.getFoodId())),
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
