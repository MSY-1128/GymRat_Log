package com.fitlog.food;

import java.util.Collection;
import java.util.Set;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FavoriteFoodRepository extends JpaRepository<FavoriteFood, FavoriteFood.Key> {

    @Modifying
    @Query(value = "INSERT INTO favorite_food (user_id, food_id) VALUES (:userId, :foodId) ON CONFLICT DO NOTHING",
            nativeQuery = true)
    void add(@Param("userId") Long userId, @Param("foodId") Long foodId);

    @Modifying
    @Query(value = "DELETE FROM favorite_food WHERE user_id = :userId AND food_id = :foodId", nativeQuery = true)
    void remove(@Param("userId") Long userId, @Param("foodId") Long foodId);

    @Query("select f.foodId from FavoriteFood f where f.userId = :userId and f.foodId in :foodIds")
    Set<Long> findFavoriteIds(@Param("userId") Long userId, @Param("foodIds") Collection<Long> foodIds);
}
