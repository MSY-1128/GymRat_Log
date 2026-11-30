package com.fitlog.food;

import com.fitlog.common.ApiException;
import com.fitlog.common.PageResponse;
import com.fitlog.common.Source;
import java.util.Collection;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FoodService {

    private final FoodRepository repository;
    private final HiddenFoodRepository hidden;
    private final FavoriteFoodRepository favorites;

    public FoodService(FoodRepository repository, HiddenFoodRepository hidden, FavoriteFoodRepository favorites) {
        this.repository = repository;
        this.hidden = hidden;
        this.favorites = favorites;
    }

    /**
     * 내 음식 목록에서 지운다. 내가 직접 등록했고 식단 기록에 쓰이지 않은 음식은 행을 지우고,
     * 식약처에서 가져온 공유 음식이나 지난 기록이 쓰는 음식은 이 사용자에게만 숨긴다(기록은 그대로).
     * 샘플(DEMO) 음식은 지울 수 없다.
     */
    @Transactional
    public void delete(Long userId, Long id) {
        Food food = getVisible(userId, id);
        if (food.getSource() == Source.DEMO) {
            throw new ApiException(HttpStatus.CONFLICT, "DEMO_FOOD", "기본 샘플 음식은 지울 수 없어요.");
        }
        if (food.getSource() == Source.USER && !repository.isUsedByMeals(id)) {
            repository.delete(food);
        } else {
            hidden.hide(userId, id);
        }
    }

    @Transactional(readOnly = true)
    public PageResponse<FoodResponse> search(Long userId, String q, int page, int size) {
        return search(userId, q, page, size, false, FoodSort.NAME);
    }

    /** favoritesOnly면 즐겨찾기한 음식만. 각 음식에 이 사용자의 즐겨찾기 여부를 붙인다. */
    @Transactional(readOnly = true)
    public PageResponse<FoodResponse> search(Long userId, String q, int page, int size, boolean favoritesOnly,
                                             FoodSort sort) {
        String keyword = q == null ? "" : q.strip();
        Sort.Direction dir = sort == FoodSort.NAME_DESC ? Sort.Direction.DESC : Sort.Direction.ASC;
        PageRequest pageable = PageRequest.of(page, size, Sort.by(dir, "name").and(Sort.by("id")));
        Page<Food> found = favoritesOnly
                ? repository.searchFavorites(escapeLike(keyword), userId, Source.USER, pageable)
                : repository.searchVisible(escapeLike(keyword), userId, Source.USER, pageable);
        Set<Long> favoriteIds = favoriteIds(userId, found.getContent());
        return PageResponse.of(found, f -> FoodResponse.from(f, favoriteIds.contains(f.getId())));
    }

    /** 이 사용자가 내 목록에서 지운(숨긴) 음식 ID(주어진 ID 중). */
    @Transactional(readOnly = true)
    public Set<Long> hiddenIds(Long userId, Collection<Long> foodIds) {
        return foodIds.isEmpty() ? Set.of() : hidden.findHiddenFoodIds(userId, foodIds);
    }

    /** 이 사용자가 즐겨찾기한 음식 ID(주어진 음식 중). */
    @Transactional(readOnly = true)
    public Set<Long> favoriteIds(Long userId, Collection<Food> foods) {
        return foods.isEmpty() ? Set.of()
                : favorites.findFavoriteIds(userId, foods.stream().map(Food::getId).toList());
    }

    /** 즐겨찾기(★) 켜기·끄기. 볼 수 있는 음식만. 지운(숨긴) 음식도 즐겨찾기하면 목록에 되살린다. */
    @Transactional
    public FoodResponse setFavorite(Long userId, Long id, boolean favorite) {
        Food food = getVisible(userId, id);
        if (favorite) {
            favorites.add(userId, id);
            hidden.unhide(userId, id);
        } else {
            favorites.remove(userId, id);
        }
        return FoodResponse.from(food, favorite);
    }

    @Transactional
    public FoodResponse create(Long userId, FoodRequest r) {
        if (r.sugarsG() != null && r.sugarsG().compareTo(r.carbsG()) > 0) {
            throw ApiException.validation("sugarsG", "당류는 탄수화물보다 많을 수 없어요.");
        }
        if (r.saturatedFatG() != null && r.saturatedFatG().compareTo(r.fatG()) > 0) {
            throw ApiException.validation("saturatedFatG", "포화지방은 지방보다 많을 수 없어요.");
        }
        Food food = Food.userFood(userId, r.name().strip(), r.kcal(), r.carbsG(), r.proteinG(), r.fatG(),
                r.servingGrams()).withLimits(r.limits());
        return FoodResponse.from(repository.save(food));
    }

    /** 이 사용자가 쓸 수 있는 음식. 다른 사람이 직접 등록한 음식은 없는 것(404)으로 처리한다. */
    @Transactional(readOnly = true)
    public Food getVisible(Long userId, Long id) {
        return repository.findVisible(id, userId, Source.USER).orElseThrow(() -> ApiException.notFound("음식"));
    }

    static String escapeLike(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
