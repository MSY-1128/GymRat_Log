package com.fitlog.food;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.math.BigDecimal;

/** 사용자가 정한 음식별 1개 무게(g). */
@Entity
@Table(name = "food_piece")
@IdClass(FoodPiece.Key.class)
public class FoodPiece {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Id
    @Column(name = "food_id")
    private Long foodId;

    @Column(name = "piece_grams", nullable = false)
    private BigDecimal pieceGrams;

    protected FoodPiece() {
    }

    public Long getFoodId() {
        return foodId;
    }

    public BigDecimal getPieceGrams() {
        return pieceGrams;
    }

    public record Key(Long userId, Long foodId) implements Serializable {
        public Key() {
            this(null, null);
        }
    }
}
