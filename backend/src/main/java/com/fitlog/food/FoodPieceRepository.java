package com.fitlog.food;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FoodPieceRepository extends JpaRepository<FoodPiece, FoodPiece.Key> {

    @Modifying
    @Query(value = """
            INSERT INTO food_piece (user_id, food_id, piece_grams) VALUES (:userId, :foodId, :grams)
            ON CONFLICT (user_id, food_id) DO UPDATE SET piece_grams = EXCLUDED.piece_grams, updated_at = now()
            """, nativeQuery = true)
    void upsert(@Param("userId") Long userId, @Param("foodId") Long foodId, @Param("grams") BigDecimal grams);

    @Modifying
    @Query(value = "DELETE FROM food_piece WHERE user_id = :userId AND food_id = :foodId", nativeQuery = true)
    void remove(@Param("userId") Long userId, @Param("foodId") Long foodId);

    @Query("select p from FoodPiece p where p.userId = :userId and p.foodId in :foodIds")
    List<FoodPiece> findFor(@Param("userId") Long userId, @Param("foodIds") Collection<Long> foodIds);
}
